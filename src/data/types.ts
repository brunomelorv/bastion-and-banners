export type RaceId =
  | 'orcs'
  | 'vampires'
  | 'elves'
  | 'paladins'
  | 'undead'
  | 'dwarves'
  | 'draconians'
  | 'demons'
  | 'elementals'
  | 'beasts'
  | 'darkelves'
  | 'celestials';

export type ElementId = 'fire' | 'ice' | 'storm' | 'earth';

/** Assinatura visual de uma magia (ver RaceSpells). */
export type SpellVisual =
  | 'meteor' | 'fire' | 'breath' | 'hellfire' | 'portal' | 'blood' | 'bats'
  | 'blizzard' | 'lightning' | 'water' | 'wind' | 'quake' | 'forge' | 'cannon'
  | 'souls' | 'shadow' | 'venom' | 'howl' | 'claws' | 'judgement' | 'wings' | 'starfall';

export type UnitClass = 'tank' | 'dps' | 'healer' | 'ranged' | 'support' | 'assassin';

/** Nível da tropa: 1 ao recrutar, 2 após a evolução paga. */
export type UnitLevel = 1 | 2 | 3;

export type AttackType = 'melee' | 'ranged' | 'magic' | 'heal';

export type TeamSide = 'player' | 'enemy';

export type GamePhase =
  | 'race_select'
  | 'prep'
  | 'wave_combat'
  | 'pvp_intro'
  | 'pvp_combat'
  | 'victory'
  | 'defeat';

export type AbilityEffectType =
  | 'shield_taunt'
  | 'heavy_cleave'
  | 'aoe_heal'
  | 'single_mega_heal'
  | 'piercing_volley'
  | 'buff_aura'
  | 'debuff_hex'
  | 'shadow_strike'
  | 'boss_slam'
  | 'nova'
  | 'summon'
  | 'raise_dead'
  | 'blood_sacrifice';

/** Efeito persistente aplicado aos inimigos atingidos por uma magia. */
export interface StatusRider {
  /** burn/poison: dano por segundo; slow/vulnerable/weaken: fração; freeze: imobiliza */
  kind: 'burn' | 'poison' | 'slow' | 'freeze' | 'vulnerable' | 'weaken';
  value: number;
  duration: number;
}

export interface SpecialAbilityDef {
  id: string;
  name: string;
  description: string;
  effectType: AbilityEffectType;
  cooldown: number; // segundos
  power: number; // multiplicador ou valor base conforme tipo
  radius?: number; // px (para efeitos em área)
  duration?: number; // segundos (para buffs, debuffs, escudos)
  color: number;
  empowered?: boolean; // versão de nível 2 ou 3, com efeito extra
  /** nível 3: a magia já começa a batalha pronta */
  primed?: boolean;
  vfx?: SpellVisual;
  rider?: StatusRider;
  summonId?: string;
  summonCount?: number;
  stealth?: number; // segundos invisível após o golpe
}

export interface RacialPassiveDef {
  name: string;
  description: string;
  hpMultiplier?: number;
  damageMultiplier?: number;
  attackSpeedMultiplier?: number;
  rangeMultiplier?: number;
  lifesteal?: number; // 0..1
  critChance?: number; // 0..1
  critMultiplier?: number;
  damageReduction?: number; // 0..1
  healPowerMultiplier?: number;
  moveSpeedMultiplier?: number;
  /** dano extra máximo conforme a vida cai (0.35 = +35% com a vida no fim) */
  rageDamage?: number;
  /** fração da vida máxima regenerada por segundo */
  regenPerSecond?: number;
  /** volta uma vez por batalha com esta fração da vida */
  reviveHpRatio?: number;
  /** vida extra das estruturas construídas */
  structureMultiplier?: number;
  /** fração do dano repetida como queimadura */
  burnOnHit?: number;
  /** raio das magias em área */
  areaMultiplier?: number;
  /** dano extra por aliado morto (até 5) */
  allyDeathDamage?: number;
  /** elementos diferentes no mesmo alvo causam uma reação com esta fração do dano */
  elementalCombo?: number;
  /** dano extra contra alvos sem aliados por perto */
  isolatedDamage?: number;
  /** escudo periódico, como fração da vida máxima */
  wardShield?: number;
}

export interface RaceDef {
  id: RaceId;
  name: string;
  shortName: string;
  epithet: string;
  description: string;
  playstyle: string;
  icon: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  cssColor: string;
  cssAccent: string;
  passive: RacialPassiveDef;
}

export interface UnitDef {
  id: string;
  name: string;
  race: RaceId;
  unitClass: UnitClass;
  cost: number;
  maxHp: number;
  damage: number;
  attackSpeed: number; // ataques por segundo
  range: number; // px
  moveSpeed: number; // px por segundo
  attackType: AttackType;
  ability: SpecialAbilityDef;
  description: string;
  weaponTag: 'axe' | 'shield' | 'staff' | 'bow' | 'dagger' | 'banner' | 'sword' | 'orb' | 'cannon';
  /** cor dos projéteis, se diferente da cor da raça */
  tint?: number;
  /** paira no ar: ataques corpo a corpo podem errar */
  hovers?: boolean;
  element?: ElementId;
  deathBlast?: { radius: number; damage: number };
}

/** Segunda fase de um chefe, disparada uma única vez ao cair abaixo de `hpRatio`. */
export interface BossPhaseDef {
  hpRatio: number;
  damageMultiplier: number;
  speedMultiplier: number;
  cooldownMultiplier: number;
  summonId: string;
  summonCount: number;
  text: string;
}

export interface EnemyDef {
  id: string;
  name: string;
  unitClass: UnitClass;
  maxHp: number;
  damage: number;
  attackSpeed: number;
  range: number;
  moveSpeed: number;
  attackType: AttackType;
  goldReward: number;
  baseDamage: number; // dano causado à base por ataque/impacto
  isBoss?: boolean;
  /** voa por cima das tropas direto para a cidadela; só é alcançado por ataques à distância e assassinos */
  flying?: boolean;
  /** explode ao morrer, ferindo as tropas próximas */
  deathBlast?: { radius: number; damage: number };
  phase2?: BossPhaseDef;
  scale?: number;
  color: number;
  accentColor: number;
  ability?: SpecialAbilityDef;
  description: string;
}

export interface WaveSpawnGroup {
  enemyId: string;
  count: number;
  interval: number; // segundos entre spawns
  startDelay: number; // segundos após início da wave
}

export interface WaveDef {
  waveNumber: number;
  name: string;
  description: string;
  completionReward: number;
  isBossWave?: boolean;
  groups: WaveSpawnGroup[];
}

export interface GridCell {
  col: number;
  row: number;
}

/**
 * Formato serializável de um exército.
 * Usado na simulação local de PvP e preparado para futura sincronização multiplayer.
 */
export interface SerializedUnitPlacement {
  unitDefId: string;
  level: UnitLevel;
  col: number;
  row: number;
}

export interface ArmySnapshot {
  ownerId: string;
  ownerName: string;
  raceId: RaceId;
  units: SerializedUnitPlacement[];
  guardian: string | null;
  totalGoldValue: number;
}

export interface BattleSummary {
  outcome: 'victory' | 'defeat';
  reason: 'base_destroyed' | 'rival_destroyed' | 'pvp_victory' | 'pvp_defeat' | 'opponent_left';
  online: boolean;
  /** Arenas vencidas: jogador e rival */
  score: [number, number];
  totalWaves: number;
  difficultyName: string;
  wavesCompleted: number;
  playerRace: RaceId;
  rivalRace?: RaceId;
  rivalName?: string;
  baseHpRemaining: number;
  baseMaxHp: number;
  totalEnemiesSlain: number;
  totalGoldEarned: number;
  playerSurvivors?: number;
  rivalSurvivors?: number;
  playerArmySize: number;
  rivalArmySize?: number;
  mvpUnit?: {
    name: string;
    unitClass: UnitClass;
    damageDealt: number;
    healingDone: number;
    kills: number;
  };
}
