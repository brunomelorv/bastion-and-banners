import { BALANCE_CONFIG } from '../../data/balance';
import { SUMMONS } from '../../data/summons';
import { BossPhaseDef, SpecialAbilityDef, StatusRider } from '../../data/types';
import { CombatUnit } from './CombatUnit';
import { EventBus, ProjectileSnapshot } from './EventBus';
import { MapLayout } from './MapLayout';
import { Rng } from './Rng';

interface ActiveProjectile {
  id: string;
  attacker: CombatUnit;
  target: CombatUnit;
  x: number;
  y: number;
  speed: number;
  damage: number;
  isCrit: boolean;
  color: number;
  kind: ProjectileSnapshot['kind'];
  empowered: boolean;
  rider?: StatusRider;
  isHeal?: boolean;
  healAmount?: number;
}

export interface SimulatorCallbacks {
  onEnemyKilled: (enemy: CombatUnit) => void;
  onBaseHit: (damage: number) => void;
  onSummon: (enemyId: string, x: number, y: number) => void;
  onBossPhase?: (text: string) => void;
}

let projectileSeq = 1;

/** Intervalo entre os pulsos de queimadura, veneno e regeneração. */
const EFFECT_PULSE = 0.5;
const WARD_INTERVAL = 8;
const MAX_SUMMONS_PER_OWNER = 4;
const HOVER_DODGE = 0.25;
const SACRIFICE_RATIO = 0.15;
const SACRIFICE_BUFF = 0.25;
const ISOLATION_RADIUS = 110;

function shuffled<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class BattleSimulator {
  private projectiles: ActiveProjectile[] = [];
  private mode: 'td' | 'pvp' = 'td';
  private elapsed = 0;
  /** unidades do passo atual, para efeitos que atingem uma área (explosões) */
  private field: CombatUnit[] = [];
  /** todas as unidades recebidas neste passo, inclusive as mortas (para ressurreições) */
  private roster: CombatUnit[] = [];
  private summons: CombatUnit[] = [];
  private rng: Rng = Math.random;

  constructor(
    private readonly map: MapLayout,
    private readonly events: EventBus
  ) {}

  /** Sorteios repetíveis, para os dois lados de uma partida online verem o mesmo combate. */
  setRng(rng: Rng): void {
    this.rng = rng;
  }

  setMode(mode: 'td' | 'pvp'): void {
    this.mode = mode;
    this.projectiles = [];
    this.summons = [];
  }

  /** Limpa o estado de combate no início/fim de cada wave. */
  resetRound(): void {
    this.projectiles = [];
    this.summons = [];
    this.elapsed = 0;
  }

  /** Criaturas e estruturas temporárias dos dois lados. */
  getSummons(): CombatUnit[] {
    return this.summons;
  }

  getProjectiles(): ProjectileSnapshot[] {
    return this.projectiles.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      targetX: p.target.x,
      targetY: p.target.y,
      color: p.color,
      kind: p.kind,
      race: p.attacker.race,
      empowered: p.empowered,
      level: p.attacker.level,
    }));
  }

  update(dt: number, units: CombatUnit[], callbacks: SimulatorCallbacks): void {
    this.elapsed += dt;
    this.roster = units;
    this.summons = this.summons.filter((u) => u.alive);
    const aliveUnits = [...units, ...this.summons].filter((u) => u.alive);
    this.field = aliveUnits;

    // 1. Atualiza timers de todas as unidades vivas
    for (const unit of aliveUnits) {
      unit.tickTimers(dt);
      this.tickEffects(dt, unit, callbacks);
    }

    // 2. Executa comportamento de cada unidade. Na Arena a ordem é sorteada a cada
    // passo: com ordem fixa, um dos lados sempre agiria primeiro e levaria vantagem.
    const turnOrder = this.mode === 'pvp' ? shuffled(aliveUnits, this.rng) : aliveUnits;
    for (const unit of turnOrder) {
      if (!unit.alive || unit.hasStatus('freeze')) continue;

      if (this.mode === 'td' && unit.isWaveEnemy) {
        this.updateWaveEnemy(dt, unit, aliveUnits, callbacks);
      } else {
        this.updateAutoUnit(dt, unit, aliveUnits, callbacks);
      }
    }

    // 3. Separação leve entre unidades próximas para boa legibilidade visual
    this.applySoftSeparation(dt, aliveUnits);

    // 4. Atualiza projéteis em voo
    this.updateProjectiles(dt, callbacks);
  }

  /** Efeitos periódicos: duração de invocações, queimadura, veneno, regeneração e escudo racial. */
  private tickEffects(dt: number, unit: CombatUnit, callbacks: SimulatorCallbacks): void {
    if (unit.owner && (unit.lifetime -= dt) <= 0) {
      unit.alive = false;
      this.emitDeath(unit);
      return;
    }

    if (unit.passive.wardShield) {
      unit.wardClock -= dt;
      if (unit.wardClock <= 0) {
        unit.wardClock = WARD_INTERVAL;
        unit.addShield(unit.maxHp * unit.passive.wardShield, WARD_INTERVAL);
      }
    }

    unit.effectClock += dt;
    if (unit.effectClock < EFFECT_PULSE) return;
    unit.effectClock -= EFFECT_PULSE;
    if (unit.passive.regenPerSecond) {
      unit.heal(unit.maxHp * unit.passive.regenPerSecond * EFFECT_PULSE * this.healFatigue());
    }
    for (const s of [...unit.statuses]) {
      if ((s.kind === 'burn' || s.kind === 'poison') && s.source) {
        this.applyDirectDamage(s.source, unit, Math.max(1, s.value * EFFECT_PULSE), false, callbacks, true);
      }
    }
  }

  private applyRider(source: CombatUnit, target: CombatUnit, rider: StatusRider | undefined): void {
    if (!rider || !target.alive) return;
    // Chefes não podem ser imobilizados, apenas ficam lentos
    if (rider.kind === 'freeze' && target.isBoss) {
      target.addStatus({ kind: 'slow', value: 0.3, remaining: rider.duration });
      return;
    }
    target.addStatus({ kind: rider.kind, value: rider.value, remaining: rider.duration, source });
  }

  private summon(owner: CombatUnit, ab: SpecialAbilityDef, count: number): boolean {
    const def = SUMMONS[ab.summonId ?? ''];
    if (!def) return false;
    const active = this.summons.filter((u) => u.alive && u.owner === owner).length;
    const n = Math.min(count, MAX_SUMMONS_PER_OWNER - active);
    if (n <= 0) return false;
    const power = ab.empowered ? 1.4 : 1;
    // À frente do invocador: norte no campo, na direção do inimigo na Arena
    const forward = this.mode === 'pvp' ? { x: owner.team === 'player' ? 46 : -46, y: 0 } : { x: 0, y: -46 };
    for (let i = 0; i < n; i++) {
      const side = (i - (n - 1) / 2) * 44;
      const x = owner.x + forward.x + (forward.x ? 0 : side);
      const y = owner.y + forward.y + (forward.x ? side : 0);
      const { canvasWidth: w, canvasHeight: h } = BALANCE_CONFIG.grid;
      this.summons.push(
        CombatUnit.fromSummon(def, owner, Math.max(24, Math.min(w - 24, x)), Math.max(40, Math.min(h - 24, y)), power)
      );
    }
    return true;
  }

  /** Inimigo com mais vizinhos dentro do raio: o melhor ponto para uma magia em área. */
  private findCluster(caster: CombatUnit, enemies: CombatUnit[], radius: number): CombatUnit | null {
    let best: CombatUnit | null = null;
    let bestCount = 0;
    for (const e of enemies) {
      if (this.dist(caster, e) > caster.attackRange + 40) continue;
      const count = enemies.filter((o) => this.dist(e, o) <= radius).length;
      if (count > bestCount) {
        best = e;
        bestCount = count;
      }
    }
    return best;
  }

  private castFx(caster: CombatUnit, ab: SpecialAbilityDef, x: number, y: number, radius: number): void {
    this.events.emit('abilityFx', {
      x,
      y,
      targetX: caster.x,
      targetY: caster.y,
      radius,
      color: ab.color,
      race: caster.race,
      empowered: ab.empowered,
      vfx: ab.vfx,
      effectType: ab.effectType,
      label: ab.name,
    });
    this.events.emit('floatingFeedback', { x: caster.x, y: caster.y - 34, text: ab.name, kind: 'ability' });
  }

  private updateWaveEnemy(
    dt: number,
    enemy: CombatUnit,
    allAlive: CombatUnit[],
    callbacks: SimulatorCallbacks
  ): void {
    if (enemy.flying) {
      this.updateFlyer(dt, enemy, callbacks);
      return;
    }

    const defenders = allAlive.filter((u) => u.alive && u.team === 'player' && !u.hasStatus('stealth'));
    const fellowEnemies = allAlive.filter((u) => u.team === 'enemy');

    // Habilidade especial de inimigos especiais / Boss
    if (enemy.ability && enemy.abilityCooldown <= 0) {
      const triggered = this.tryCastAbility(enemy, fellowEnemies, defenders, callbacks);
      if (triggered) {
        enemy.abilityCooldown =
          enemy.ability.cooldown * (enemy.enraged ? enemy.phase2!.cooldownMultiplier : 1);
        return;
      }
    }

    // Inimigos curandeiros (ex: Necromante) curam outros aliados feridos enquanto continuam marchando
    if (enemy.unitClass === 'healer' && enemy.attackCooldown <= 0) {
      const otherAllies = fellowEnemies.filter((a) => a.id !== enemy.id);
      const wounded = this.findLowestHpRatioAlly(enemy, otherAllies, enemy.attackRange);
      if (wounded && wounded.getHpRatio() < 0.85) {
        this.performHealAction(enemy, wounded);
        enemy.attackCooldown = 1 / enemy.getEffectiveAttackSpeed();
      }
    }

    // Inimigos à distância / mágicos (ex: Bruxo Sombrio) disparam nos defensores ao alcance
    // sem interromper indefinidamente o avanço (a menos que sejam provocados por um Tank).
    const tauntId = enemy.getTauntTargetId();
    let target: CombatUnit | null = null;
    let hasRangedTarget = false;

    if (tauntId) {
      const taunter = defenders.find((d) => d.id === tauntId);
      if (taunter && this.dist(enemy, taunter) <= Math.max(enemy.attackRange + 90, 150)) {
        target = taunter;
      }
    }

    if (!target && enemy.attackType !== 'melee') {
      let closestDist = Infinity;
      let rangedTarget: CombatUnit | null = null;
      for (const d of defenders) {
        const dist = this.dist(enemy, d);
        if (dist <= enemy.attackRange && dist < closestDist) {
          closestDist = dist;
          rangedTarget = d;
        }
      }
      hasRangedTarget = rangedTarget !== null;
      if (rangedTarget && enemy.attackCooldown <= 0) {
        enemy.facing = rangedTarget.x >= enemy.x ? 1 : -1;
        this.performAttack(enemy, rangedTarget, callbacks);
        enemy.attackCooldown = 1 / enemy.getEffectiveAttackSpeed();
      }
      // Só para de andar se estiver fisicamente bloqueado por um defensor melee próximo
      const blocker = defenders.find(
        (d) => d.attackType === 'melee' && this.dist(enemy, d) <= BALANCE_CONFIG.combat.tdMeleeBlockRadius
      );
      if (blocker) {
        target = blocker;
      }
    } else if (!target) {
      const engageDist = Math.max(enemy.attackRange + 22, BALANCE_CONFIG.combat.tdEnemyAggroRadius);
      let closestDist = Infinity;
      for (const d of defenders) {
        const dist = this.dist(enemy, d);
        if (dist <= engageDist && dist < closestDist) {
          closestDist = dist;
          target = d;
        }
      }
    }

    if (target) {
      const d = this.dist(enemy, target);
      enemy.facing = target.x >= enemy.x ? 1 : -1;
      if (d <= enemy.attackRange) {
        if (enemy.attackCooldown <= 0) {
          this.performAttack(enemy, target, callbacks);
          enemy.attackCooldown = 1 / enemy.getEffectiveAttackSpeed();
        }
      } else {
        this.moveTowards(enemy, target.x, target.y, dt);
      }
      return;
    }

    // Ao alcançar a Cidadela, para e ataca
    const basePos = this.map.getBaseWorldPos();
    const distToBase = Math.hypot(basePos.x - enemy.x, basePos.y - enemy.y);
    if (distToBase <= BALANCE_CONFIG.combat.baseAttackRange) {
      enemy.facing = basePos.x >= enemy.x ? 1 : -1;
      if (enemy.attackCooldown <= 0) {
        enemy.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
        callbacks.onBaseHit(enemy.baseDamage);
        enemy.attackCooldown = 1 / enemy.getEffectiveAttackSpeed();
      }
      return;
    }

    // Caminho livre: marcha para o sul em direção à Cidadela
    const march = this.map.getMarchTarget(enemy.laneX, enemy.y);
    const pace = hasRangedTarget ? BALANCE_CONFIG.combat.tdRangedMarchFactor : 1;
    this.moveTowards(enemy, march.x, march.y, dt * pace);
  }

  /** Voadores ignoram as tropas e mergulham na cidadela, sumindo no impacto. */
  private updateFlyer(dt: number, enemy: CombatUnit, callbacks: SimulatorCallbacks): void {
    const base = this.map.getBaseWorldPos();
    if (Math.hypot(base.x - enemy.x, base.y - enemy.y) > 40) {
      const march = this.map.getMarchTarget(enemy.laneX, enemy.y);
      this.moveTowards(enemy, march.x, march.y, dt);
      return;
    }
    enemy.alive = false;
    callbacks.onBaseHit(enemy.baseDamage);
    this.emitDeath(enemy);
  }

  private canReach(attacker: CombatUnit, target: CombatUnit): boolean {
    return !target.flying || attacker.attackType !== 'melee' || attacker.unitClass === 'assassin';
  }

  private emitDeath(unit: CombatUnit): void {
    this.events.emit('unitDied', {
      unitId: unit.id,
      x: unit.x,
      y: unit.y,
      color: unit.primaryColor,
      isBoss: unit.isBoss,
    });
  }

  private updateAutoUnit(
    dt: number,
    unit: CombatUnit,
    allAlive: CombatUnit[],
    callbacks: SimulatorCallbacks
  ): void {
    const allies = allAlive.filter((u) => u.team === unit.team);
    const enemies = allAlive.filter((u) => u.alive && u.team !== unit.team && !u.hasStatus('stealth') && this.canReach(unit, u));

    if (enemies.length === 0) {
      if (this.mode === 'td') {
        this.returnToAnchor(unit, dt);
      }
      return;
    }

    // Tenta usar habilidade especial quando pronta
    if (unit.ability && unit.abilityCooldown <= 0) {
      const killsBefore = unit.kills;
      const cast = this.tryCastAbility(unit, allies, enemies, callbacks);
      if (cast) {
        const refunded =
          unit.ability.empowered && unit.ability.effectType === 'shadow_strike' && unit.kills > killsBefore;
        unit.abilityCooldown =
          unit.ability.cooldown * (refunded ? BALANCE_CONFIG.upgrade.ability.strikeRefund : 1);
        return;
      }
    }

    // Comportamento específico de Healer: prioriza aliado com menor % de HP
    // (se só restarem healers, eles lutam em vez de se curar indefinidamente)
    if (unit.unitClass === 'healer' && allies.some((a) => a.unitClass !== 'healer')) {
      const wounded = this.findLowestHpRatioAlly(unit, allies, unit.attackRange + (this.mode === 'pvp' ? 140 : 60));
      if (wounded && wounded.getHpRatio() < 0.96) {
        const dist = this.dist(unit, wounded);
        unit.facing = wounded.x >= unit.x ? 1 : -1;
        if (dist <= unit.attackRange) {
          if (unit.attackCooldown <= 0) {
            this.performHealAction(unit, wounded);
            unit.attackCooldown = 1 / unit.getEffectiveAttackSpeed();
          }
        } else if (this.mode === 'pvp' || this.distToAnchor(unit) < 95) {
          this.moveTowards(unit, wounded.x, wounded.y, dt);
        }
        return;
      }
    }

    // Seleção de alvo baseada na classe
    const ownTarget = this.selectTargetForClass(unit, enemies);
    const target = ownTarget ?? this.findAssistTarget(unit, allies, enemies);
    if (!target) {
      if (this.mode === 'td') {
        this.returnToAnchor(unit, dt);
      }
      return;
    }

    const d = this.dist(unit, target);
    unit.facing = target.x >= unit.x ? 1 : -1;

    if (d <= unit.attackRange) {
      if (unit.attackCooldown <= 0) {
        this.performAttack(unit, target, callbacks);
        unit.attackCooldown = 1 / unit.getEffectiveAttackSpeed();
      }
      return;
    }

    // Movimentação: no PvP move livremente pela arena; no TD respeita raio de engajamento da posição âncora
    if (this.mode === 'pvp' || !ownTarget) {
      this.moveTowards(unit, target.x, target.y, dt);
    } else {
      const maxLeash =
        unit.unitClass === 'tank' || unit.unitClass === 'dps' || unit.unitClass === 'assassin'
          ? unit.attackRange + BALANCE_CONFIG.combat.tdEngagementRadiusBonus
          : unit.attackRange + 28;

      const targetDistFromAnchor = Math.hypot(target.x - unit.anchorX, target.y - unit.anchorY);
      if (targetDistFromAnchor <= maxLeash) {
        this.moveTowards(unit, target.x, target.y, dt);
      } else {
        this.returnToAnchor(unit, dt);
      }
    }
  }

  private selectTargetForClass(unit: CombatUnit, enemies: CombatUnit[]): CombatUnit | null {
    // Respeita provocação (taunt) se ativa
    const tauntId = unit.getTauntTargetId();
    if (tauntId) {
      const taunter = enemies.find((e) => e.id === tauntId);
      if (taunter) return taunter;
    }

    // No modo TD, filtra inimigos dentro da área de atuação da unidade
    const candidates =
      this.mode === 'td'
        ? enemies.filter((e) => {
            if (this.isHiddenInMist(unit, e)) return false;
            const leash =
              unit.unitClass === 'ranged' || unit.unitClass === 'healer' || unit.unitClass === 'support'
                ? unit.attackRange + 32
                : unit.attackRange + BALANCE_CONFIG.combat.tdEngagementRadiusBonus + 20;
            return Math.hypot(e.x - unit.anchorX, e.y - unit.anchorY) <= leash;
          })
        : enemies;

    if (candidates.length === 0) return null;

    switch (unit.unitClass) {
      case 'assassin': {
        // Prioriza inimigos de suporte/healer/ranged ou com menor HP
        return candidates.reduce((best, cur) => {
          const score = (e: CombatUnit) => {
            const priorityClass =
              e.unitClass === 'healer'
                ? -450
                : e.unitClass === 'support'
                  ? -360
                  : e.unitClass === 'ranged'
                    ? -260
                    : 0;
            return priorityClass + e.hp * 0.65 + this.dist(unit, e) * 0.45;
          };
          return score(cur) < score(best) ? cur : best;
        });
      }

      case 'tank': {
        // Prioriza inimigos mais próximos da linha de frente / mais avançados rumo à base no TD
        return candidates.reduce((best, cur) => {
          if (this.mode === 'td') {
            const progressCur = cur.y - this.dist(unit, cur);
            const progressBest = best.y - this.dist(unit, best);
            return progressCur > progressBest ? cur : best;
          }
          return this.dist(unit, cur) < this.dist(unit, best) ? cur : best;
        });
      }

      case 'ranged': {
        // Ataca à distância: no TD prioriza o inimigo mais próximo da cidadela; no PvP mais próximo
        return candidates.reduce((best, cur) => {
          if (this.mode === 'td') {
            if (cur.isBoss && !best.isBoss) return cur;
            return cur.y > best.y ? cur : best;
          }
          return this.dist(unit, cur) < this.dist(unit, best) ? cur : best;
        });
      }

      case 'dps':
      case 'support':
      case 'healer':
      default: {
        // Foca inimigos mais próximos
        return candidates.reduce((best, cur) =>
          this.dist(unit, cur) < this.dist(unit, best) ? cur : best
        );
      }
    }
  }

  private tryCastAbility(
    caster: CombatUnit,
    allies: CombatUnit[],
    enemies: CombatUnit[],
    callbacks: SimulatorCallbacks
  ): boolean {
    const ab = caster.ability;
    if (!ab) return false;
    const extra = BALANCE_CONFIG.upgrade.ability;

    switch (ab.effectType) {
      case 'shield_taunt': {
        const radius = ab.radius ?? 130;
        const nearbyEnemies = enemies.filter((e) => this.dist(caster, e) <= radius);
        if (nearbyEnemies.length === 0 && caster.getHpRatio() > 0.85) return false;

        const shieldAdded = caster.addShield(ab.power, ab.duration ?? 3.5);
        for (const e of nearbyEnemies) {
          e.addStatus({
            kind: 'taunt',
            value: 1,
            remaining: ab.duration ?? 3.5,
            sourceId: caster.id,
          });
          this.applyRider(caster, e, ab.rider);
        }
        this.events.emit('abilityFx', {
          x: caster.x,
          y: caster.y,
          radius,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
          vfx: ab.vfx,
          effectType: ab.effectType,
          label: ab.name,
        });
        this.events.emit('floatingFeedback', {
          x: caster.x,
          y: caster.y - 26,
          text: `+${shieldAdded} Escudo`,
          kind: 'shield',
        });
        if (ab.empowered) {
          const blast = Math.round(caster.getEffectiveDamage() * extra.tauntBlast);
          for (const e of nearbyEnemies) this.applyDirectDamage(caster, e, blast, false, callbacks);
        }
        return true;
      }

      case 'heavy_cleave':
      case 'boss_slam': {
        const radius = ab.radius ?? 90;
        const hits = enemies.filter((e) => this.dist(caster, e) <= radius);
        if (hits.length === 0) return false;

        caster.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
        this.events.emit('abilityFx', {
          x: caster.x,
          y: caster.y,
          radius,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
          vfx: ab.vfx,
          effectType: ab.effectType,
          label: ab.name,
        });
        this.events.emit('floatingFeedback', {
          x: caster.x,
          y: caster.y - 34,
          text: ab.name,
          kind: 'ability',
        });

        for (const target of hits) {
          const dmg = Math.round(caster.getEffectiveDamage() * ab.power);
          this.applyDirectDamage(caster, target, dmg, false, callbacks);
          this.applyRider(caster, target, ab.rider);
          if (ab.empowered) {
            target.addStatus({ kind: 'slow', value: extra.cleaveSlow, remaining: extra.cleaveSlowDuration });
          }
        }
        return true;
      }

      case 'aoe_heal': {
        const wounded = this.findLowestHpRatioAlly(caster, allies, caster.attackRange + 50);
        if (!wounded || wounded.getHpRatio() > 0.88) return false;

        const radius = ab.radius ?? 120;
        const targets = allies.filter((a) => this.dist(wounded, a) <= radius);
        const healAmt = Math.round(ab.power * caster.healPowerMultiplier * this.healFatigue());

        this.events.emit('abilityFx', {
          x: wounded.x,
          y: wounded.y,
          radius,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
          vfx: ab.vfx,
          effectType: ab.effectType,
          label: ab.name,
        });

        for (const ally of targets) {
          if (ab.empowered) ally.addShield(extra.healShield, 4);
          const healed = ally.heal(healAmt);
          if (healed > 0) {
            caster.healingDone += healed;
            this.events.emit('floatingFeedback', {
              x: ally.x,
              y: ally.y - 22,
              text: `+${healed}`,
              kind: 'heal',
            });
          }
        }
        return true;
      }

      case 'single_mega_heal': {
        const wounded = this.findLowestHpRatioAlly(caster, allies, caster.attackRange + 70);
        if (!wounded || wounded.getHpRatio() > 0.82) return false;

        const healAmt = Math.round(ab.power * caster.healPowerMultiplier * this.healFatigue());
        const targets = [wounded];
        if (ab.empowered) {
          const second = this.findLowestHpRatioAlly(
            caster,
            allies.filter((a) => a.id !== wounded.id),
            caster.attackRange + 70
          );
          if (second && second.getHpRatio() < 1) targets.push(second);
        }

        for (const ally of targets) {
          const healed = ally.heal(healAmt);
          caster.healingDone += healed;
          this.events.emit('abilityFx', {
            x: ally.x,
            y: ally.y,
            targetX: caster.x,
            targetY: caster.y,
            radius: 48,
            color: ab.color,
            race: caster.race,
            empowered: ab.empowered,
            vfx: ab.vfx,
            effectType: ab.effectType,
            label: ab.name,
          });
          this.events.emit('floatingFeedback', {
            x: ally.x,
            y: ally.y - 26,
            text: `+${healed} HP`,
            kind: 'heal',
          });
        }
        return true;
      }

      case 'piercing_volley': {
        const inRange = enemies
          .filter((e) => this.dist(caster, e) <= caster.attackRange + 35)
          .sort((a, b) => this.dist(caster, a) - this.dist(caster, b))
          .slice(0, ab.empowered ? extra.volleyTargets : 3);
        if (inRange.length === 0) return false;

        caster.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
        this.events.emit('floatingFeedback', {
          x: caster.x,
          y: caster.y - 30,
          text: ab.name,
          kind: 'ability',
        });

        this.events.emit('abilityFx', {
          x: caster.x,
          y: caster.y,
          radius: 40,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
          vfx: ab.vfx,
          effectType: ab.effectType,
          label: ab.name,
        });

        for (const target of inRange) {
          const dmg = Math.round(caster.getEffectiveDamage() * ab.power);
          this.spawnProjectile(caster, target, dmg, false, ab.color, true, ab.rider);
        }
        return true;
      }

      case 'buff_aura': {
        const radius = ab.radius ?? 165;
        const nearbyAllies = allies.filter((a) => this.dist(caster, a) <= radius);
        if (nearbyAllies.length === 0) return false;

        // Só buffa se houver inimigos engajáveis no mapa
        if (enemies.length === 0) return false;

        const duration = ab.duration ?? 4.5;
        for (const ally of nearbyAllies) {
          ally.addStatus({ kind: 'damage_buff', value: ab.power, remaining: duration });
          ally.addStatus({ kind: 'speed_buff', value: ab.power, remaining: duration });
          if (caster.race === 'paladins' || caster.race === 'celestials') {
            ally.addShield(55, duration);
          }
          if (ab.empowered) {
            const healed = ally.heal(extra.auraHeal * this.healFatigue());
            caster.healingDone += healed;
          }
        }

        this.events.emit('abilityFx', {
          x: caster.x,
          y: caster.y,
          radius,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
          vfx: ab.vfx,
          effectType: ab.effectType,
          label: ab.name,
        });
        this.events.emit('floatingFeedback', {
          x: caster.x,
          y: caster.y - 28,
          text: ab.name,
          kind: 'ability',
        });
        return true;
      }

      case 'debuff_hex': {
        const primary = enemies
          .filter((e) => this.dist(caster, e) <= caster.attackRange + 30)
          .sort((a, b) => this.dist(caster, a) - this.dist(caster, b))[0];
        if (!primary) return false;

        const radius = ab.radius ?? 135;
        const duration = ab.duration ?? 4.5;
        const affected = enemies.filter((e) => this.dist(primary, e) <= radius);

        for (const e of affected) {
          e.addStatus({ kind: 'slow', value: 0.35, remaining: duration });
          e.addStatus({ kind: 'vulnerable', value: ab.power, remaining: duration });
          this.applyRider(caster, e, ab.rider);
          if (ab.empowered) {
            const dmg = Math.round(caster.getEffectiveDamage() * extra.hexDamage);
            this.applyDirectDamage(caster, e, dmg, false, callbacks);
          }
        }

        this.events.emit('abilityFx', {
          x: primary.x,
          y: primary.y,
          radius,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
          vfx: ab.vfx,
          effectType: ab.effectType,
          label: ab.name,
        });
        this.events.emit('floatingFeedback', {
          x: primary.x,
          y: primary.y - 26,
          text: 'Amaldiçoado!',
          kind: 'debuff',
        });
        return true;
      }

      case 'shadow_strike': {
        const target = this.selectTargetForClass(caster, enemies);
        if (!target) return false;
        const maxJump = this.mode === 'pvp' ? 320 : 210;
        if (this.dist(caster, target) > maxJump) return false;

        const fromX = caster.x;
        const fromY = caster.y;
        const offsetX = target.x > caster.x ? -28 : 28;
        caster.x = Math.max(24, Math.min(BALANCE_CONFIG.grid.canvasWidth - 24, target.x + offsetX));
        caster.y = target.y;
        caster.facing = target.x >= caster.x ? 1 : -1;
        caster.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;

        const isCrit = this.rng() < Math.min(0.85, caster.critChance + 0.25);
        const dmg = Math.round(
          caster.getEffectiveDamage() * ab.power * (isCrit ? caster.critMultiplier : 1)
        );

        this.events.emit('abilityFx', {
          x: target.x,
          y: target.y,
          targetX: fromX,
          targetY: fromY,
          radius: 44,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
          vfx: ab.vfx,
          effectType: ab.effectType,
          label: ab.name,
        });

        this.applyDirectDamage(caster, target, dmg, isCrit, callbacks);
        this.applyRider(caster, target, ab.rider);
        if (ab.stealth) caster.addStatus({ kind: 'stealth', value: 1, remaining: ab.stealth });
        return true;
      }

      case 'nova': {
        const radius = ab.radius ?? 95;
        const center = this.findCluster(caster, enemies, radius);
        if (!center) return false;
        const { x, y } = center;
        caster.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
        caster.facing = x >= caster.x ? 1 : -1;
        this.castFx(caster, ab, x, y, radius);
        const dmg = Math.round(caster.getEffectiveDamage() * ab.power);
        for (const e of enemies.filter((o) => Math.hypot(o.x - x, o.y - y) <= radius)) {
          this.applyDirectDamage(caster, e, dmg, false, callbacks);
          this.applyRider(caster, e, ab.rider);
          if (ab.empowered) {
            e.addStatus({ kind: 'slow', value: extra.cleaveSlow, remaining: extra.cleaveSlowDuration });
          }
        }
        return true;
      }

      case 'summon': {
        // Guarda a invocação até haver com quem lutar
        const near = enemies.some((e) => this.dist(caster, e) <= caster.attackRange + 170);
        if (!near || !this.summon(caster, ab, ab.summonCount ?? 1)) return false;
        caster.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
        this.castFx(caster, ab, caster.x, caster.y, ab.radius ?? 60);
        return true;
      }

      case 'raise_dead': {
        const fallen = this.roster
          .filter((u) => !u.alive && u.team === caster.team && !u.isWaveEnemy && !u.isGuardian)
          .sort((a, b) => b.cost - a.cost)[0];
        if (fallen) {
          fallen.alive = true;
          fallen.hp = Math.round(fallen.maxHp * ab.power);
          fallen.statuses = [];
          fallen.attackCooldown = 0.6;
          this.castFx(caster, ab, fallen.x, fallen.y, ab.radius ?? 90);
          if (ab.empowered) this.summon(caster, ab, 1);
          return true;
        }
        const near = enemies.some((e) => this.dist(caster, e) <= caster.attackRange + 170);
        if (!near || !this.summon(caster, ab, ab.summonCount ?? 1)) return false;
        this.castFx(caster, ab, caster.x, caster.y, 60);
        return true;
      }

      case 'blood_sacrifice': {
        const radius = ab.radius ?? 90;
        const hits = enemies.filter((e) => this.dist(caster, e) <= radius);
        if (hits.length === 0) return false;
        caster.hp = Math.max(1, Math.round(caster.hp - caster.maxHp * SACRIFICE_RATIO));
        caster.addStatus({ kind: 'damage_buff', value: SACRIFICE_BUFF, remaining: ab.duration ?? 4 });
        caster.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
        this.castFx(caster, ab, caster.x, caster.y, radius);
        const dmg = Math.round(caster.getEffectiveDamage() * ab.power);
        for (const e of hits) {
          this.applyDirectDamage(caster, e, dmg, false, callbacks);
          if (ab.empowered) {
            e.addStatus({ kind: 'slow', value: extra.cleaveSlow, remaining: extra.cleaveSlowDuration });
          }
        }
        return true;
      }

      default:
        return false;
    }
  }

  private performAttack(
    attacker: CombatUnit,
    target: CombatUnit,
    callbacks: SimulatorCallbacks
  ): void {
    attacker.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
    this.events.emit('unitAttacked', { attackerId: attacker.id, targetId: target.id });

    const isCrit = this.rng() < attacker.critChance;
    const rawDamage = Math.round(
      attacker.getEffectiveDamage() * (isCrit ? attacker.critMultiplier : 1)
    );

    if (attacker.attackType === 'ranged' || attacker.attackType === 'magic') {
      this.spawnProjectile(attacker, target, rawDamage, isCrit, attacker.accentColor);
    } else if (target.hovers && attacker.attackType === 'melee' && this.rng() < HOVER_DODGE) {
      this.events.emit('floatingFeedback', { x: target.x, y: target.y - 34, text: 'Errou', kind: 'damage' });
    } else {
      this.applyDirectDamage(attacker, target, rawDamage, isCrit, callbacks);
    }
  }

  private performHealAction(healer: CombatUnit, ally: CombatUnit): void {
    healer.attackAnimTimer = BALANCE_CONFIG.combat.attackAnimDuration;
    const scale = healer.isWaveEnemy ? 1.35 : 2.4;
    const healValue = Math.round(
      healer.getEffectiveDamage() * scale * healer.healPowerMultiplier * this.healFatigue()
    );

    this.projectiles.push({
      id: `proj_${projectileSeq++}`,
      attacker: healer,
      target: ally,
      x: healer.x,
      y: healer.y - 8,
      speed: BALANCE_CONFIG.combat.projectileSpeed * 0.9,
      damage: 0,
      isCrit: false,
      color: 0x4ade80,
      kind: 'heal',
      empowered: false,
      isHeal: true,
      healAmount: healValue,
    });
  }

  private spawnProjectile(
    attacker: CombatUnit,
    target: CombatUnit,
    damage: number,
    isCrit: boolean,
    color: number,
    empowered = false,
    rider?: StatusRider
  ): void {
    const kind: ProjectileSnapshot['kind'] =
      attacker.weaponTag === 'cannon' || attacker.isStructure
        ? 'bomb'
        : attacker.weaponTag === 'axe'
        ? 'axe'
        : attacker.attackType === 'magic'
          ? 'magic'
          : 'arrow';

    this.projectiles.push({
      id: `proj_${projectileSeq++}`,
      attacker,
      target,
      x: attacker.x,
      y: attacker.y - 6,
      speed: BALANCE_CONFIG.combat.projectileSpeed,
      damage,
      isCrit,
      color,
      kind,
      empowered,
      rider,
    });
  }

  private updateProjectiles(dt: number, callbacks: SimulatorCallbacks): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.target.alive) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const dx = p.target.x - p.x;
      const dy = p.target.y - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;

      if (d <= step + 10) {
        this.events.emit('projectileImpact', {
          x: p.target.x,
          y: p.target.y - 8,
          color: p.color,
          kind: p.kind,
          empowered: p.empowered,
        });
        if (p.isHeal && p.healAmount) {
          const healed = p.target.heal(p.healAmount);
          if (healed > 0) {
            p.attacker.healingDone += healed;
            this.events.emit('floatingFeedback', {
              x: p.target.x,
              y: p.target.y - 20,
              text: `+${healed}`,
              kind: 'heal',
            });
          }
        } else {
          this.applyDirectDamage(p.attacker, p.target, p.damage, p.isCrit, callbacks);
          this.applyRider(p.attacker, p.target, p.rider);
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      }
    }
  }

  private applyDirectDamage(
    attacker: CombatUnit,
    target: CombatUnit,
    rawDamage: number,
    isCrit: boolean,
    callbacks: SimulatorCallbacks,
    /** dano contínuo, explosões e reações: não ativam roubo de vida nem passivas de acerto */
    secondary = false
  ): void {
    if (!target.alive) return;
    if (!secondary && attacker.passive.isolatedDamage && this.isIsolated(target)) {
      rawDamage *= 1 + attacker.passive.isolatedDamage;
    }
    const { actualDamage, absorbedByShield, killed, revived } = target.takeDamage(rawDamage);
    const credited = attacker.owner ?? attacker;
    const totalInflicted = actualDamage + absorbedByShield;
    credited.damageDealt += totalInflicted;
    if (revived) {
      this.events.emit('abilityFx', {
        x: target.x,
        y: target.y,
        radius: 54,
        color: 0x5eead4,
        race: target.race,
        vfx: 'souls',
        effectType: 'raise_dead',
        label: 'Sem Descanso',
      });
      this.events.emit('floatingFeedback', { x: target.x, y: target.y - 40, text: 'Voltou!', kind: 'heal' });
    }
    if (!secondary && target.alive) this.applyOnHitPassives(attacker, target, totalInflicted, callbacks);

    if (actualDamage > 0) {
      this.events.emit('floatingFeedback', {
        x: target.x + (this.rng() * 14 - 7),
        y: target.y - 20,
        text: isCrit ? `${actualDamage}!` : `${actualDamage}`,
        kind: isCrit ? 'crit' : 'damage',
      });
    } else if (absorbedByShield > 0) {
      this.events.emit('floatingFeedback', {
        x: target.x,
        y: target.y - 20,
        text: `(${absorbedByShield})`,
        kind: 'shield',
      });
    }

    // Roubo de vida (ex: Vampiros)
    if (!secondary && attacker.alive && attacker.lifesteal > 0 && actualDamage > 0) {
      const drained = Math.max(1, Math.round(actualDamage * attacker.lifesteal * this.healFatigue()));
      const healed = attacker.heal(drained);
      if (healed > 0) {
        attacker.healingDone += healed;
        this.events.emit('floatingFeedback', {
          x: attacker.x,
          y: attacker.y - 22,
          text: `+${healed}`,
          kind: 'lifesteal',
        });
      }
    }

    if (!target.alive && killed) {
      credited.kills += 1;
      this.emitDeath(target);
      if (!target.owner) {
        for (const u of this.field) if (u.alive && u.team === target.team) u.deathStacks += 1;
      }
      if (target.isWaveEnemy) {
        callbacks.onEnemyKilled(target);
      }
      if (target.deathBlast) this.explode(target, target.deathBlast, callbacks);
    } else if (target.alive && target.phase2 && !target.enraged && target.getHpRatio() <= target.phase2.hpRatio) {
      this.enterSecondPhase(target, target.phase2, callbacks);
    }
  }

  private isIsolated(target: CombatUnit): boolean {
    return !this.field.some(
      (u) => u.alive && u !== target && u.team === target.team && this.dist(u, target) <= ISOLATION_RADIUS
    );
  }

  /** Queimadura dos Draconianos e reações dos Elementais. */
  private applyOnHitPassives(
    attacker: CombatUnit,
    target: CombatUnit,
    dealt: number,
    callbacks: SimulatorCallbacks
  ): void {
    const { burnOnHit, elementalCombo } = attacker.passive;
    if (burnOnHit) {
      target.addStatus({ kind: 'burn', value: (dealt * burnOnHit) / 3, remaining: 3, source: attacker });
    }
    if (!elementalCombo || !attacker.element) return;

    const mark = target.elementMark;
    if (!mark || mark.element === attacker.element || target.reactionCooldown > 0) {
      target.elementMark = { element: attacker.element, remaining: 4 };
      return;
    }
    target.elementMark = null;
    target.reactionCooldown = 1.5;
    this.events.emit('abilityFx', {
      x: target.x,
      y: target.y,
      radius: 70,
      color: attacker.accentColor,
      race: attacker.race,
      effectType: 'nova',
      label: 'Reação',
    });
    this.events.emit('floatingFeedback', { x: target.x, y: target.y - 38, text: 'Reação!', kind: 'debuff' });
    for (const u of this.field) {
      if (!u.alive || u.team !== target.team || this.dist(u, target) > 70) continue;
      u.addStatus({ kind: 'slow', value: 0.3, remaining: 2 });
      this.applyDirectDamage(attacker, u, dealt * elementalCombo, false, callbacks, true);
    }
  }

  private explode(
    source: CombatUnit,
    blast: { radius: number; damage: number },
    callbacks: SimulatorCallbacks
  ): void {
    this.events.emit('abilityFx', {
      x: source.x,
      y: source.y,
      radius: blast.radius,
      color: source.accentColor,
      effectType: 'boss_slam',
      label: 'Explosão',
    });
    for (const u of this.field) {
      if (u.alive && u.team !== source.team && this.dist(source, u) <= blast.radius) {
        this.applyDirectDamage(source, u, blast.damage, false, callbacks, true);
      }
    }
  }

  private enterSecondPhase(boss: CombatUnit, phase: BossPhaseDef, callbacks: SimulatorCallbacks): void {
    boss.enraged = true;
    callbacks.onBossPhase?.(phase.text);
    boss.abilityCooldown = Math.min(boss.abilityCooldown, 1);
    boss.statuses = boss.statuses.filter((s) => s.kind !== 'slow' && s.kind !== 'taunt');
    this.events.emit('bossPhase', { x: boss.x, y: boss.y, color: boss.accentColor });
    this.events.emit('floatingFeedback', { x: boss.x, y: boss.y - 60, text: 'FÚRIA!', kind: 'crit' });
    for (let i = 0; i < phase.summonCount; i++) {
      const side = (i - (phase.summonCount - 1) / 2) * 62;
      const x = Math.max(40, Math.min(BALANCE_CONFIG.grid.canvasWidth - 40, boss.x + side));
      callbacks.onSummon(phase.summonId, x, Math.max(40, boss.y - 46));
    }
  }

  /**
   * No TD, a cura perde força em waves muito longas (1 -> 0), garantindo que
   * um duelo entre tanks e curandeiros sempre termine.
   */
  private healFatigue(): number {
    if (this.mode !== 'td') return 1;
    const { tdHealFatigueStart: start, tdHealFatigueEnd: end } = BALANCE_CONFIG.combat;
    return Math.max(0, Math.min(1, (end - this.elapsed) / (end - start)));
  }

  /** Evita que tropas melee corram até a borda norte; quem está posicionado ao lado luta normalmente. */
  private isHiddenInMist(unit: CombatUnit, enemy: CombatUnit): boolean {
    if (unit.attackType !== 'melee') return false;
    const line = enemy.isBoss
      ? BALANCE_CONFIG.combat.tdBossMistLineY
      : BALANCE_CONFIG.combat.tdMistLineY;
    if (enemy.y >= line) return false;
    return Math.hypot(enemy.x - unit.anchorX, enemy.y - unit.anchorY) > unit.attackRange + 60;
  }

  /** Tropa melee ociosa reforça o aliado mais próximo que esteja em combate. */
  private findAssistTarget(
    unit: CombatUnit,
    allies: CombatUnit[],
    enemies: CombatUnit[]
  ): CombatUnit | null {
    if (this.mode !== 'td' || unit.attackType !== 'melee') return null;
    let best: CombatUnit | null = null;
    let bestDist: number = BALANCE_CONFIG.combat.tdAssistRadius;
    for (const e of enemies) {
      const d = Math.hypot(e.x - unit.anchorX, e.y - unit.anchorY);
      if (d >= bestDist || this.isHiddenInMist(unit, e)) continue;
      if (allies.some((a) => a.id !== unit.id && this.dist(a, e) <= 80)) {
        best = e;
        bestDist = d;
      }
    }
    return best;
  }

  private findLowestHpRatioAlly(
    healer: CombatUnit,
    allies: CombatUnit[],
    maxDist: number
  ): CombatUnit | null {
    let best: CombatUnit | null = null;
    let bestRatio = 1.01;
    for (const a of allies) {
      if (!a.alive) continue;
      if (this.dist(healer, a) > maxDist) continue;
      const ratio = a.getHpRatio();
      if (ratio < bestRatio) {
        bestRatio = ratio;
        best = a;
      }
    }
    return best;
  }

  private moveTowards(unit: CombatUnit, tx: number, ty: number, dt: number): void {
    if (unit.isStructure) return;
    const dx = tx - unit.x;
    const dy = ty - unit.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) return;
    const step = Math.min(d, unit.getEffectiveMoveSpeed() * dt);
    unit.x += (dx / d) * step;
    unit.y += (dy / d) * step;
    unit.facing = dx >= 0 ? 1 : -1;
  }

  private returnToAnchor(unit: CombatUnit, dt: number): void {
    const d = this.distToAnchor(unit);
    if (d > 3) {
      this.moveTowards(unit, unit.anchorX, unit.anchorY, dt);
    }
  }

  private applySoftSeparation(dt: number, units: CombatUnit[]): void {
    const minDist = 28;
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < minDist) {
          const push = ((minDist - d) / minDist) * 42 * dt;
          const nx = dx / d;
          const ny = dy / d;
          if (!a.isBoss && !a.isStructure) {
            a.x -= nx * push;
            a.y -= ny * push;
          }
          if (!b.isBoss && !b.isStructure) {
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }
    }
  }

  private dist(a: CombatUnit, b: CombatUnit): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private distToAnchor(u: CombatUnit): number {
    return Math.hypot(u.anchorX - u.x, u.anchorY - u.y);
  }
}
