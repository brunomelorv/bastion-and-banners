import { BALANCE_CONFIG } from './balance';
import { SUMMONS } from './summons';
import { SpecialAbilityDef, StatusRider, UnitDef, UnitLevel } from './types';

export const MAX_LEVEL: UnitLevel = 3;

/** Custo em ouro para a tropa sair do nível informado e subir ao seguinte. */
export function getUpgradeCost(def: UnitDef, fromLevel: UnitLevel = 1): number {
  const ratio = BALANCE_CONFIG.upgrade.costRatio[fromLevel === 1 ? 1 : 2];
  return Math.round((def.cost * ratio) / 5) * 5;
}

/** Definição da tropa já com atributos e habilidade do nível informado. */
export function getLeveledDef(def: UnitDef, level: UnitLevel): UnitDef {
  if (level === 1) return def;
  const u = BALANCE_CONFIG.upgrade;
  const top = level === 3 ? u.ascended : { hpMultiplier: 1, damageMultiplier: 1, attackSpeedMultiplier: 1 };
  const factor = level === 3 ? u.ascended.raceFactor[def.race] : 1;
  return {
    ...def,
    name: `${def.name} ${level === 3 ? 'III' : 'II'}`,
    cost: def.cost + getUpgradeCost(def, 1) + (level === 3 ? getUpgradeCost(def, 2) : 0),
    maxHp: Math.round(def.maxHp * u.hpMultiplier * top.hpMultiplier * factor),
    damage: Math.round(def.damage * u.damageMultiplier * top.damageMultiplier * factor),
    attackSpeed: def.attackSpeed * u.attackSpeedMultiplier * top.attackSpeedMultiplier,
    moveSpeed: Math.round(def.moveSpeed * u.moveSpeedMultiplier),
    range: def.attackType === 'melee' ? def.range : Math.round(def.range * u.rangeMultiplier),
    ability: evolveAbility(def.ability, level),
  };
}

/** Texto do efeito persistente de uma magia, exibido junto da descrição. */
export function describeRider(r: StatusRider): string {
  const pct = `${Math.round(r.value * 100)}%`;
  switch (r.kind) {
    case 'burn':
      return `🔥 Queima: ${Math.round(r.value)} de dano/s por ${r.duration}s`;
    case 'poison':
      return `☠️ Veneno: ${Math.round(r.value)} de dano/s por ${r.duration}s`;
    case 'slow':
      return `❄️ Lentidão de ${pct} por ${r.duration}s`;
    case 'freeze':
      return `🧊 Imobiliza por ${r.duration}s (chefes ficam apenas lentos)`;
    case 'vulnerable':
      return `⚡ Alvo sofre +${pct} de dano por ${r.duration}s`;
    case 'weaken':
      return `💔 Alvo causa -${pct} de dano por ${r.duration}s`;
  }
}

/**
 * Magia evoluída. No nível 2 fica mais forte, maior e ganha um efeito extra (ver `empowered` no
 * BattleSimulator); no 3 cresce de novo e já começa a batalha pronta.
 */
function evolveAbility(ab: SpecialAbilityDef, level: UnitLevel): SpecialAbilityDef {
  const top = level === 3 ? BALANCE_CONFIG.upgrade.ascended : null;
  const x = BALANCE_CONFIG.upgrade.ability;
  const radius = ab.radius ? Math.round(ab.radius * x.radiusMultiplier * (top?.abilityRadius ?? 1)) : undefined;
  const duration = ab.duration ? ab.duration + x.extraDuration : undefined;
  const boost = (mult: number) => Number((ab.power * mult * (top?.abilityPower ?? 1)).toFixed(2));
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
    case 'nova':
      power = boost(1.25);
      description = `Atinge o maior grupo de inimigos causando ${pct(power)} de dano. NOVO: deixa os atingidos ${pct(x.cleaveSlow)} mais lentos.`;
      break;
    case 'summon':
      power = boost(1.4);
      description = `Invoca ${(ab.summonCount ?? 1) + 1}x ${SUMMONS[ab.summonId!].name}. NOVO: um a mais por vez, com +${pct(power - 1)} de vida e dano.`;
      break;
    case 'raise_dead':
      power = boost(1.4);
      description = `Ressuscita um aliado caído com ${pct(power)} da vida e ergue 1 esqueleto. Se ninguém caiu, ergue 2. NOVO: faz os dois ao mesmo tempo.`;
      break;
    case 'blood_sacrifice':
      power = boost(1.25);
      description = `Sacrifica 15% da vida: ${pct(power)} de dano em área e +25% de dano por ${duration}s. NOVO: deixa os atingidos ${pct(x.cleaveSlow)} mais lentos.`;
      break;
    case 'shadow_strike':
      power = boost(1.25);
      description = `Salta no alvo prioritário causando ${pct(power)} de dano. NOVO: se abater o alvo, a habilidade recarrega quase na hora.`;
      break;
  }

  if (top) {
    description = `${description.replace(/NOVO: (.)/, (_, c: string) => c.toUpperCase())} NOVO: começa a batalha com a magia pronta.`;
  }

  const rider = ab.rider && {
    ...ab.rider,
    value: ab.rider.kind === 'freeze' ? 1 : Number((ab.rider.value * 1.35).toFixed(2)),
    duration: Number((ab.rider.duration * 1.2).toFixed(1)),
  };

  return {
    ...ab,
    name: `${ab.name} ${top ? 'III' : 'II'}`,
    primed: Boolean(top),
    description,
    rider,
    summonCount: ab.summonCount && ab.summonCount + 1,
    stealth: ab.stealth && ab.stealth + 0.6,
    power,
    radius,
    duration,
    cooldown: Number((ab.cooldown * x.cooldownMultiplier * (top?.abilityCooldown ?? 1)).toFixed(1)),
    empowered: true,
  };
}
