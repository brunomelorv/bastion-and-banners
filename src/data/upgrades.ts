import { BALANCE_CONFIG } from './balance';
import { SpecialAbilityDef, UnitDef, UnitLevel } from './types';

/** Custo em ouro para evoluir uma tropa do nível 1 para o 2. */
export function getUpgradeCost(def: UnitDef): number {
  return Math.round((def.cost * BALANCE_CONFIG.upgrade.costRatio) / 5) * 5;
}

/** Definição da tropa já com atributos e habilidade do nível informado. */
export function getLeveledDef(def: UnitDef, level: UnitLevel): UnitDef {
  if (level === 1) return def;
  const u = BALANCE_CONFIG.upgrade;
  return {
    ...def,
    name: `${def.name} II`,
    cost: def.cost + getUpgradeCost(def),
    maxHp: Math.round(def.maxHp * u.hpMultiplier),
    damage: Math.round(def.damage * u.damageMultiplier),
    attackSpeed: def.attackSpeed * u.attackSpeedMultiplier,
    moveSpeed: Math.round(def.moveSpeed * u.moveSpeedMultiplier),
    range: def.attackType === 'melee' ? def.range : Math.round(def.range * u.rangeMultiplier),
    ability: evolveAbility(def.ability),
  };
}

/** Magia de nível 2: mais forte, maior e com um efeito extra (ver `empowered` no BattleSimulator). */
function evolveAbility(ab: SpecialAbilityDef): SpecialAbilityDef {
  const x = BALANCE_CONFIG.upgrade.ability;
  const radius = ab.radius ? Math.round(ab.radius * x.radiusMultiplier) : undefined;
  const duration = ab.duration ? ab.duration + x.extraDuration : undefined;
  const boost = (mult: number) => Number((ab.power * mult).toFixed(2));
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  let power: number;
  let description: string;
  switch (ab.effectType) {
    case 'shield_taunt':
      power = Math.round(boost(1.5));
      description = `Escudo de ${power} HP e provocação por ${duration}s. NOVO: explosão que causa ${pct(x.tauntBlast)} de dano ao redor.`;
      break;
    case 'heavy_cleave':
    case 'boss_slam':
      power = boost(1.3);
      description = `Golpe em área causando ${pct(power)} de dano. NOVO: deixa os atingidos ${pct(x.cleaveSlow)} mais lentos por ${x.cleaveSlowDuration}s.`;
      break;
    case 'aoe_heal':
      power = Math.round(boost(1.45));
      description = `Cura ${power} HP do aliado mais ferido e de quem estiver próximo. NOVO: concede escudo de ${x.healShield} HP.`;
      break;
    case 'single_mega_heal':
      power = Math.round(boost(1.4));
      description = `Restaura ${power} HP do aliado mais ferido. NOVO: a cura alcança também o segundo mais ferido.`;
      break;
    case 'piercing_volley':
      power = boost(1.2);
      description = `Dispara em até ${x.volleyTargets} inimigos causando ${pct(power)} de dano. NOVO: mais alvos por rajada.`;
      break;
    case 'buff_aura':
      power = boost(1.35);
      description = `Concede +${pct(power)} de dano e velocidade de ataque por ${duration}s. NOVO: cura ${x.auraHeal} HP dos aliados.`;
      break;
    case 'debuff_hex':
      power = boost(1.5);
      description = `Reduz velocidade em 35% e aumenta o dano sofrido em ${pct(power)} por ${duration}s. NOVO: causa ${pct(x.hexDamage)} de dano mágico.`;
      break;
    case 'shadow_strike':
      power = boost(1.25);
      description = `Salta no alvo prioritário causando ${pct(power)} de dano. NOVO: se abater o alvo, a habilidade recarrega quase na hora.`;
      break;
  }

  return {
    ...ab,
    name: `${ab.name} II`,
    description,
    power,
    radius,
    duration,
    cooldown: Number((ab.cooldown * x.cooldownMultiplier).toFixed(1)),
    empowered: true,
  };
}
