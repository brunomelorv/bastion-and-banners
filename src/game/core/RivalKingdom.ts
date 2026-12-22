import { BALANCE_CONFIG } from '../../data/balance';
import { DIFFICULTIES, DifficultyDef, getEnemyModifiers } from '../../data/difficulty';
import { ENEMIES } from '../../data/enemies';
import { RIVAL_BUILD_ORDER, RIVAL_TITLES } from '../../data/pvpRivals';
import { RACE_LIST } from '../../data/races';
import { ArmySnapshot, GridCell, RaceId } from '../../data/types';
import { getUnitsByRace, UNIT_MAP } from '../../data/units';
import { getUpgradeCost } from '../../data/upgrades';
import { BattleSimulator } from './BattleSimulator';
import { CombatUnit } from './CombatUnit';
import { EconomyManager } from './EconomyManager';
import { EventBus, ProjectileSnapshot, RivalStatus } from './EventBus';
import { MapLayout } from './MapLayout';
import { WaveManager } from './WaveManager';

const FRONT_SLOTS = [[7, 5], [9, 5], [5, 5], [8, 4], [6, 4], [10, 5], [4, 5], [11, 5]];
const BACK_SLOTS = [[8, 7], [6, 7], [10, 7], [5, 7], [9, 7], [7, 6], [11, 7], [9, 6]];

/** Segundos entre uma compra e outra, para dar tempo de acompanhar o rival montando a defesa. */
const THINK_INTERVAL = 0.7;

/**
 * Reino do oponente: enfrenta as mesmas waves em paralelo, com ouro, cidadela
 * e exército próprios. É esse exército que o jogador encontra na Arena.
 *
 * As coordenadas internas são iguais às do campo do jogador; os eventos visuais
 * são republicados no barramento principal deslocados por `offsetX`.
 */
export class RivalKingdom {
  readonly map = new MapLayout();
  readonly raceId: RaceId;
  readonly name: string;
  readonly baseMaxHp = BALANCE_CONFIG.base.maxHp;

  private readonly localBus = new EventBus();
  private readonly simulator = new BattleSimulator(this.map, this.localBus);
  private readonly economy = new EconomyManager();
  private readonly waves = new WaveManager();
  private readonly mirrored = Math.random() < 0.5;

  private units: CombatUnit[] = [];
  private enemies: CombatUnit[] = [];
  private baseHp: number = BALANCE_CONFIG.base.maxHp;
  private buildIndex = 0;
  private thinkTimer = THINK_INTERVAL;
  private fighting = false;
  private muted = false;

  constructor(
    playerRace: RaceId,
    private readonly difficulty: DifficultyDef = DIFFICULTIES.normal,
    private readonly events: EventBus,
    readonly offsetX: number
  ) {
    const others = RACE_LIST.filter((r) => r.id !== playerRace);
    this.raceId = others[Math.floor(Math.random() * others.length)].id;
    const titles = RIVAL_TITLES[this.raceId];
    this.name = titles[Math.floor(Math.random() * titles.length)];
    this.forwardVisualEvents();
  }

  private forwardVisualEvents(): void {
    const ox = this.offsetX;
    const pass = (emit: () => void) => {
      if (!this.muted) emit();
    };
    this.localBus.on('floatingFeedback', (e) => pass(() => this.events.emit('floatingFeedback', { ...e, x: e.x + ox })));
    this.localBus.on('abilityFx', (e) =>
      pass(() =>
        this.events.emit('abilityFx', {
          ...e,
          x: e.x + ox,
          targetX: e.targetX === undefined ? undefined : e.targetX + ox,
        })
      )
    );
    this.localBus.on('projectileImpact', (e) => pass(() => this.events.emit('projectileImpact', { ...e, x: e.x + ox })));
    this.localBus.on('unitDied', (e) => pass(() => this.events.emit('unitDied', { ...e, x: e.x + ox })));
    this.localBus.on('bossPhase', (e) => pass(() => this.events.emit('bossPhase', { ...e, x: e.x + ox })));
    this.localBus.on('unitAttacked', (e) => pass(() => this.events.emit('unitAttacked', e)));
  }

  getUnits(): CombatUnit[] {
    return [...this.units, ...this.enemies];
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
    };
  }

  /** Exército posicionado no lado direito da Arena (espelho do lado do jogador). */
  getArenaArmy(): ArmySnapshot {
    const cells = this.map.mapPlayerUnitsToPvpArena(this.units.map((u) => u.anchorCell));
    return {
      ownerId: 'local_ai_rival',
      ownerName: this.name,
      raceId: this.raceId,
      totalGoldValue: this.units.reduce((sum, u) => sum + u.cost, 0),
      units: this.units.map((u, i) => ({
        unitDefId: u.defId,
        level: u.level,
        col: this.map.cols - 1 - cells[i].col,
        row: cells[i].row,
      })),
    };
  }

  /** Começa a próxima wave; se a anterior ainda não acabou, resolve o resto dela antes. */
  startWave(): void {
    this.resolveCurrentWave();
    if (this.isDefeated()) return;
    this.finishPreparation();
    if (!this.waves.startCurrentWave()) return;
    this.simulator.resetRound();
    for (const u of this.units) u.restoreForNewRound();
    this.fighting = true;
    this.notify();
  }

  /** Gasta de uma vez todo o ouro que ainda daria para usar. */
  finishPreparation(): void {
    while (this.spendNext());
  }

  /** Simula até o fim da wave atual, sem efeitos visuais. */
  resolveCurrentWave(): void {
    this.muted = true;
    for (let t = 0; this.fighting && t < 300; t += 1 / 30) this.updateWave(1 / 30);
    this.muted = false;
  }

  update(dt: number): void {
    if (this.fighting) {
      this.updateWave(dt);
      return;
    }
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = THINK_INTERVAL;
      this.spendNext();
    }
  }

  private updateWave(dt: number): void {
    const wave = this.waves.getCurrentWaveNumber();
    for (const id of this.waves.update(dt)) {
      const spawn = this.map.nextSpawnPos(ENEMIES[id].isBoss);
      this.spawnEnemy(id, spawn.x, spawn.y, wave);
    }

    this.simulator.update(dt, [...this.units, ...this.enemies], {
      onEnemyKilled: (enemy) => {
        this.economy.addGold(Math.round(enemy.goldReward * this.difficulty.rivalIncome));
        this.notify();
      },
      onBaseHit: (dmg) => {
        this.baseHp = Math.max(0, this.baseHp - dmg);
        if (!this.muted) {
          this.events.emit('baseDamaged', {
            amount: dmg,
            currentHp: this.baseHp,
            maxHp: this.baseMaxHp,
            side: 'rival',
          });
        }
        this.notify();
      },
      onSummon: (enemyId, x, y) => this.spawnEnemy(enemyId, x, y, wave),
    });
    this.enemies = this.enemies.filter((e) => e.alive);

    if (this.isDefeated()) {
      this.fighting = false;
      this.notify();
      return;
    }
    if (this.waves.getPendingSpawnCount() === 0 && this.enemies.length === 0) {
      const done = this.waves.completeCurrentWave();
      if (done) this.economy.addGold(Math.round(done.completionReward * this.difficulty.rivalIncome));
      this.simulator.resetRound();
      for (const u of this.units) u.restoreForNewRound();
      this.fighting = false;
      this.notify();
    }
  }

  private spawnEnemy(id: string, x: number, y: number, wave: number): void {
    this.enemies.push(CombatUnit.fromWaveEnemy(ENEMIES[id], x, y, getEnemyModifiers(this.difficulty, wave)));
  }

  /** Faz uma única compra ou evolução. Retorna false quando não há o que comprar. */
  private spendNext(): boolean {
    const order = RIVAL_BUILD_ORDER[this.raceId];
    if (this.units.length < this.economy.getMaxUnits()) {
      const cls = order[this.buildIndex % order.length];
      const def = getUnitsByRace(this.raceId).find((u) => u.unitClass === cls)!;
      const front = cls === 'tank' || cls === 'dps' || cls === 'assassin';
      const cell = this.findFreeSlot(front);
      if (!cell || !this.economy.canDeployUnit(def, this.units.length).ok) return false;
      this.economy.spendGold(def.cost);
      const pos = this.map.cellToWorld(cell.col, cell.row);
      this.units.push(CombatUnit.fromPlayerUnit(def, 'player', pos.x, pos.y, cell));
      this.buildIndex += 1;
      this.notify();
      return true;
    }

    const idx = this.units.findIndex((u) => u.level === 1);
    if (idx === -1) return false;
    const old = this.units[idx];
    const def = UNIT_MAP[old.defId];
    if (!this.economy.canUpgradeUnit(def, old.level).ok) return false;
    this.economy.spendGold(getUpgradeCost(def));
    const next = CombatUnit.fromPlayerUnit(def, 'player', old.anchorX, old.anchorY, old.anchorCell, 2);
    next.inheritStats(old);
    this.units[idx] = next;
    if (!this.muted) {
      this.events.emit('unitUpgraded', { x: next.x + this.offsetX, y: next.y, color: next.accentColor, race: next.race });
    }
    this.notify();
    return true;
  }

  private findFreeSlot(front: boolean): GridCell | null {
    const pools = front ? [FRONT_SLOTS, BACK_SLOTS] : [BACK_SLOTS, FRONT_SLOTS];
    for (const [c, row] of pools.flat()) {
      const col = this.mirrored ? this.map.cols - 1 - c : c;
      if (!this.map.isDeployable(col, row)) continue;
      if (this.units.some((u) => u.anchorCell.col === col && u.anchorCell.row === row)) continue;
      return { col, row };
    }
    return null;
  }

  private notify(): void {
    if (!this.muted) this.events.emit('rivalChanged', this.getStatus());
  }
}
