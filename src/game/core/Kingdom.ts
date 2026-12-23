import { BALANCE_CONFIG } from '../../data/balance';
import { getEnemyModifiers, DifficultyDef } from '../../data/difficulty';
import { ENEMIES } from '../../data/enemies';
import { getGuardianPower, GuardianId, GUARDIANS } from '../../data/guardians';
import { SabotageId, toSpawnGroups } from '../../data/sabotage';
import { RaceId, WaveDef } from '../../data/types';
import { BattleSimulator } from './BattleSimulator';
import { CombatUnit } from './CombatUnit';
import { EconomyManager } from './EconomyManager';
import { EventBus, ProjectileSnapshot, RivalStatus } from './EventBus';
import { MapLayout } from './MapLayout';
import { WaveManager } from './WaveManager';

/**
 * Reino do oponente, com campo, cidadela e exército próprios. Quem decide as
 * compras é a subclasse: o computador (RivalKingdom) ou outra pessoa (RemoteKingdom).
 *
 * As coordenadas internas são iguais às do campo do jogador; os eventos visuais
 * são republicados no barramento principal deslocados por `offsetX`.
 */
export abstract class Kingdom {
  readonly map = new MapLayout();
  readonly baseMaxHp = BALANCE_CONFIG.base.maxHp;
  abstract readonly raceId: RaceId;
  abstract readonly name: string;

  protected readonly economy = new EconomyManager();
  protected readonly waves = new WaveManager();
  protected readonly simulator: BattleSimulator;
  protected units: CombatUnit[] = [];
  protected enemies: CombatUnit[] = [];
  protected baseHp: number = BALANCE_CONFIG.base.maxHp;
  protected guardian: CombatUnit | null = null;
  /** sabotagens recebidas, à espera da próxima wave */
  protected sabotage: SabotageId[] = [];
  protected fighting = false;
  protected muted = false;

  constructor(
    protected readonly difficulty: DifficultyDef,
    protected readonly events: EventBus,
    readonly offsetX: number
  ) {
    const localBus = new EventBus();
    this.simulator = new BattleSimulator(this.map, localBus);
    this.forwardVisualEvents(localBus);
  }

  private forwardVisualEvents(bus: EventBus): void {
    const ox = this.offsetX;
    const pass = (emit: () => void) => {
      if (!this.muted) emit();
    };
    bus.on('floatingFeedback', (e) => pass(() => this.events.emit('floatingFeedback', { ...e, x: e.x + ox })));
    bus.on('abilityFx', (e) =>
      pass(() =>
        this.events.emit('abilityFx', {
          ...e,
          x: e.x + ox,
          targetX: e.targetX === undefined ? undefined : e.targetX + ox,
        })
      )
    );
    bus.on('projectileImpact', (e) => pass(() => this.events.emit('projectileImpact', { ...e, x: e.x + ox })));
    bus.on('unitDied', (e) => pass(() => this.events.emit('unitDied', { ...e, x: e.x + ox })));
    bus.on('bossPhase', (e) => pass(() => this.events.emit('bossPhase', { ...e, x: e.x + ox })));
    bus.on('unitAttacked', (e) => pass(() => this.events.emit('unitAttacked', e)));
  }

  getUnits(): CombatUnit[] {
    return [...this.getDefenders(), ...this.enemies, ...this.simulator.getSummons()];
  }

  getProjectiles(): ProjectileSnapshot[] {
    return this.simulator
      .getProjectiles()
      .map((p) => ({ ...p, x: p.x + this.offsetX, targetX: p.targetX + this.offsetX }));
  }

  getBaseHp(): number {
    return this.baseHp;
  }

  isDefeated(): boolean {
    return this.baseHp <= 0;
  }

  getStatus(): RivalStatus {
    return {
      name: this.name,
      raceId: this.raceId,
      baseHp: this.baseHp,
      baseMaxHp: this.baseMaxHp,
      unitCount: this.units.length,
      maxUnits: this.economy.getMaxUnits(),
      enemiesRemaining: this.enemies.length + this.waves.getPendingSpawnCount(),
      fighting: this.fighting,
      guardian: (this.guardian?.defId as GuardianId) ?? null,
    };
  }

  /** De volta da Arena: o guardião invocado para ela vai embora. */
  leaveArena(): void {
    this.guardian = null;
    this.notify();
  }

  protected getDefenders(): CombatUnit[] {
    return this.guardian ? [...this.units, this.guardian] : this.units;
  }

  protected summonGuardian(id: GuardianId, step: number): void {
    const pos = this.map.getGuardianPos();
    this.guardian = CombatUnit.fromGuardian(GUARDIANS[id], 'player', pos.x, pos.y, getGuardianPower(step));
  }

  protected beginWave(): WaveDef | null {
    const wave = this.waves.startCurrentWave(toSpawnGroups(this.sabotage, this.waves.getCurrentWaveNumber()));
    if (!wave) return null;
    this.sabotage = [];
    this.enemies = [];
    this.simulator.resetRound();
    for (const u of this.getDefenders()) u.restoreForNewRound();
    this.fighting = true;
    this.notify();
    return wave;
  }

  /** Um passo da wave: nascimentos, combate e danos à cidadela. */
  protected stepWave(dt: number): void {
    const wave = this.waves.getCurrentWaveNumber();
    const mods = getEnemyModifiers(this.difficulty, wave);

    for (const { enemyId, sabotage } of this.waves.update(dt)) {
      const pos = this.map.nextSpawnPos(ENEMIES[enemyId].isBoss);
      this.enemies.push(CombatUnit.fromWaveEnemy(ENEMIES[enemyId], pos.x, pos.y, mods, sabotage));
    }
    this.simulator.update(dt, [...this.getDefenders(), ...this.enemies], {
      onEnemyKilled: (enemy) => {
        this.onEnemyKilled(enemy);
        this.notify();
      },
      onBaseHit: (dmg) => this.damageBase(dmg),
      onSummon: (id, x, y) => this.enemies.push(CombatUnit.fromWaveEnemy(ENEMIES[id], x, y, mods)),
    });
    this.enemies = this.enemies.filter((e) => e.alive);
  }

  protected isWaveOver(): boolean {
    return this.waves.getPendingSpawnCount() === 0 && this.enemies.length === 0;
  }

  protected endWave(): WaveDef | null {
    const done = this.waves.completeCurrentWave();
    this.enemies = [];
    this.guardian = null;
    this.simulator.resetRound();
    for (const u of this.units) u.restoreForNewRound();
    this.fighting = false;
    this.notify();
    return done;
  }

  protected onEnemyKilled(_enemy: CombatUnit): void {}

  protected damageBase(amount: number): void {
    this.baseHp = Math.max(0, this.baseHp - amount);
    if (!this.muted) {
      this.events.emit('baseDamaged', {
        amount,
        currentHp: this.baseHp,
        maxHp: this.baseMaxHp,
        side: 'rival',
      });
    }
    this.notify();
  }

  protected notify(): void {
    if (!this.muted) this.events.emit('rivalChanged', this.getStatus());
  }
}
