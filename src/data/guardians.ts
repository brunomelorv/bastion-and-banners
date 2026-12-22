import { AttackType, SpecialAbilityDef, UnitClass } from './types';

export type GuardianId = 'gua_golem' | 'gua_spirit' | 'gua_dragon';

/** Criatura poderosa invocada com ouro: luta uma única batalha e não ocupa vaga no exército. */
export interface GuardianDef {
  id: GuardianId;
  name: string;
  icon: string;
  cost: number;
  unitClass: UnitClass;
  maxHp: number;
  damage: number;
  attackSpeed: number;
  range: number;
  moveSpeed: number;
  attackType: AttackType;
  scale: number;
  color: number;
  accentColor: number;
  ability: SpecialAbilityDef;
  description: string;
}

export const GUARDIANS: Record<GuardianId, GuardianDef> = {
  gua_golem: {
    id: 'gua_golem',
    name: 'Golem Guardião',
    icon: '🗿',
    cost: 350,
    unitClass: 'tank',
    maxHp: 2200,
    damage: 48,
    attackSpeed: 0.7,
    range: 52,
    moveSpeed: 62,
    attackType: 'melee',
    scale: 1.5,
    color: 0x3f7a5a,
    accentColor: 0x4ade80,
    ability: {
      id: 'gua_golem_wall',
      name: 'Muralha Viva',
      description: 'Ganha escudo de 500 HP e provoca os inimigos próximos por 4s.',
      effectType: 'shield_taunt',
      cooldown: 9,
      power: 500,
      radius: 170,
      duration: 4,
      color: 0x4ade80,
      vfx: 'quake',
    },
    description: 'Segura a linha de frente e atrai os golpes para si.',
  },
  gua_spirit: {
    id: 'gua_spirit',
    name: 'Espírito da Aurora',
    icon: '🕊️',
    cost: 500,
    unitClass: 'healer',
    maxHp: 1100,
    damage: 60,
    attackSpeed: 0.9,
    range: 260,
    moveSpeed: 74,
    attackType: 'heal',
    scale: 1.45,
    color: 0xfde68a,
    accentColor: 0xfff3b0,
    ability: {
      id: 'gua_spirit_dawn',
      name: 'Amanhecer',
      description: 'Cura 260 HP do aliado mais ferido e de quem estiver próximo.',
      effectType: 'aoe_heal',
      cooldown: 7,
      power: 260,
      radius: 190,
      color: 0xffe27a,
      vfx: 'wings',
    },
    description: 'Cura o exército inteiro durante a batalha.',
  },
  gua_dragon: {
    id: 'gua_dragon',
    name: 'Dragão Ancestral',
    icon: '🐲',
    cost: 900,
    unitClass: 'dps',
    maxHp: 2600,
    damage: 120,
    attackSpeed: 0.85,
    range: 70,
    moveSpeed: 70,
    attackType: 'melee',
    scale: 1.35,
    color: 0x0f766e,
    accentColor: 0x5effe6,
    ability: {
      id: 'gua_dragon_meteor',
      name: 'Chuva de Meteoros',
      description: 'Atinge o maior grupo de inimigos com 220% de dano e deixa todos em chamas.',
      effectType: 'nova',
      cooldown: 7,
      power: 2.2,
      radius: 130,
      color: 0x5effe6,
      vfx: 'meteor',
      rider: { kind: 'burn', value: 35, duration: 4 },
    },
    description: 'O mais caro e o mais destruidor. Ideal contra chefes e na Arena.',
  },
};

export const GUARDIAN_LIST = Object.values(GUARDIANS);

/** Os guardiões acompanham o avanço da campanha; `step` é o número da wave (ou o seguinte à última, na Arena). */
export function getGuardianPower(step: number): number {
  return 1 + 0.07 * Math.max(0, step - 5);
}
