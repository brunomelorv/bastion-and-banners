import { BALANCE_CONFIG } from '../../data/balance';
import { UnitDef, UnitLevel } from '../../data/types';
import { getUpgradeCost, MAX_LEVEL } from '../../data/upgrades';

export class EconomyManager {
  private gold: number = BALANCE_CONFIG.economy.startingGold;
  private totalGoldEarned: number = BALANCE_CONFIG.economy.startingGold;
  private maxUnits: number = BALANCE_CONFIG.economy.maxUnitsOnField;

  reset(): void {
    this.gold = BALANCE_CONFIG.economy.startingGold;
    this.totalGoldEarned = BALANCE_CONFIG.economy.startingGold;
    this.maxUnits = BALANCE_CONFIG.economy.maxUnitsOnField;
  }

  getGold(): number {
    return this.gold;
  }

  getTotalGoldEarned(): number {
    return this.totalGoldEarned;
  }

  getMaxUnits(): number {
    return this.maxUnits;
  }

  canAfford(cost: number): boolean {
    return this.gold >= cost;
  }

  canDeployUnit(unit: UnitDef, currentUnitCount: number): { ok: boolean; reason?: string } {
    if (currentUnitCount >= this.maxUnits) {
      return { ok: false, reason: `Limite máximo de ${this.maxUnits} unidades atingido.` };
    }
    if (!this.canAfford(unit.cost)) {
      return { ok: false, reason: `Ouro insuficiente (custa ${unit.cost}g).` };
    }
    return { ok: true };
  }

  canUpgradeUnit(def: UnitDef, level: UnitLevel): { ok: boolean; reason?: string } {
    if (level >= MAX_LEVEL) return { ok: false, reason: 'Esta tropa já está no nível máximo.' };
    const cost = getUpgradeCost(def, level);
    if (!this.canAfford(cost)) return { ok: false, reason: `Ouro insuficiente (evoluir custa ${cost}g).` };
    return { ok: true };
  }

  spendGold(amount: number): boolean {
    if (amount < 0 || this.gold < amount) return false;
    this.gold -= amount;
    return true;
  }

  addGold(amount: number): void {
    if (amount <= 0) return;
    this.gold += amount;
    this.totalGoldEarned += amount;
  }

  /** Devolve um gasto cancelado, sem contar como ouro ganho. */
  refund(amount: number): void {
    this.gold += amount;
  }

  getSellRefund(unitCost: number): number {
    return Math.round(unitCost * BALANCE_CONFIG.economy.sellRefundRatio);
  }

  sellUnit(unitCost: number): number {
    const refund = this.getSellRefund(unitCost);
    this.gold += refund;
    return refund;
  }
}
