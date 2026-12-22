import { AttackType, UnitClass } from './types';

/** Criatura ou estrutura temporária criada por uma habilidade. */
export interface SummonDef {
  id: string;
  name: string;
  unitClass: UnitClass;
  attackType: AttackType;
  maxHp: number;
  damage: number;
  attackSpeed: number;
  range: number;
  moveSpeed: number;
  lifetime: number; // segundos
  scale: number;
  color: number;
  accentColor: number;
  hovers?: boolean;
  structure?: boolean;
  deathBlast?: { radius: number; damage: number };
}

export const SUMMONS: Record<string, SummonDef> = {
  sum_bat: {
    id: 'sum_bat', name: 'Morcego', unitClass: 'dps', attackType: 'melee',
    maxHp: 75, damage: 15, attackSpeed: 1.6, range: 36, moveSpeed: 130, lifetime: 9,
    scale: 0.9, color: 0x3b0b18, accentColor: 0xff2d55, hovers: true,
  },
  sum_skeleton: {
    id: 'sum_skeleton', name: 'Esqueleto Erguido', unitClass: 'dps', attackType: 'melee',
    maxHp: 130, damage: 17, attackSpeed: 1, range: 40, moveSpeed: 72, lifetime: 14,
    scale: 0.88, color: 0x64748b, accentColor: 0x7dffb0,
  },
  sum_turret: {
    id: 'sum_turret', name: 'Torreta', unitClass: 'ranged', attackType: 'ranged',
    maxHp: 210, damage: 20, attackSpeed: 1.5, range: 225, moveSpeed: 0, lifetime: 15,
    scale: 1, color: 0x57534e, accentColor: 0xffb13d, structure: true,
  },
  sum_imp: {
    id: 'sum_imp', name: 'Diabrete', unitClass: 'dps', attackType: 'melee',
    maxHp: 90, damage: 15, attackSpeed: 1.2, range: 38, moveSpeed: 105, lifetime: 9,
    scale: 0.75, color: 0x991b1b, accentColor: 0xff6a1a, deathBlast: { radius: 70, damage: 45 },
  },
};
