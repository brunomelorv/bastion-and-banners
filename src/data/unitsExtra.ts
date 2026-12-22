import {
  AbilityEffectType,
  AttackType,
  RaceId,
  SpecialAbilityDef,
  SpellVisual,
  UnitClass,
  UnitDef,
} from './types';

/** [vida, dano, ataques/s, alcance, velocidade] */
type Stats = [number, number, number, number, number];

interface Spec {
  id: string;
  name: string;
  cls: UnitClass;
  cost: number;
  stats: Stats;
  weapon: UnitDef['weaponTag'];
  about: string;
  /** cor própria dos projéteis, quando difere da raça */
  tint?: number;
  traits?: Pick<UnitDef, 'hovers' | 'deathBlast' | 'element'>;
  attack?: AttackType;
  spell: [name: string, type: AbilityEffectType, visual: SpellVisual, color: number, cooldown: number, power: number] ;
  extra?: Partial<Pick<SpecialAbilityDef, 'radius' | 'duration' | 'rider' | 'summonId' | 'summonCount' | 'stealth'>>;
  text: string;
}

const ATTACK: Record<UnitClass, AttackType> = {
  tank: 'melee', dps: 'melee', assassin: 'melee', healer: 'heal', ranged: 'ranged', support: 'magic',
};

/** `power` calibra vida e dano da raça inteira (medido em milhares de batalhas simuladas). */
function build(race: RaceId, power: number, specs: Spec[]): UnitDef[] {
  return specs.map((s) => ({
    id: s.id,
    name: s.name,
    race,
    unitClass: s.cls,
    cost: s.cost,
    maxHp: Math.round((s.stats[0] * power) / 5) * 5,
    damage: Math.round(s.stats[1] * power),
    attackSpeed: s.stats[2],
    range: s.stats[3],
    moveSpeed: s.stats[4],
    attackType: s.attack ?? ATTACK[s.cls],
    weaponTag: s.weapon,
    description: s.about,
    tint: s.tint,
    ...s.traits,
    ability: {
      id: `${s.id}_spell`,
      name: s.spell[0],
      description: s.text,
      effectType: s.spell[1],
      vfx: s.spell[2],
      color: s.spell[3],
      cooldown: s.spell[4],
      power: s.spell[5],
      ...s.extra,
    },
  }));
}

const undead = build('undead', 1.26, [
  {
    id: 'und_guard', name: 'Guarda Esquelético', cls: 'tank', cost: 65, stats: [430, 20, 0.9, 44, 66], weapon: 'shield',
    about: 'Barato e descartável: a primeira linha que não teme cair duas vezes.',
    spell: ['Muralha de Ossos', 'shield_taunt', 'souls', 0x5eead4, 7.5, 130], extra: { radius: 125, duration: 3.5 },
    text: 'Ganha escudo de 130 HP e provoca inimigos próximos por 3.5s.',
  },
  {
    id: 'und_deathknight', name: 'Cavaleiro da Morte', cls: 'dps', cost: 120, stats: [350, 43, 1, 48, 74], weapon: 'sword',
    about: 'Campeão amaldiçoado cuja lâmina rúnica congela a carne.',
    spell: ['Lâmina Gélida', 'heavy_cleave', 'blizzard', 0x67e8f9, 6.2, 1.8],
    extra: { radius: 92, rider: { kind: 'slow', value: 0.35, duration: 2.5 } },
    text: 'Corte gélido em área que causa 180% de dano.',
  },
  {
    id: 'und_mourner', name: 'Sacerdote Fúnebre', cls: 'healer', cost: 105, stats: [235, 17, 0.9, 205, 64], weapon: 'staff',
    about: 'Costura carne e osso com energia da tumba.',
    spell: ['Pacto da Tumba', 'aoe_heal', 'souls', 0x86efac, 6.5, 115], extra: { radius: 120 },
    text: 'Cura o aliado mais ferido e quem estiver próximo em 115 HP.',
  },
  {
    id: 'und_archer', name: 'Arqueiro Esquelético', cls: 'ranged', cost: 75, stats: [190, 31, 1.05, 235, 70], weapon: 'bow',
    about: 'Mira firme de quem já não respira. Muito barato.',
    spell: ['Flechas da Cripta', 'piercing_volley', 'souls', 0x5eead4, 6.6, 1.3], extra: { radius: 110 },
    text: 'Dispara 3 flechas espectrais causando 130% de dano.',
  },
  {
    id: 'und_necromancer', name: 'Necromante', cls: 'support', cost: 135, stats: [240, 22, 0.9, 215, 64], weapon: 'staff',
    about: 'Nega a morte aos aliados e ergue esqueletos quando ninguém caiu.',
    spell: ['Erguer os Mortos', 'raise_dead', 'souls', 0x4ade80, 9.5, 0.45], extra: { summonId: 'sum_skeleton', summonCount: 1, radius: 90 },
    text: 'Ressuscita um aliado caído com 45% da vida. Se ninguém caiu, ergue 1 esqueleto.',
  },
  {
    id: 'und_wraith', name: 'Espectro Uivante', cls: 'assassin', cost: 140, stats: [245, 48, 1.25, 46, 104], weapon: 'dagger',
    about: 'Alma penada que atravessa a linha inimiga atrás dos conjuradores.',
    spell: ['Abraço Espectral', 'shadow_strike', 'souls', 0x99f6e4, 6.6, 2.3],
    extra: { rider: { kind: 'slow', value: 0.4, duration: 2 } },
    text: 'Atravessa até o alvo prioritário causando 230% de dano.',
  },
]);

const dwarves = build('dwarves', 1.09, [
  {
    id: 'dwf_shieldbreaker', name: 'Guarda da Montanha', cls: 'tank', cost: 110, stats: [620, 21, 0.8, 44, 56], weapon: 'shield',
    about: 'Uma parede baixinha. O tank mais resistente do jogo.',
    spell: ['Juramento de Pedra', 'shield_taunt', 'quake', 0xf59e0b, 7.5, 220], extra: { radius: 135, duration: 4 },
    text: 'Ganha escudo de 220 HP e provoca inimigos próximos por 4s.',
  },
  {
    id: 'dwf_hammer', name: 'Portador do Martelo', cls: 'dps', cost: 115, stats: [360, 42, 0.95, 46, 66], weapon: 'shield',
    about: 'Cada martelada faz a montanha responder.',
    spell: ['Martelo do Trovão', 'heavy_cleave', 'forge', 0xffc24a, 6.6, 1.8],
    extra: { radius: 92, rider: { kind: 'freeze', value: 1, duration: 0.7 } },
    text: 'Martelada em área que causa 180% de dano.',
  },
  {
    id: 'dwf_brewer', name: 'Mestre Cervejeiro', cls: 'healer', cost: 110, stats: [280, 17, 0.9, 200, 58], weapon: 'staff',
    about: 'Nada que uma boa caneca não resolva.',
    spell: ['Rodada da Casa', 'aoe_heal', 'water', 0xfbbf24, 6.4, 125], extra: { radius: 125 },
    text: 'Cura o aliado mais ferido e quem estiver próximo em 125 HP.',
  },
  {
    id: 'dwf_cannoneer', name: 'Artilheiro de Canhão', cls: 'ranged', cost: 120, stats: [250, 47, 0.7, 250, 56], weapon: 'cannon',
    about: 'Lento para recarregar, difícil de ignorar.',
    spell: ['Bala de Demolição', 'nova', 'cannon', 0xff9a3c, 7, 1.7], extra: { radius: 88 },
    text: 'Dispara um obus que explode em área causando 170% de dano.',
  },
  {
    id: 'dwf_engineer', name: 'Engenheiro', cls: 'support', cost: 130, stats: [260, 20, 0.9, 190, 58], weapon: 'orb',
    about: 'Constrói torretas no meio da batalha.',
    spell: ['Montar Torreta', 'summon', 'forge', 0xffb13d, 10, 1], extra: { summonId: 'sum_turret', summonCount: 1, radius: 60 },
    text: 'Constrói 1 torreta que atira sozinha por 15s.',
  },
  {
    id: 'dwf_sapper', name: 'Sapador das Minas', cls: 'assassin', cost: 145, stats: [300, 47, 1.1, 44, 92], weapon: 'dagger',
    about: 'Cava por baixo da linha de frente e aparece com dinamite.',
    spell: ['Carga de Dinamite', 'shadow_strike', 'cannon', 0xff7a1a, 7, 2.2],
    extra: { rider: { kind: 'freeze', value: 1, duration: 0.6 } },
    text: 'Surge no alvo prioritário e detona 220% de dano.',
  },
]);

const draconians = build('draconians', 1.18, [
  {
    id: 'drc_scaleguard', name: 'Guarda Escamado', cls: 'tank', cost: 105, stats: [540, 24, 0.85, 46, 64], weapon: 'shield',
    about: 'Escamas que já aguentaram fogo de dragão.',
    spell: ['Couraça Ardente', 'shield_taunt', 'fire', 0xff7a1a, 7.6, 175],
    extra: { radius: 130, duration: 3.5, rider: { kind: 'burn', value: 12, duration: 3 } },
    text: 'Ganha escudo de 175 HP e provoca inimigos próximos por 3.5s.',
  },
  {
    id: 'drc_blade', name: 'Lâmina Dracônica', cls: 'dps', cost: 115, stats: [320, 42, 1.05, 48, 78], weapon: 'sword',
    about: 'Guerreiro de escamas com a espada em brasa.',
    spell: ['Arco Incandescente', 'heavy_cleave', 'fire', 0xff5a1a, 6.2, 1.75],
    extra: { radius: 95, rider: { kind: 'burn', value: 14, duration: 3 } },
    text: 'Golpe flamejante em área que causa 175% de dano.',
  },
  {
    id: 'drc_flamepriest', name: 'Sacerdotisa da Chama', cls: 'healer', cost: 115, stats: [235, 18, 0.9, 210, 64], weapon: 'staff',
    about: 'Guarda a chama que aquece em vez de queimar.',
    spell: ['Chama Vital', 'aoe_heal', 'fire', 0xffc24a, 6.5, 120], extra: { radius: 130 },
    text: 'Cura o aliado mais ferido e quem estiver próximo em 120 HP.',
  },
  {
    id: 'drc_firemage', name: 'Mago de Fogo', cls: 'ranged', cost: 125, stats: [215, 34, 0.95, 235, 66], weapon: 'orb', attack: 'magic',
    about: 'Responde a qualquer problema com um meteoro.',
    spell: ['Meteoro', 'nova', 'meteor', 0xff6a1a, 7.2, 1.7],
    extra: { radius: 100, rider: { kind: 'burn', value: 14, duration: 3 } },
    text: 'Derruba um meteoro sobre o maior grupo de inimigos: 170% de dano em área.',
  },
  {
    id: 'drc_whelp', name: 'Dragão Jovem', cls: 'support', cost: 145, stats: [290, 26, 0.95, 190, 82], weapon: 'orb',
    about: 'Ainda não ocupa uma montanha inteira, mas já sopra fogo.',
    traits: { hovers: true },
    spell: ['Sopro de Dragão', 'nova', 'breath', 0xff8a1a, 6.8, 1.5],
    extra: { radius: 105, rider: { kind: 'burn', value: 18, duration: 3.5 } },
    text: 'Sopra uma rajada de fogo que causa 150% de dano em área.',
  },
  {
    id: 'drc_hunter', name: 'Caçador Alado', cls: 'assassin', cost: 155, stats: [265, 48, 1.2, 46, 106], weapon: 'dagger',
    about: 'Mergulha do alto com as garras em chamas.',
    spell: ['Mergulho Flamejante', 'shadow_strike', 'fire', 0xff4a1a, 6.6, 2.15],
    extra: { rider: { kind: 'burn', value: 18, duration: 3 } },
    text: 'Mergulha no alvo prioritário causando 215% de dano.',
  },
]);

const demons = build('demons', 0.985, [
  {
    id: 'dem_warden', name: 'Guardião do Abismo', cls: 'tank', cost: 100, stats: [540, 25, 0.85, 46, 64], weapon: 'shield',
    about: 'Porteiro do inferno. Ninguém passa duas vezes.',
    spell: ['Correntes Infernais', 'shield_taunt', 'hellfire', 0xef4444, 7.6, 165], extra: { radius: 135, duration: 3.5 },
    text: 'Ganha escudo de 165 HP e acorrenta (provoca) inimigos próximos por 3.5s.',
  },
  {
    id: 'dem_sacrificer', name: 'Sacrificador', cls: 'dps', cost: 110, stats: [390, 45, 1.05, 48, 78], weapon: 'axe',
    about: 'Paga cada golpe com o próprio sangue, e acha barato.',
    spell: ['Rito de Sangue', 'blood_sacrifice', 'blood', 0xff2d2d, 6.4, 2.4], extra: { radius: 95, duration: 4 },
    text: 'Sacrifica 15% da vida: causa 240% de dano em área e ganha +25% de dano por 4s.',
  },
  {
    id: 'dem_succubus', name: 'Súcubo', cls: 'healer', cost: 115, stats: [235, 19, 0.95, 210, 70], weapon: 'orb',
    about: 'Devolve vida a quem ainda pode lutar por ela.',
    spell: ['Beijo Profano', 'single_mega_heal', 'blood', 0xfb7185, 5.8, 230], extra: {},
    text: 'Restaura 230 HP do aliado mais ferido.',
  },
  {
    id: 'dem_hexer', name: 'Feiticeiro Infernal', cls: 'ranged', cost: 115, stats: [225, 35, 0.95, 230, 66], weapon: 'staff', attack: 'magic',
    about: 'Abre fendas do inferno sob os pés do inimigo.',
    spell: ['Fogo do Inferno', 'nova', 'hellfire', 0xff3b1a, 7, 1.7],
    extra: { radius: 95, rider: { kind: 'burn', value: 12, duration: 3 } },
    text: 'Abre um pentagrama em chamas que causa 170% de dano em área.',
  },
  {
    id: 'dem_summoner', name: 'Invocador Infernal', cls: 'support', cost: 130, stats: [240, 20, 0.9, 200, 64], weapon: 'staff',
    about: 'Traz diabretes que explodem ao morrer.',
    spell: ['Portal Infernal', 'summon', 'portal', 0xff4a1a, 8.5, 1], extra: { summonId: 'sum_imp', summonCount: 2, radius: 70 },
    text: 'Invoca 2 diabretes explosivos por 9s.',
  },
  {
    id: 'dem_bomber', name: 'Demônio Instável', cls: 'assassin', cost: 120, stats: [230, 45, 1.25, 44, 108], weapon: 'dagger',
    about: 'Corre para o meio do inimigo torcendo para morrer lá.',
    traits: { deathBlast: { radius: 95, damage: 130 } },
    spell: ['Salto Suicida', 'shadow_strike', 'hellfire', 0xff5a1a, 6.6, 2.1],
    extra: {},
    text: 'Salta no alvo prioritário causando 210% de dano. Explode ao morrer (130 de dano em área).',
  },
]);

const elementals = build('elementals', 1.1, [
  {
    id: 'ele_stone', name: 'Golem de Pedra', cls: 'tank', cost: 110, stats: [600, 25, 0.75, 46, 56], weapon: 'shield', tint: 0xd6a45a,
    traits: { element: 'earth' }, about: 'Um pedaço de montanha que decidiu ficar no caminho.',
    spell: ['Terremoto', 'shield_taunt', 'quake', 0xd6a45a, 7.8, 180], extra: { radius: 140, duration: 3.5 },
    text: 'Ganha escudo de 180 HP e provoca inimigos próximos por 3.5s.',
  },
  {
    id: 'ele_fire', name: 'Elemental de Fogo', cls: 'dps', cost: 115, stats: [310, 43, 1.1, 48, 80], weapon: 'orb', tint: 0xff6a1a,
    traits: { element: 'fire' }, about: 'Chama viva que se espalha pelo campo.',
    spell: ['Explosão Ígnea', 'heavy_cleave', 'fire', 0xff6a1a, 6.2, 1.8],
    extra: { radius: 95, rider: { kind: 'burn', value: 14, duration: 3 } },
    text: 'Explode em chamas causando 180% de dano ao redor.',
  },
  {
    id: 'ele_water', name: 'Espírito das Águas', cls: 'healer', cost: 115, stats: [250, 18, 0.95, 210, 66], weapon: 'orb', tint: 0x38bdf8,
    traits: { element: 'ice' }, about: 'Lava feridas e apaga incêndios.',
    spell: ['Maré Curativa', 'aoe_heal', 'water', 0x38bdf8, 6.3, 125], extra: { radius: 130 },
    text: 'Cura o aliado mais ferido e quem estiver próximo em 125 HP.',
  },
  {
    id: 'ele_ice', name: 'Elemental de Gelo', cls: 'ranged', cost: 120, stats: [230, 32, 0.95, 235, 64], weapon: 'orb', attack: 'magic', tint: 0x9be8ff,
    traits: { element: 'ice' }, about: 'Transforma investidas em estátuas.',
    spell: ['Nevasca', 'nova', 'blizzard', 0x9be8ff, 7.6, 1.35],
    extra: { radius: 105, rider: { kind: 'freeze', value: 1, duration: 1.4 } },
    text: 'Congela uma área causando 135% de dano.',
  },
  {
    id: 'ele_storm', name: 'Elemental da Tempestade', cls: 'support', cost: 130, stats: [240, 27, 1, 210, 72], weapon: 'orb', tint: 0xc4a5ff,
    traits: { element: 'storm', hovers: true }, about: 'Uma nuvem carregada com péssimo humor.',
    spell: ['Tempestade de Raios', 'nova', 'lightning', 0xc4a5ff, 6.8, 1.5],
    extra: { radius: 110, rider: { kind: 'vulnerable', value: 0.2, duration: 3.5 } },
    text: 'Raios caem sobre uma área causando 150% de dano.',
  },
  {
    id: 'ele_wind', name: 'Lâmina do Vento', cls: 'assassin', cost: 145, stats: [240, 47, 1.3, 46, 112], weapon: 'dagger', tint: 0xa7f3d0,
    traits: { element: 'storm' }, about: 'Quando você sente a brisa, já foi cortado.',
    spell: ['Corte do Vendaval', 'shadow_strike', 'wind', 0xa7f3d0, 6.4, 2.25],
    extra: { rider: { kind: 'slow', value: 0.35, duration: 2 } },
    text: 'Surge como um vendaval no alvo prioritário causando 225% de dano.',
  },
]);

const beasts = build('beasts', 1.02, [
  {
    id: 'bst_bear', name: 'Urso Ancestral', cls: 'tank', cost: 100, stats: [580, 27, 0.8, 46, 70], weapon: 'shield',
    about: 'Dorme no inverno e ocupa a linha de frente no resto do ano.',
    spell: ['Rugido Ancestral', 'shield_taunt', 'howl', 0xd99a4a, 7.4, 160], extra: { radius: 140, duration: 3.5 },
    text: 'Ganha escudo de 160 HP e provoca inimigos próximos por 3.5s.',
  },
  {
    id: 'bst_werewolf', name: 'Lobisomem', cls: 'dps', cost: 110, stats: [330, 42, 1.15, 46, 88], weapon: 'dagger',
    about: 'A lua cheia é só uma desculpa.',
    spell: ['Fúria de Garras', 'heavy_cleave', 'claws', 0xfca5a5, 5.8, 1.8],
    extra: { radius: 88, rider: { kind: 'poison', value: 12, duration: 3 } },
    text: 'Retalha tudo ao redor causando 180% de dano.',
  },
  {
    id: 'bst_stag', name: 'Xamã Cervo', cls: 'healer', cost: 110, stats: [245, 18, 0.95, 205, 72], weapon: 'staff',
    about: 'Fala pela floresta, e a floresta costuma concordar.',
    spell: ['Bênção Selvagem', 'aoe_heal', 'howl', 0x86efac, 6.4, 120], extra: { radius: 125 },
    text: 'Cura o aliado mais ferido e quem estiver próximo em 120 HP.',
  },
  {
    id: 'bst_harpy', name: 'Harpia Caçadora', cls: 'ranged', cost: 105, stats: [215, 32, 1.15, 220, 90], weapon: 'bow',
    traits: { hovers: true }, about: 'Atira penas afiadas sem sair do ar.',
    spell: ['Chuva de Penas', 'piercing_volley', 'wind', 0xfde68a, 6.2, 1.35], extra: { radius: 110 },
    text: 'Lança 3 penas cortantes causando 135% de dano.',
  },
  {
    id: 'bst_alpha', name: 'Lobo Alfa', cls: 'support', cost: 125, stats: [290, 24, 1, 170, 86], weapon: 'banner',
    about: 'Quando ele uiva, a matilha corre.',
    spell: ['Uivo da Matilha', 'buff_aura', 'howl', 0xfbbf24, 7.8, 0.27], extra: { radius: 170, duration: 4.8 },
    text: 'Concede +27% de dano e velocidade de ataque a aliados por 4.8s.',
  },
  {
    id: 'bst_tiger', name: 'Tigre Assassino', cls: 'assassin', cost: 145, stats: [270, 48, 1.3, 46, 118], weapon: 'dagger',
    about: 'Listras no mato, e depois silêncio.',
    spell: ['Bote Mortal', 'shadow_strike', 'claws', 0xffa62b, 6.2, 2.3],
    extra: { rider: { kind: 'poison', value: 16, duration: 3 } },
    text: 'Salta no alvo prioritário causando 230% de dano.',
  },
]);

const darkelves = build('darkelves', 1.18, [
  {
    id: 'drk_spiderguard', name: 'Guardiã Aracnídea', cls: 'tank', cost: 100, stats: [500, 24, 0.9, 46, 68], weapon: 'shield',
    about: 'Prende o inimigo na teia e espera.',
    spell: ['Teia Sombria', 'shield_taunt', 'shadow', 0xa855f7, 7.5, 155],
    extra: { radius: 135, duration: 3.5, rider: { kind: 'slow', value: 0.35, duration: 3 } },
    text: 'Ganha escudo de 155 HP e provoca inimigos próximos por 3.5s.',
  },
  {
    id: 'drk_blade', name: 'Lâmina da Casa Negra', cls: 'dps', cost: 115, stats: [285, 44, 1.2, 46, 86], weapon: 'sword',
    about: 'Duelista das cidades subterrâneas, sempre com a lâmina untada.',
    spell: ['Dança Venenosa', 'heavy_cleave', 'venom', 0x84cc16, 6, 1.75],
    extra: { radius: 86, rider: { kind: 'poison', value: 15, duration: 3.5 } },
    text: 'Golpes giratórios que causam 175% de dano.',
  },
  {
    id: 'drk_priestess', name: 'Sacerdotisa da Lua Negra', cls: 'healer', cost: 115, stats: [225, 18, 0.95, 215, 68], weapon: 'staff',
    about: 'Cobra caro por cada cura, mas nunca falha.',
    spell: ['Eclipse Vital', 'single_mega_heal', 'shadow', 0xc084fc, 5.8, 225],
    text: 'Restaura 225 HP do aliado mais ferido.',
  },
  {
    id: 'drk_archer', name: 'Arqueira Venenosa', cls: 'ranged', cost: 105, stats: [205, 33, 1.1, 250, 74], weapon: 'bow',
    about: 'A flecha é só o começo do problema.',
    spell: ['Saraivada Tóxica', 'piercing_volley', 'venom', 0xa3e635, 6.4, 1.2],
    extra: { radius: 110, rider: { kind: 'poison', value: 18, duration: 4 } },
    text: 'Dispara 3 flechas envenenadas causando 120% de dano.',
  },
  {
    id: 'drk_witch', name: 'Bruxa do Véu', cls: 'support', cost: 130, stats: [230, 23, 0.95, 220, 66], weapon: 'staff',
    about: 'Sussurra maldições que pesam nos braços do inimigo.',
    spell: ['Maldição do Véu', 'debuff_hex', 'shadow', 0xa855f7, 7.6, 0.22],
    extra: { radius: 135, duration: 4.5, rider: { kind: 'weaken', value: 0.25, duration: 4.5 } },
    text: 'Reduz velocidade em 35% e aumenta o dano sofrido em 22% por 4.5s.',
  },
  {
    id: 'drk_assassin', name: 'Assassina Furtiva', cls: 'assassin', cost: 160, stats: [235, 52, 1.3, 46, 112], weapon: 'dagger',
    about: 'Some depois de cada golpe. Ninguém viu nada.',
    spell: ['Golpe das Sombras', 'shadow_strike', 'shadow', 0xc026d3, 6.4, 2.35], extra: { stealth: 2.2 },
    text: 'Surge no alvo prioritário causando 235% de dano e fica invisível por 2.2s.',
  },
]);

const celestials = build('celestials', 1.075, [
  {
    id: 'cel_sentinel', name: 'Sentinela de Luz', cls: 'tank', cost: 110, stats: [540, 22, 0.85, 46, 64], weapon: 'shield',
    about: 'Carrega um escudo feito de amanhecer.',
    spell: ['Bastião Radiante', 'shield_taunt', 'wings', 0xfff0a8, 7.5, 200], extra: { radius: 140, duration: 4 },
    text: 'Ganha escudo de 200 HP e provoca inimigos próximos por 4s.',
  },
  {
    id: 'cel_angel', name: 'Anjo Guerreiro', cls: 'dps', cost: 125, stats: [330, 42, 1.05, 48, 82], weapon: 'sword',
    about: 'Desce do céu com uma espada maior do que o necessário.',
    spell: ['Espada do Juízo', 'heavy_cleave', 'judgement', 0xffe27a, 6.3, 1.85], extra: { radius: 92 },
    text: 'Uma espada de luz cai do céu causando 185% de dano em área.',
  },
  {
    id: 'cel_archangel', name: 'Arcanjo Curandeiro', cls: 'healer', cost: 125, stats: [260, 18, 0.95, 215, 68], weapon: 'staff',
    about: 'Onde as asas alcançam, ninguém cai sozinho.',
    spell: ['Asas da Graça', 'aoe_heal', 'wings', 0xbbf7d0, 6.2, 130], extra: { radius: 135 },
    text: 'Cura o aliado mais ferido e quem estiver próximo em 130 HP.',
  },
  {
    id: 'cel_herald', name: 'Arauto Estelar', cls: 'ranged', cost: 120, stats: [230, 34, 1, 240, 70], weapon: 'orb', attack: 'magic',
    about: 'Anuncia o fim com pontualidade.',
    spell: ['Coluna Celestial', 'nova', 'judgement', 0xfff3b0, 7, 1.65], extra: { radius: 92 },
    text: 'Faz cair uma espada de luz sobre um grupo: 165% de dano em área.',
  },
  {
    id: 'cel_cherub', name: 'Querubim Protetor', cls: 'support', cost: 135, stats: [250, 20, 0.95, 195, 74], weapon: 'banner',
    traits: { hovers: true }, about: 'Pequeno, brilhante e muito teimoso.',
    spell: ['Coro Protetor', 'buff_aura', 'wings', 0xfde68a, 8, 0.22], extra: { radius: 175, duration: 5 },
    text: 'Concede +22% de dano e velocidade, além de escudo leve, aos aliados por 5s.',
  },
  {
    id: 'cel_avenger', name: 'Vingador Alado', cls: 'assassin', cost: 165, stats: [275, 49, 1.25, 48, 108], weapon: 'sword',
    about: 'Escolhe um alvo, fecha as asas e cai.',
    spell: ['Queda do Vingador', 'shadow_strike', 'judgement', 0xffe27a, 6.5, 2.3],
    text: 'Mergulha no alvo prioritário causando 230% de dano sagrado.',
  },
]);

export const EXTRA_UNITS: UnitDef[] = [
  ...undead, ...dwarves, ...draconians, ...demons, ...elementals, ...beasts, ...darkelves, ...celestials,
];
