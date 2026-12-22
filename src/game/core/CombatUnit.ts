import { BALANCE_CONFIG } from '../../data/balance';
import { RACES } from '../../data/races';
import { EnemyModifiers } from '../../data/difficulty';
import { getLeveledDef } from '../../data/upgrades';
import {
  AttackType,
  BossPhaseDef,
  EnemyDef,
  GridCell,
  RaceId,
  SpecialAbilityDef,
  TeamSide,
  UnitClass,
  UnitDef,
  UnitLevel,
} from '../../data/types';

export interface ActiveStatus {
  kind: 'damage_buff' | 'speed_buff' | 'slow' | 'vulnerable' | 'taunt';
  value: number;
  remaining: number;
  sourceId?: string;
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
      this.abilityCooldown = this.ability.cooldown * 0.45;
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
      scale: (def.unitClass === 'tank' ? 1.08 : 1.0) * (level === 2 ? BALANCE_CONFIG.upgrade.scale : 1),
      primaryColor: race.primaryColor,
      accentColor: race.accentColor,
      weaponTag: def.weaponTag,
      ability: def.ability,
      maxHp,
      damage,
      attackSpeed,
      range,
      moveSpeed: def.moveSpeed,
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

  static fromWaveEnemy(
    def: EnemyDef,
    x: number,
    y: number,
    mods: EnemyModifiers = { hp: 1, damage: 1 }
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
      goldReward: def.goldReward,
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
    this.attackCooldown = 0;
    this.hitFlashTimer = 0;
    this.attackAnimTimer = 0;
    if (this.ability) {
      this.abilityCooldown = this.ability.cooldown * 0.4;
    }
    this.x = this.anchorX;
    this.y = this.anchorY;
  }

  tickTimers(dt: number): void {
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
    }
    return Math.round(this.baseAttackDamage * mult);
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

  getTauntTargetId(): string | null {
    const taunt = this.statuses.find((s) => s.kind === 'taunt');
    return taunt?.sourceId ?? null;
  }

  getHpRatio(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  takeDamage(rawAmount: number): { actualDamage: number; absorbedByShield: number; killed: boolean } {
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
