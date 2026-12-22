export const BALANCE_CONFIG = {
  economy: {
    startingGold: 500,
    sellRefundRatio: 0.7,
    maxUnitsOnField: 20,
  },
  upgrade: {
    /** Mortos-vivos e Demônios: a passiva cresce com a tropa */
    passiveMultiplier: { 2: 1.6, 3: 2 },
    costRatio: { 1: 2.5, 2: 4.5 }, // custo para sair de cada nível, em relação ao preço da tropa
    hpMultiplier: 1.55,
    damageMultiplier: 1.4,
    attackSpeedMultiplier: 1.1,
    moveSpeedMultiplier: 1.08,
    rangeMultiplier: 1.08, // apenas tropas à distância
    scale: { 1: 1, 2: 1.14, 3: 1.24 },
    /** nível 3, sobre os atributos do nível 2 */
    ascended: {
      hpMultiplier: 1.4,
      damageMultiplier: 1.35,
      attackSpeedMultiplier: 1.06,
      abilityPower: 1.25,
      abilityRadius: 1.1,
      abilityCooldown: 0.85,
      /** ajuste de vida e dano por raça, para as 12 se equilibrarem na Arena no nível 3 */
      raceFactor: {
        orcs: 1.04, vampires: 1.165, elves: 0.973, paladins: 1.012, undead: 1.028, dwarves: 0.977,
        draconians: 0.955, demons: 0.921, elementals: 0.906, beasts: 1.061, darkelves: 1.049, celestials: 0.902,
      },
    },
    ability: {
      cooldownMultiplier: 0.88,
      radiusMultiplier: 1.25,
      extraDuration: 1.5,
      tauntBlast: 1.5,
      cleaveSlow: 0.3,
      cleaveSlowDuration: 2.5,
      healShield: 60,
      volleyTargets: 5,
      auraHeal: 45,
      hexDamage: 1.6,
      strikeRefund: 0.2, // fração da recarga restante após abater com o salto
    },
  },
  base: {
    maxHp: 1000,
  },
  grid: {
    cols: 16,
    rows: 10,
    tileSize: 64,
    canvasWidth: 1024,
    canvasHeight: 640,
  },
  combat: {
    tdEngagementRadiusBonus: 160, // alcance extra para tropas melees/tanks saírem do slot e interceptarem inimigos
    tdMeleeBlockRadius: 56, // distância na qual um inimigo é travado/engajado por uma tropa melee/tank
    tdEnemyAggroRadius: 150, // em campo aberto, invasores melee desviam da marcha para atacar tropas neste raio
    tdRangedMarchFactor: 0.45, // invasores à distância avançam mais devagar enquanto têm alvo ao alcance
    tdEnemyMoveScale: 0.7, // compensa o trajeto direto norte -> sul, mais curto que a antiga estrada
    tdMistLineY: 120, // tropas melee só avançam contra invasores que já saíram da névoa ao norte
    tdBossMistLineY: 190,
    tdLaneMinX: 240, // os invasores descem em linha reta por esta avenida central
    tdLaneMaxX: 784,
    tdAssistRadius: 380, // tropas melee ociosas ajudam aliados em combate até esta distância
    tdHealFatigueStart: 50, // segundos de wave a partir dos quais a cura começa a enfraquecer
    tdHealFatigueEnd: 100,
    attackAnimDuration: 0.32,
    baseAttackRange: 96,
    defaultCritMultiplier: 1.5,
    maxArmorReduction: 0.65,
    projectileSpeed: 420,
    pvpAutoStartSeconds: 5,
    pvpMaxDurationSeconds: 90,
  },
  world: {
    rivalGap: 96, // faixa de floresta entre o campo do jogador e o do rival
  },
} as const;
