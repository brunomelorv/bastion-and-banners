import { BALANCE_CONFIG } from '../../data/balance';
import { BossPhaseDef } from '../../data/types';
import { CombatUnit } from './CombatUnit';
import { EventBus, ProjectileSnapshot } from './EventBus';
import { MapLayout } from './MapLayout';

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

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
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

  constructor(
    private readonly map: MapLayout,
    private readonly events: EventBus
  ) {}

  setMode(mode: 'td' | 'pvp'): void {
    this.mode = mode;
    this.projectiles = [];
  }

  /** Limpa o estado de combate no início/fim de cada wave. */
  resetRound(): void {
    this.projectiles = [];
    this.elapsed = 0;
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
    const aliveUnits = units.filter((u) => u.alive);
    this.field = aliveUnits;

    // 1. Atualiza timers de todas as unidades vivas
    for (const unit of aliveUnits) {
      unit.tickTimers(dt);
    }

    // 2. Executa comportamento de cada unidade. Na Arena a ordem é sorteada a cada
    // passo: com ordem fixa, um dos lados sempre agiria primeiro e levaria vantagem.
    const turnOrder = this.mode === 'pvp' ? shuffled(aliveUnits) : aliveUnits;
    for (const unit of turnOrder) {
      if (!unit.alive) continue;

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

    const defenders = allAlive.filter((u) => u.team === 'player');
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
    const enemies = allAlive.filter((u) => u.alive && u.team !== unit.team && this.canReach(unit, u));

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
        }
        this.events.emit('abilityFx', {
          x: caster.x,
          y: caster.y,
          radius,
          color: ab.color,
          race: caster.race,
          empowered: ab.empowered,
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
          effectType: ab.effectType,
          label: ab.name,
        });

        for (const target of inRange) {
          const dmg = Math.round(caster.getEffectiveDamage() * ab.power);
          this.spawnProjectile(caster, target, dmg, false, ab.color, true);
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
          if (caster.race === 'paladins') {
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

        const isCrit = Math.random() < Math.min(0.85, caster.critChance + 0.25);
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
          effectType: ab.effectType,
          label: ab.name,
        });

        this.applyDirectDamage(caster, target, dmg, isCrit, callbacks);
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

    const isCrit = Math.random() < attacker.critChance;
    const rawDamage = Math.round(
      attacker.getEffectiveDamage() * (isCrit ? attacker.critMultiplier : 1)
    );

    if (attacker.attackType === 'ranged' || attacker.attackType === 'magic') {
      this.spawnProjectile(attacker, target, rawDamage, isCrit, attacker.accentColor);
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
    empowered = false
  ): void {
    const kind: ProjectileSnapshot['kind'] =
      attacker.weaponTag === 'axe'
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
    callbacks: SimulatorCallbacks
  ): void {
    if (!target.alive) return;
    const { actualDamage, absorbedByShield, killed } = target.takeDamage(rawDamage);
    const totalInflicted = actualDamage + absorbedByShield;
    attacker.damageDealt += totalInflicted;

    if (actualDamage > 0) {
      this.events.emit('floatingFeedback', {
        x: target.x + (Math.random() * 14 - 7),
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
    if (attacker.alive && attacker.lifesteal > 0 && actualDamage > 0) {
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

    if (killed) {
      attacker.kills += 1;
      this.emitDeath(target);
      if (target.isWaveEnemy) {
        callbacks.onEnemyKilled(target);
      }
      if (target.deathBlast) this.explode(target, target.deathBlast, callbacks);
    } else if (target.phase2 && !target.enraged && target.getHpRatio() <= target.phase2.hpRatio) {
      this.enterSecondPhase(target, target.phase2, callbacks);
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
        this.applyDirectDamage(source, u, blast.damage, false, callbacks);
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
          if (!a.isBoss) {
            a.x -= nx * push;
            a.y -= ny * push;
          }
          if (!b.isBoss) {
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
