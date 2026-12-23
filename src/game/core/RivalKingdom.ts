import { DIFFICULTIES, DifficultyDef } from '../../data/difficulty';
import { RIVAL_BUILD_ORDER, RIVAL_TITLES } from '../../data/pvpRivals';
import { RACE_LIST } from '../../data/races';
import { GUARDIAN_LIST } from '../../data/guardians';
import { getSabotageCost, SABOTAGE_LIST, SabotageId } from '../../data/sabotage';
import { isArenaNext, WAVES_PER_ARENA } from '../../data/schedule';
import { GridCell, RaceId, UnitLevel } from '../../data/types';
import { getUnitsByRace, UNIT_MAP } from '../../data/units';
import { getUpgradeCost, MAX_LEVEL } from '../../data/upgrades';
import { CombatUnit } from './CombatUnit';
import { EventBus } from './EventBus';
import { Kingdom } from './Kingdom';
import { toWireArmy, WireArmy } from './OnlineMatch';

const FRONT_SLOTS = [[7, 5], [9, 5], [5, 5], [8, 4], [6, 4], [10, 5], [4, 5], [11, 5], [7, 3], [9, 3]];
const BACK_SLOTS = [[8, 7], [6, 7], [10, 7], [5, 7], [9, 7], [7, 6], [11, 7], [9, 6], [4, 7], [5, 6]];

/** Segundos entre uma compra e outra, para dar tempo de acompanhar o rival montando a defesa. */
const THINK_INTERVAL = 0.7;

/**
 * Rival controlado pelo computador: enfrenta as mesmas waves em paralelo, com
 * ouro próprio. É o exército dele que o jogador encontra na Arena.
 */
export class RivalKingdom extends Kingdom {
  readonly raceId: RaceId;
  readonly name: string;
  private readonly mirrored = Math.random() < 0.5;
  private buildIndex = 0;
  private thinkTimer = THINK_INTERVAL;
  /** chamado quando o computador paga para sabotar a próxima wave do jogador */
  onSabotage: (id: SabotageId) => void = () => {};

  constructor(playerRace: RaceId, difficulty: DifficultyDef = DIFFICULTIES.normal, events: EventBus, offsetX: number) {
    super(difficulty, events, offsetX);
    const others = RACE_LIST.filter((r) => r.id !== playerRace);
    this.raceId = others[Math.floor(Math.random() * others.length)].id;
    const titles = RIVAL_TITLES[this.raceId];
    this.name = titles[Math.floor(Math.random() * titles.length)];
  }

  getArmy(): WireArmy {
    return toWireArmy(this.units, this.guardian);
  }

  /** Monstros enviados pelo jogador para a próxima wave deste reino. */
  receiveSabotage(id: SabotageId): void {
    this.sabotage.push(id);
  }

  /** Começa a próxima wave; se a anterior ainda não acabou, resolve o resto dela antes. */
  startWave(): void {
    this.resolveCurrentWave();
    if (this.isDefeated()) return;
    this.finishPreparation();
    this.beginWave();
  }

  /** Gasta de uma vez todo o ouro que ainda daria para usar. */
  finishPreparation(arena = false): void {
    this.considerGuardian(arena);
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
    this.stepWave(dt);
    if (this.isDefeated()) {
      this.fighting = false;
      this.notify();
      return;
    }
    if (this.isWaveOver()) {
      const done = this.endWave();
      if (!done) return;
      this.economy.addGold(Math.round(done.completionReward * this.difficulty.rivalIncome));
      this.considerSabotage();
    }
  }

  protected onEnemyKilled(enemy: CombatUnit): void {
    this.economy.addGold(Math.round(enemy.goldReward * this.difficulty.rivalIncome));
  }

  /** Faz uma única compra, ou evolução. Retorna false quando não há o que comprar. */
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

    // Primeiro todos ao nível 2, depois todos ao 3
    const lowest = Math.min(...this.units.map((u) => u.level));
    if (lowest === MAX_LEVEL) return false;
    const idx = this.units.findIndex((u) => u.level === lowest);
    const old = this.units[idx];
    const def = UNIT_MAP[old.defId];
    if (!this.economy.canUpgradeUnit(def, old.level).ok) return false;
    this.economy.spendGold(getUpgradeCost(def, old.level));
    const next = CombatUnit.fromPlayerUnit(def, 'player', old.anchorX, old.anchorY, old.anchorCell, (old.level + 1) as UnitLevel);
    next.inheritStats(old);
    this.units[idx] = next;
    if (!this.muted) {
      this.events.emit('unitUpgraded', { x: next.x + this.offsetX, y: next.y, color: next.accentColor, race: next.race });
    }
    this.notify();
    return true;
  }

  /** Nos chefes e na Arena (ou com o exército completo), invoca o melhor guardião que o ouro permitir. */
  private considerGuardian(arena: boolean): void {
    if (this.guardian || this.units.length < this.economy.getMaxUnits() || this.units.some((u) => u.level === 1)) return;
    const maxed = this.units.every((u) => u.level === MAX_LEVEL);
    const wave = this.waves.getCurrentWaveDef();
    if (!maxed && !arena && wave && !wave.isBossWave) return;
    const best = [...GUARDIAN_LIST].sort((a, b) => b.cost - a.cost).find((g) => this.economy.canAfford(g.cost));
    if (!best) return;
    this.economy.spendGold(best.cost);
    this.summonGuardian(best.id, this.waves.getCompletedCount() + 1);
    this.notify();
  }

  /** De vez em quando troca parte do ouro por monstros na próxima wave do jogador. */
  private considerSabotage(): void {
    const done = this.waves.getCompletedCount();
    // Antes de uma Arena não há wave para sabotar
    if (isArenaNext(done, Math.ceil(done / WAVES_PER_ARENA) - 1)) return;
    if (Math.random() >= this.difficulty.rivalSabotage) return;
    const options = SABOTAGE_LIST.filter(
      (s) => done + 1 >= s.minWave && this.economy.canAfford(getSabotageCost(s.id, done + 1))
    );
    if (options.length === 0) return;
    const { id } = options[Math.floor(Math.random() * options.length)];
    this.economy.spendGold(getSabotageCost(id, done + 1));
    this.onSabotage(id);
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
}
