import { BALANCE_CONFIG } from '../../data/balance';
import { RACES } from '../../data/races';
import { SummonDef } from '../../data/summons';
import { EnemyModifiers } from '../../data/difficulty';
import { GuardianDef } from '../../data/guardians';
import { getLeveledDef } from '../../data/upgrades';
import {
  AttackType,
  BossPhaseDef,
  ElementId,
  EnemyDef,
  GridCell,
  RacialPassiveDef,
  RaceId,
  SpecialAbilityDef,
  TeamSide,
  UnitClass,
  UnitDef,
  UnitLevel,
} from '../../data/types';

export interface ActiveStatus {
  kind:
    | 'damage_buff'
    | 'speed_buff'
    | 'slow'
    | 'vulnerable'
    | 'taunt'
    | 'burn'
    | 'poison'
    | 'freeze'
    | 'weaken'
    | 'stealth';
  value: number;
  remaining: number;
  sourceId?: string;
  /** quem recebe o crédito pelo dano contínuo */
  source?: CombatUnit;
}

let nextRuntimeId = 1;

export class CombatUnit {
  readonly id: string;
  readonly defId: string;
  readonly level: UnitLevel;
  readonly name: string;
  readonly team: TeamSide;
  readonly race?: RaceId;
  readonly unitClass: UnitClass;
  readonly attackType: AttackType;
  readonly isBoss: boolean;
  readonly isWaveEnemy: boolean;
  readonly flying: boolean;
  readonly deathBlast?: EnemyDef['deathBlast'];
  readonly phase2?: BossPhaseDef;
  readonly passive: Partial<RacialPassiveDef>;
  readonly hovers: boolean;
  readonly element?: ElementId;
  /** criatura ou estrutura temporária; dano e abates contam para o dono */
  readonly owner?: CombatUnit;
  readonly isStructure: boolean;
  /** invocado com ouro para uma única batalha */
  readonly isGuardian: boolean;
  readonly cost: number;
  readonly goldReward: number;
  readonly baseDamage: number;
  readonly scale: number;
  readonly primaryColor: number;
  readonly accentColor: number;
  readonly weaponTag?: UnitDef['weaponTag'];
  readonly ability?: SpecialAbilityDef;

  // Atributos efetivos (já com bônus racial aplicado)
  readonly maxHp: number;
  readonly baseAttackDamage: number;
  readonly baseAttackSpeed: number;
  readonly attackRange: number;
  readonly baseMoveSpeed: number;
  readonly lifesteal: number;
  readonly critChance: number;
  readonly critMultiplier: number;
  readonly damageReduction: number;
  readonly healPowerMultiplier: number;

  // Estado dinâmico
  hp: number;
  shield: number = 0;
  shieldTimer: number = 0;
  alive: boolean = true;
  /** chefe já entrou na segunda fase */
  enraged: boolean = false;
  /** ressurreição racial já gasta nesta batalha */
  reviveUsed: boolean = false;
  /** aliados perdidos nesta batalha (passiva dos Demônios) */
  deathStacks: number = 0;
  /** último elemento aplicado neste alvo */
  elementMark: { element: ElementId; remaining: number } | null = null;
  reactionCooldown: number = 0;
  /** relógios dos efeitos periódicos */
  effectClock: number = 0;
  wardClock: number = 0;
  lifetime: number = Infinity;

  x: number;
  y: number;
  anchorCell: GridCell;
  anchorX: number;
  anchorY: number;

  // Navegação TD: faixa vertical pela qual o invasor desce do norte
  readonly laneX: number;

  // Timers de combate
  attackCooldown: number = 0;
  abilityCooldown: number = 0;
  statuses: ActiveStatus[] = [];

  // Feedback visual
  hitFlashTimer: number = 0;
  attackAnimTimer: number = 0;
  facing: 1 | -1 = 1;

  // Estatísticas acumuladas
  damageDealt: number = 0;
  healingDone: number = 0;
  kills: number = 0;

  private constructor(params: {
    defId: string;
    level: UnitLevel;
    name: string;
    team: TeamSide;
    race?: RaceId;
    unitClass: UnitClass;
    attackType: AttackType;
    isBoss: boolean;
    isWaveEnemy: boolean;
    flying?: boolean;
    deathBlast?: EnemyDef['deathBlast'];
    phase2?: BossPhaseDef;
    passive?: RacialPassiveDef;
    hovers?: boolean;
    element?: ElementId;
    owner?: CombatUnit;
    isStructure?: boolean;
    isGuardian?: boolean;
    cost: number;
    goldReward: number;
    baseDamage: number;
    scale: number;
    primaryColor: number;
    accentColor: number;
    weaponTag?: UnitDef['weaponTag'];
    ability?: SpecialAbilityDef;
    maxHp: number;
    damage: number;
    attackSpeed: number;
    range: number;
    moveSpeed: number;
    lifesteal: number;
    critChance: number;
    critMultiplier: number;
    damageReduction: number;
    healPowerMultiplier: number;
    x: number;
    y: number;
    anchorCell: GridCell;
  }) {
    this.id = `u_${nextRuntimeId++}`;
    this.defId = params.defId;
    this.level = params.level;
    this.name = params.name;
    this.team = params.team;
    this.race = params.race;
    this.unitClass = params.unitClass;
    this.attackType = params.attackType;
    this.isBoss = params.isBoss;
    this.isWaveEnemy = params.isWaveEnemy;
    this.flying = params.flying ?? false;
    this.deathBlast = params.deathBlast;
    this.phase2 = params.phase2;
    this.passive = params.passive ?? {};
    this.hovers = params.hovers ?? false;
    this.element = params.element;
    this.owner = params.owner;
    this.isStructure = params.isStructure ?? false;
    this.isGuardian = params.isGuardian ?? false;
    this.cost = params.cost;
    this.goldReward = params.goldReward;
    this.baseDamage = params.baseDamage;
    this.scale = params.scale;
    this.primaryColor = params.primaryColor;
    this.accentColor = params.accentColor;
    this.weaponTag = params.weaponTag;
    this.ability = params.ability;

    this.maxHp = params.maxHp;
    this.hp = params.maxHp;
    this.baseAttackDamage = params.damage;
    this.baseAttackSpeed = params.attackSpeed;
    this.attackRange = params.range;
    this.baseMoveSpeed = params.moveSpeed;
    this.lifesteal = params.lifesteal;
    this.critChance = params.critChance;
    this.critMultiplier = params.critMultiplier;
    this.damageReduction = params.damageReduction;
    this.healPowerMultiplier = params.healPowerMultiplier;

    this.x = params.x;
    this.y = params.y;
    this.laneX = params.x;
    this.anchorX = params.x;
    this.anchorY = params.y;
    this.anchorCell = { ...params.anchorCell };
    this.facing = params.team === 'player' ? 1 : -1;

    // Cooldown inicial pequeno para habilidades não dispararem no frame 0
    if (this.ability) {
      this.abilityCooldown = this.ability.primed ? 0 : this.ability.cooldown * 0.45;
    }
  }

  static fromPlayerUnit(
    baseDef: UnitDef,
    team: TeamSide,
    x: number,
    y: number,
    anchorCell: GridCell,
    level: UnitLevel = 1
  ): CombatUnit {
    const def = getLeveledDef(baseDef, level);
    const race = RACES[def.race];
    const p = race.passive;
    const growth = BALANCE_CONFIG.upgrade.passiveMultiplier[level === 3 ? 3 : 2];

    const maxHp = Math.round(def.maxHp * (p.hpMultiplier ?? 1));
    const damage = Math.round(def.damage * (p.damageMultiplier ?? 1));
    const attackSpeed = Number((def.attackSpeed * (p.attackSpeedMultiplier ?? 1)).toFixed(2));
    const range = Math.round(def.range * (p.rangeMultiplier ?? 1));

    return new CombatUnit({
      defId: def.id,
      level,
      name: def.name,
      team,
      race: def.race,
      unitClass: def.unitClass,
      attackType: def.attackType,
      isBoss: false,
      isWaveEnemy: false,
      cost: def.cost,
      goldReward: 0,
      baseDamage: 0,
      scale: (def.unitClass === 'tank' ? 1.08 : 1.0) * BALANCE_CONFIG.upgrade.scale[level],
      primaryColor: race.primaryColor,
      accentColor: def.tint ?? race.accentColor,
      weaponTag: def.weaponTag,
      passive:
        level > 1
          ? {
              ...p,
              reviveHpRatio: p.reviveHpRatio && p.reviveHpRatio * growth,
              allyDeathDamage: p.allyDeathDamage && p.allyDeathDamage * growth,
            }
          : p,
      hovers: def.hovers,
      element: def.element,
      deathBlast: def.deathBlast && {
        radius: def.deathBlast.radius,
        damage: Math.round(def.deathBlast.damage * (def.damage / baseDef.damage)),
      },
      ability:
        p.areaMultiplier && def.ability.radius
          ? { ...def.ability, radius: Math.round(def.ability.radius * p.areaMultiplier) }
          : def.ability,
      maxHp,
      damage,
      attackSpeed,
      range,
      moveSpeed: def.moveSpeed * (p.moveSpeedMultiplier ?? 1),
      lifesteal: p.lifesteal ?? 0,
      critChance: p.critChance ?? (def.unitClass === 'assassin' ? 0.2 : 0.05),
      critMultiplier: p.critMultiplier ?? BALANCE_CONFIG.combat.defaultCritMultiplier,
      damageReduction: p.damageReduction ?? (def.unitClass === 'tank' ? 0.14 : 0),
      healPowerMultiplier: p.healPowerMultiplier ?? 1,
      x,
      y,
      anchorCell,
    });
  }

  static fromSummon(def: SummonDef, owner: CombatUnit, x: number, y: number, power: number): CombatUnit {
    const p = owner.passive;
    const hp = def.maxHp * power * (def.structure ? (p.structureMultiplier ?? 1) : 1);
    const unit = new CombatUnit({
      defId: def.id,
      level: 1,
      name: def.name,
      team: owner.team,
      race: owner.race,
      unitClass: def.unitClass,
      attackType: def.attackType,
      isBoss: false,
      isWaveEnemy: false,
      cost: 0,
      goldReward: 0,
      baseDamage: 0,
      scale: def.scale,
      primaryColor: def.color,
      accentColor: def.accentColor,
      deathBlast: def.deathBlast && {
        radius: def.deathBlast.radius,
        damage: Math.round(def.deathBlast.damage * power),
      },
      hovers: def.hovers,
      owner,
      isStructure: def.structure,
      maxHp: Math.round(hp),
      damage: Math.round(def.damage * power),
      attackSpeed: def.attackSpeed,
      range: def.range,
      moveSpeed: def.moveSpeed,
      lifesteal: 0,
      critChance: 0.05,
      critMultiplier: 1.5,
      damageReduction: 0,
      healPowerMultiplier: 1,
      x,
      y,
      anchorCell: { col: -1, row: -1 },
    });
    unit.lifetime = def.lifetime;
    return unit;
  }

  static fromGuardian(def: GuardianDef, team: TeamSide, x: number, y: number, power: number): CombatUnit {
    return new CombatUnit({
      defId: def.id,
      level: 1,
      name: def.name,
      team,
      unitClass: def.unitClass,
      attackType: def.attackType,
      isBoss: false,
      isWaveEnemy: false,
      isGuardian: true,
      cost: def.cost,
      goldReward: 0,
      baseDamage: 0,
      scale: def.scale,
      primaryColor: def.color,
      accentColor: def.accentColor,
      ability: def.ability,
      maxHp: Math.round(def.maxHp * power),
      damage: Math.round(def.damage * power),
      attackSpeed: def.attackSpeed,
      range: def.range,
      moveSpeed: def.moveSpeed,
      lifesteal: 0,
      critChance: 0.1,
      critMultiplier: BALANCE_CONFIG.combat.defaultCritMultiplier,
      damageReduction: def.unitClass === 'tank' ? 0.2 : 0.08,
      healPowerMultiplier: power,
      x,
      y,
      anchorCell: { col: -1, row: -1 },
    });
  }

  static fromWaveEnemy(
    def: EnemyDef,
    x: number,
    y: number,
    mods: EnemyModifiers = { hp: 1, damage: 1 },
    sabotage = false
  ): CombatUnit {
    return new CombatUnit({
      defId: def.id,
      level: 1,
      name: def.name,
      team: 'enemy',
      unitClass: def.unitClass,
      attackType: def.attackType,
      isBoss: Boolean(def.isBoss),
      isWaveEnemy: true,
      flying: def.flying,
      deathBlast: def.deathBlast && {
        radius: def.deathBlast.radius,
        damage: Math.round(def.deathBlast.damage * mods.damage),
      },
      phase2: def.phase2,
      cost: 0,
      goldReward: sabotage ? 0 : def.goldReward,
      baseDamage: Math.round(def.baseDamage * mods.damage),
      scale: def.scale ?? 1.0,
      primaryColor: def.color,
      accentColor: def.accentColor,
      ability: def.ability,
      maxHp: Math.round(def.maxHp * mods.hp),
      damage: Math.round(def.damage * mods.damage),
      attackSpeed: def.attackSpeed,
      range: def.range,
      moveSpeed: def.moveSpeed * BALANCE_CONFIG.combat.tdEnemyMoveScale,
      lifesteal: 0,
      critChance: def.unitClass === 'assassin' ? 0.15 : 0.04,
      critMultiplier: 1.45,
      damageReduction: def.isBoss ? 0.15 : def.unitClass === 'tank' ? 0.1 : 0,
      healPowerMultiplier: 1,
      x,
      y,
      anchorCell: { col: 0, row: 0 },
    });
  }

  /** Herda o histórico de combate (dano, cura, abates) de outra instância da mesma tropa. */
  inheritStats(from: CombatUnit): void {
    this.damageDealt = from.damageDealt;
    this.healingDone = from.healingDone;
    this.kills = from.kills;
  }

  setAnchor(cell: GridCell, worldX: number, worldY: number): void {
    this.anchorCell = { ...cell };
    this.anchorX = worldX;
    this.anchorY = worldY;
    this.x = worldX;
    this.y = worldY;
  }

  restoreForNewRound(): void {
    this.hp = this.maxHp;
    this.alive = true;
    this.shield = 0;
    this.shieldTimer = 0;
    this.statuses = [];
    this.reviveUsed = false;
    this.deathStacks = 0;
    this.elementMark = null;
    this.reactionCooldown = 0;
    this.effectClock = 0;
    this.wardClock = 0;
    this.attackCooldown = 0;
    this.hitFlashTimer = 0;
    this.attackAnimTimer = 0;
    if (this.ability) {
      this.abilityCooldown = this.ability.primed ? 0 : this.ability.cooldown * 0.4;
    }
    this.x = this.anchorX;
    this.y = this.anchorY;
  }

  tickTimers(dt: number): void {
    if (this.reactionCooldown > 0) this.reactionCooldown -= dt;
    if (this.elementMark && (this.elementMark.remaining -= dt) <= 0) this.elementMark = null;
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.abilityCooldown > 0) this.abilityCooldown = Math.max(0, this.abilityCooldown - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);

    if (this.shieldTimer > 0) {
      this.shieldTimer -= dt;
      if (this.shieldTimer <= 0) {
        this.shield = 0;
        this.shieldTimer = 0;
      }
    }

    for (let i = this.statuses.length - 1; i >= 0; i--) {
      this.statuses[i].remaining -= dt;
      if (this.statuses[i].remaining <= 0) {
        this.statuses.splice(i, 1);
      }
    }
  }

  addStatus(status: ActiveStatus): void {
    const existing = this.statuses.find((s) => s.kind === status.kind);
    if (existing) {
      existing.value = Math.max(existing.value, status.value);
      existing.remaining = Math.max(existing.remaining, status.remaining);
      existing.sourceId = status.sourceId ?? existing.sourceId;
      existing.source = status.source ?? existing.source;
    } else {
      this.statuses.push({ ...status });
    }
  }

  addShield(amount: number, duration: number): number {
    const scaled = Math.round(amount * this.healPowerMultiplier);
    this.shield = Math.max(this.shield, scaled);
    this.shieldTimer = Math.max(this.shieldTimer, duration);
    return scaled;
  }

  getEffectiveDamage(): number {
    let mult = this.enraged ? this.phase2!.damageMultiplier : 1;
    for (const s of this.statuses) {
      if (s.kind === 'damage_buff') mult += s.value;
      if (s.kind === 'weaken') mult -= s.value;
    }
    mult += (this.passive.rageDamage ?? 0) * (1 - this.getHpRatio());
    mult += (this.passive.allyDeathDamage ?? 0) * Math.min(5, this.deathStacks);
    return Math.round(this.baseAttackDamage * Math.max(0.3, mult));
  }

  getEffectiveAttackSpeed(): number {
    let mult = this.enraged ? this.phase2!.speedMultiplier : 1;
    for (const s of this.statuses) {
      if (s.kind === 'speed_buff') mult += s.value;
      if (s.kind === 'slow') mult -= s.value * 0.5;
    }
    return Math.max(0.35, this.baseAttackSpeed * mult);
  }

  getEffectiveMoveSpeed(): number {
    let mult = this.enraged ? this.phase2!.speedMultiplier : 1;
    for (const s of this.statuses) {
      if (s.kind === 'slow') mult -= s.value;
    }
    return Math.max(18, this.baseMoveSpeed * mult);
  }

  hasStatus(kind: ActiveStatus['kind']): boolean {
    return this.statuses.some((s) => s.kind === kind);
  }

  getTauntTargetId(): string | null {
    const taunt = this.statuses.find((s) => s.kind === 'taunt');
    return taunt?.sourceId ?? null;
  }

  getHpRatio(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  takeDamage(rawAmount: number): { actualDamage: number; absorbedByShield: number; killed: boolean; revived?: boolean } {
    if (!this.alive) return { actualDamage: 0, absorbedByShield: 0, killed: false };

    let vulnMult = 1;
    for (const s of this.statuses) {
      if (s.kind === 'vulnerable') vulnMult += s.value;
    }

    const reduction = Math.min(BALANCE_CONFIG.combat.maxArmorReduction, this.damageReduction);
    let finalDmg = Math.max(1, Math.round(rawAmount * (1 - reduction) * vulnMult));
    let absorbedByShield = 0;

    if (this.shield > 0) {
      absorbedByShield = Math.min(this.shield, finalDmg);
      this.shield -= absorbedByShield;
      finalDmg -= absorbedByShield;
    }

    this.hp = Math.max(0, this.hp - finalDmg);
    this.hitFlashTimer = 0.14;

    let killed = false;
    if (this.hp <= 0 && this.passive.reviveHpRatio && !this.reviveUsed) {
      this.reviveUsed = true;
      this.hp = Math.round(this.maxHp * this.passive.reviveHpRatio);
      this.statuses = [];
      return { actualDamage: finalDmg, absorbedByShield, killed: false, revived: true };
    }
    if (this.hp <= 0) {
      this.alive = false;
      killed = true;
    }

    return { actualDamage: finalDmg, absorbedByShield, killed };
  }

  heal(amount: number): number {
    if (!this.alive || amount <= 0) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + Math.round(amount));
    return this.hp - before;
  }
}
