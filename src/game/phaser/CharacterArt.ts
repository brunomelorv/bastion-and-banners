import { ENEMIES } from '../../data/enemies';
import { RACES } from '../../data/races';
import { RaceId, UnitClass, UnitLevel } from '../../data/types';
import { UNIT_MAP } from '../../data/units';
import { BONE, DARK_STEEL, STEEL, WOOD, at, ell, glowDot, line, paint, poly, rgba, rr, shade, type Ctx } from './ArtKit';
import { drawBat, drawCreatureHead, drawElementBody, drawExtraWeapon, drawTurret, drawWhelp, drawWings } from './CreatureArt';
import { ELITE, EXTRA_LOOKS } from './RaceLooks';

/**
 * Desenho procedural dos personagens em Canvas 2D (sem dependência do Phaser),
 * usado tanto nas spritesheets do campo quanto nos retratos da interface.
 *
 * Sistema de coordenadas: origem nos pés, y negativo para cima, olhando para a direita.
 */

type Head =
  | 'bare'
  | 'mohawk'
  | 'ponytail'
  | 'slick'
  | 'longhair'
  | 'hood'
  | 'maskhood'
  | 'greathelm'
  | 'hornhelm'
  | 'winghelm'
  | 'circlet'
  | 'antlers'
  | 'mitre'
  | 'widehat'
  | 'skullcap'
  | 'bandana'
  | 'skull'
  | 'leafhelm'
  | CreatureHead;

/** Cabeças não humanas, desenhadas em CreatureArt. */
export type CreatureHead =
  | 'wolf'
  | 'tiger'
  | 'bear'
  | 'stag'
  | 'harpy'
  | 'dragon'
  | 'demon'
  | 'dwarf'
  | 'halo'
  | 'flame'
  | 'ice'
  | 'storm'
  | 'water'
  | 'wind';

type Body = 'plate' | 'robe' | 'leather' | 'bones' | 'bare' | 'element';

type Weapon =
  | 'axe'
  | 'greataxe'
  | 'sword'
  | 'greatsword'
  | 'mace'
  | 'dagger'
  | 'club'
  | 'bow'
  | 'crossbow'
  | 'staff'
  | 'skullstaff'
  | 'leafstaff'
  | 'sunstaff'
  | 'orb'
  | 'banner'
  | 'drum'
  | ExtraWeapon;

export type ExtraWeapon = 'cannon' | 'claws' | 'hammer' | 'wrench' | 'trident' | 'tankard' | 'scythe' | 'none';

export type WingKind = 'bat' | 'feather' | 'light';

export interface Look {
  skin: number;
  hair: number;
  primary: number;
  secondary: number;
  trim: number;
  eyes: number;
  head: Head;
  body: Body;
  weapon: Weapon;
  glow: number;
  ears?: 'pointy' | 'goblin';
  tusks?: boolean;
  shield?: 'round' | 'kite' | 'bark' | 'tower';
  cape?: number;
  dual?: boolean;
  bulk?: number; // largura do corpo (1 = normal)
  /** insígnias de nível 2 da raça (asas, halo, ossos, pinturas) */
  regalia?: RaceId;
  wings?: { kind: WingKind; color: number };
  /** altura relativa (anões são mais baixos e largos) */
  height?: number;
}

export interface Pose {
  kind: 'idle' | 'walk' | 'attack';
  /** 0..1 dentro do ciclo da animação */
  t: number;
}

export const POSES: Pose[] = [
  ...[0, 0.25, 0.5, 0.75].map((t) => ({ kind: 'idle' as const, t })),
  ...[0, 0.25, 0.5, 0.75].map((t) => ({ kind: 'walk' as const, t })),
  ...[0, 0.33, 0.66, 1].map((t) => ({ kind: 'attack' as const, t })),
];

const LOOKS: Record<string, Look> = {
  // ---------- Orcs ----------
  orc_brute: { skin: 0x6fa84a, hair: 0x1f1a17, primary: 0x6b4a2f, secondary: 0x3b2a1c, trim: 0xd97706, eyes: 0xfbbf24, head: 'hornhelm', body: 'plate', weapon: 'club', glow: 0xf59e0b, tusks: true, shield: 'round', bulk: 1.28 },
  orc_berserker: { skin: 0x7ab850, hair: 0xdc2626, primary: 0x7a3b1d, secondary: 0x3b2114, trim: 0xf97316, eyes: 0xfef08a, head: 'mohawk', body: 'bare', weapon: 'greataxe', glow: 0xf97316, tusks: true, bulk: 1.14 },
  orc_shaman: { skin: 0x6b9e58, hair: 0xe7e5e4, primary: 0x5b4636, secondary: 0x2f2620, trim: 0x4ade80, eyes: 0x86efac, head: 'skullcap', body: 'robe', weapon: 'skullstaff', glow: 0x4ade80, tusks: true },
  orc_axethrower: { skin: 0x84b657, hair: 0x292524, primary: 0x8a5a2b, secondary: 0x44301c, trim: 0xf59e0b, eyes: 0xfde68a, head: 'ponytail', body: 'leather', weapon: 'axe', glow: 0xf59e0b, tusks: true, dual: true },
  orc_drummer: { skin: 0x74a64c, hair: 0x7c2d12, primary: 0x9a3412, secondary: 0x431407, trim: 0xfbbf24, eyes: 0xfef3c7, head: 'bandana', body: 'leather', weapon: 'drum', glow: 0xfbbf24, tusks: true, bulk: 1.1 },
  orc_stalker: { skin: 0x5d8f45, hair: 0x111111, primary: 0x3f3a34, secondary: 0x1c1917, trim: 0xef4444, eyes: 0xef4444, head: 'maskhood', body: 'leather', weapon: 'dagger', glow: 0xef4444, tusks: true, dual: true },

  // ---------- Vampiros ----------
  vamp_knight: { skin: 0xe9dcdc, hair: 0x1c1017, primary: 0x7f1d2f, secondary: 0x2a0a13, trim: 0xf43f5e, eyes: 0xff3355, head: 'greathelm', body: 'plate', weapon: 'sword', glow: 0xe11d48, shield: 'kite', cape: 0x4a0d1c, bulk: 1.18 },
  vamp_duelist: { skin: 0xf0e4e4, hair: 0xe5e7eb, primary: 0x9f1239, secondary: 0x2b0b16, trim: 0xfda4af, eyes: 0xff2d4d, head: 'longhair', body: 'leather', weapon: 'sword', glow: 0xf43f5e, cape: 0x5f1024 },
  vamp_priestess: { skin: 0xf3e6e6, hair: 0x1a0b12, primary: 0xb91c3c, secondary: 0x3b0b18, trim: 0xfecdd3, eyes: 0xff4d6d, head: 'circlet', body: 'robe', weapon: 'orb', glow: 0xfb7185 },
  vamp_marksman: { skin: 0xe7d9d9, hair: 0x27121b, primary: 0x4c1525, secondary: 0x1c0a10, trim: 0xe11d48, eyes: 0xff3355, head: 'widehat', body: 'leather', weapon: 'crossbow', glow: 0xbe123c, cape: 0x2a0a13 },
  vamp_warlock: { skin: 0xe5d8e2, hair: 0x18081a, primary: 0x581c87, secondary: 0x2a0d3d, trim: 0xe879f9, eyes: 0xe879f9, head: 'slick', body: 'robe', weapon: 'staff', glow: 0xa855f7, cape: 0x3b0b18 },
  vamp_specter: { skin: 0xcbb8c4, hair: 0x0f0a12, primary: 0x3b1023, secondary: 0x14070d, trim: 0xe11d48, eyes: 0xff1f4b, head: 'hood', body: 'leather', weapon: 'dagger', glow: 0xe11d48, cape: 0x1a0710, dual: true },

  // ---------- Elfos ----------
  elf_warden: { skin: 0xf0cfa6, hair: 0x7c4a1e, primary: 0x7a5a34, secondary: 0x3f2f1c, trim: 0x34d399, eyes: 0x10b981, head: 'leafhelm', body: 'plate', weapon: 'mace', glow: 0x10b981, ears: 'pointy', shield: 'bark', bulk: 1.16 },
  elf_bladedancer: { skin: 0xf5d6b3, hair: 0xf59e0b, primary: 0x0f9d7a, secondary: 0x134e4a, trim: 0xa7f3d0, eyes: 0x059669, head: 'ponytail', body: 'leather', weapon: 'sword', glow: 0x34d399, ears: 'pointy', dual: true },
  elf_druid: { skin: 0xe8c49a, hair: 0x4d7c0f, primary: 0x3f7a35, secondary: 0x1f3d1c, trim: 0xbef264, eyes: 0x84cc16, head: 'antlers', body: 'robe', weapon: 'leafstaff', glow: 0x22c55e, ears: 'pointy' },
  elf_star_archer: { skin: 0xf5dcc0, hair: 0xe0f2fe, primary: 0x1d6fa5, secondary: 0x12324f, trim: 0x7dd3fc, eyes: 0x0284c7, head: 'longhair', body: 'leather', weapon: 'bow', glow: 0x38bdf8, ears: 'pointy', cape: 0x164e63 },
  elf_oracle: { skin: 0xf2dcc8, hair: 0xc7d2fe, primary: 0x4f7fc4, secondary: 0x253a66, trim: 0xe0f2fe, eyes: 0x22d3ee, head: 'circlet', body: 'robe', weapon: 'orb', glow: 0x67e8f9, ears: 'pointy' },
  elf_shadow: { skin: 0xdcb890, hair: 0x134e4a, primary: 0x155e54, secondary: 0x0a2b2a, trim: 0x2dd4bf, eyes: 0x5eead4, head: 'maskhood', body: 'leather', weapon: 'dagger', glow: 0x2dd4bf, cape: 0x0f3b36, dual: true },

  // ---------- Paladinos ----------
  pal_bulwark: { skin: 0xf0c9a0, hair: 0x6b4423, primary: 0xe0b040, secondary: 0x7c4a12, trim: 0xfff3c4, eyes: 0xfef9c3, head: 'greathelm', body: 'plate', weapon: 'mace', glow: 0xfacc15, shield: 'tower', cape: 0x1e40af, bulk: 1.26 },
  pal_champion: { skin: 0xf2cba4, hair: 0xd9a441, primary: 0xd9dee8, secondary: 0x92600f, trim: 0xfacc15, eyes: 0x1d4ed8, head: 'winghelm', body: 'plate', weapon: 'greatsword', glow: 0xfde047, cape: 0xb91c1c, bulk: 1.1 },
  pal_cleric: { skin: 0xe9bd93, hair: 0xa16207, primary: 0xf5f0e1, secondary: 0xb08a3e, trim: 0xfacc15, eyes: 0x3f6212, head: 'mitre', body: 'robe', weapon: 'sunstaff', glow: 0x86efac },
  pal_inquisitor: { skin: 0xeac7a4, hair: 0x3f3f46, primary: 0x9a5b14, secondary: 0x3b230a, trim: 0xfef08a, eyes: 0xfacc15, head: 'widehat', body: 'robe', weapon: 'orb', glow: 0xfef08a, cape: 0x5b3410 },
  pal_standard: { skin: 0xf0c9a0, hair: 0xb45309, primary: 0xc98a1b, secondary: 0x6b3f0a, trim: 0xfff3c4, eyes: 0x1e3a8a, head: 'bare', body: 'plate', weapon: 'banner', glow: 0xf59e0b, cape: 0x1d4ed8 },
  pal_templar: { skin: 0xe2b78c, hair: 0x292524, primary: 0xe7e2d3, secondary: 0x57534e, trim: 0xfacc15, eyes: 0xfde047, head: 'hood', body: 'plate', weapon: 'dagger', glow: 0xfacc15, cape: 0x991b1b, dual: true },

  // ---------- Invasores ----------
  goblin_scout: { skin: 0x9ccc3c, hair: 0x3f3f1f, primary: 0x7a5230, secondary: 0x3d2a18, trim: 0xbef264, eyes: 0xfde047, head: 'bandana', body: 'leather', weapon: 'dagger', glow: 0xbef264, ears: 'goblin', bulk: 0.86 },
  skeleton_soldier: { skin: BONE, hair: 0, primary: 0x64748b, secondary: 0x2b3340, trim: 0x94a3b8, eyes: 0x67e8f9, head: 'skull', body: 'bones', weapon: 'sword', glow: 0x67e8f9, shield: 'round' },
  raider_bandit: { skin: 0xc98f63, hair: 0x292524, primary: 0xa8521a, secondary: 0x3b2210, trim: 0xfdba74, eyes: 0xef4444, head: 'hornhelm', body: 'leather', weapon: 'axe', glow: 0xfb923c, bulk: 1.05 },
  armored_ogre: { skin: 0xc77d4f, hair: 0x1c1917, primary: 0x7c3f22, secondary: 0x3b1c10, trim: 0xfb923c, eyes: 0xfacc15, head: 'greathelm', body: 'plate', weapon: 'club', glow: 0xfb923c, tusks: true, bulk: 1.42 },
  plague_bomber: { skin: 0x9bbf3b, hair: 0, primary: 0x5b6b1e, secondary: 0x2f3a10, trim: 0xd9f99d, eyes: 0xfef08a, head: 'skullcap', body: 'bare', weapon: 'orb', glow: 0xa3e635, ears: 'goblin', bulk: 1.3 },
  warlord_grukk: { skin: 0xa8593a, hair: 0x1c1917, primary: 0x2f2a33, secondary: 0x7f1d1d, trim: 0xfacc15, eyes: 0xff5a36, head: 'hornhelm', body: 'plate', weapon: 'greataxe', glow: 0xfacc15, tusks: true, cape: 0x7f1d1d, bulk: 1.5 },
  dark_warlock: { skin: 0x3b1d5c, hair: 0, primary: 0x6b21a8, secondary: 0x2e0f4d, trim: 0xd8b4fe, eyes: 0xe879f9, head: 'hood', body: 'robe', weapon: 'staff', glow: 0xc084fc },
  shadow_assassin: { skin: 0x4c4a78, hair: 0, primary: 0x312e81, secondary: 0x14123b, trim: 0x818cf8, eyes: 0xa5b4fc, head: 'maskhood', body: 'leather', weapon: 'dagger', glow: 0x818cf8, cape: 0x1e1b4b, dual: true },
  dread_necromancer: { skin: BONE, hair: 0, primary: 0x115e59, secondary: 0x062c2a, trim: 0x5eead4, eyes: 0x5eead4, head: 'skull', body: 'robe', weapon: 'skullstaff', glow: 0x5eead4, cape: 0x0b3b38 },
  spectral_archer: { skin: 0xcdeef2, hair: 0, primary: 0x334155, secondary: 0x131c29, trim: 0x67e8f9, eyes: 0x67e8f9, head: 'hood', body: 'bones', weapon: 'bow', glow: 0x67e8f9, cape: 0x1e3a4a },
  void_herald: { skin: 0x2a0d3d, hair: 0, primary: 0x3b0764, secondary: 0x12021f, trim: 0xe879f9, eyes: 0xf5a8ff, head: 'antlers', body: 'robe', weapon: 'orb', glow: 0xd946ef, cape: 0x1a0530 },
  lich_veyra: { skin: BONE, hair: 0, primary: 0x155e75, secondary: 0x071c26, trim: 0xd9f6ff, eyes: 0x9be8ff, head: 'skull', body: 'robe', weapon: 'scythe', glow: 0x9be8ff, cape: 0x0b3345, bulk: 1.16, regalia: 'elementals' },
  gua_spirit: { skin: 0xfff3d6, hair: 0xffffff, primary: 0xfffaf0, secondary: 0xf0c860, trim: 0xffd84a, eyes: 0xf59e0b, head: 'halo', body: 'robe', weapon: 'sunstaff', glow: 0xffe27a, wings: { kind: 'light', color: 0xffe9a8 } },
  boss_azgaroth: { skin: 0x4a1a5e, hair: 0, primary: 0x1a0a22, secondary: 0x0a040e, trim: 0xff7a1a, eyes: 0xffe14a, head: 'demon', body: 'plate', weapon: 'greataxe', glow: 0xff4a1a, cape: 0x5b1010, bulk: 1.5, wings: { kind: 'bat', color: 0x3b0f4a } },
  boss_ignar: { skin: 0x5b1a0a, hair: 0, primary: 0x7c2d12, secondary: 0x1c0a06, trim: 0xffb13d, eyes: 0xfff2a8, head: 'flame', body: 'robe', weapon: 'staff', glow: 0xff7a1a, cape: 0x2b0d08, bulk: 1.3, regalia: 'draconians' },
  boss_nihil: { skin: BONE, hair: 0, primary: 0x131c2e, secondary: 0x05080f, trim: 0x5eead4, eyes: 0x5eead4, head: 'skull', body: 'plate', weapon: 'scythe', glow: 0x2dd4bf, cape: 0x062c2a, bulk: 1.45, wings: { kind: 'bat', color: 0x0b1f2a } },
  ...EXTRA_LOOKS,
  abyssal_knight: { skin: 0x3b0a0a, hair: 0, primary: 0x5b1616, secondary: 0x1c0606, trim: 0xf87171, eyes: 0xff5a36, head: 'hornhelm', body: 'plate', weapon: 'greatsword', glow: 0xef4444, cape: 0x450a0a, bulk: 1.18 },
};

/** Skins de nível 2: o que muda em relação ao visual base de cada tropa. */
const EVOLVED: Record<string, Partial<Look>> = {
  // Orcs: ferro negro, brasas e ossos
  orc_brute: { primary: 0x3a3f4b, secondary: 0x1c1f27, trim: 0xff7a1a, weapon: 'mace', glow: 0xff7a1a, cape: 0x7f1d1d, shield: 'tower', bulk: 1.36 },
  orc_berserker: { skin: 0x5f9c3a, hair: 0xff7a1a, primary: 0x3a3f4b, trim: 0xffb13d, glow: 0xff5a1a, head: 'hornhelm', cape: 0x991b1b, bulk: 1.22 },
  orc_shaman: { primary: 0x1f5c3f, secondary: 0x10261c, trim: 0xa3ff7a, glow: 0x7dff6a, cape: 0x3b2a1c },
  orc_axethrower: { primary: 0x3a3f4b, secondary: 0x5b1a12, trim: 0xffb13d, glow: 0xffa62b, hair: 0xdc2626, weapon: 'greataxe', head: 'mohawk', cape: 0x5b1a12 },
  orc_drummer: { primary: 0xb91c1c, secondary: 0x2b1310, trim: 0xffd84a, glow: 0xffd84a, head: 'hornhelm', cape: 0x7c2d12, bulk: 1.18 },
  orc_stalker: { primary: 0x5b1016, secondary: 0x16090b, trim: 0xff3b3b, glow: 0xff3b3b, weapon: 'sword', cape: 0x2a0a0c },
  // Vampiros: negro e escarlate com ouro velho
  vamp_knight: { primary: 0x1f1720, secondary: 0x5f0f22, trim: 0xffc24a, glow: 0xff2d55, weapon: 'greatsword', cape: 0xb3122f, bulk: 1.26 },
  vamp_duelist: { primary: 0x1f1720, secondary: 0x8a1030, trim: 0xffc24a, glow: 0xff3d64, dual: true, cape: 0xb3122f },
  vamp_priestess: { hair: 0xf1f5f9, primary: 0x5f0f22, secondary: 0x16090f, trim: 0xffc24a, glow: 0xff5c86, cape: 0x9f1239 },
  vamp_marksman: { primary: 0x9f1239, secondary: 0x16090f, trim: 0xffc24a, glow: 0xff2d55, cape: 0x6b0f22 },
  vamp_warlock: { hair: 0xe9d5ff, primary: 0x2a0d3d, secondary: 0x86198f, trim: 0xffc24a, glow: 0xd06bff, cape: 0x86198f, weapon: 'skullstaff' },
  vamp_specter: { primary: 0x8a1030, secondary: 0x16090f, trim: 0xffc24a, glow: 0xff1f4b, cape: 0x5f0f22, weapon: 'sword' },
  // Elfos: prata lunar e luz estelar
  elf_warden: { primary: 0x2f7d5b, secondary: 0x17402f, trim: 0xd9ffe9, glow: 0x4dffb0, head: 'antlers', cape: 0x1f6b48, bulk: 1.24 },
  elf_bladedancer: { hair: 0xfff1b8, primary: 0xdff5ee, secondary: 0x0f9d7a, trim: 0x5effc4, glow: 0x5effc4, weapon: 'greatsword', cape: 0x0f9d7a },
  elf_druid: { hair: 0xeaf7c8, primary: 0xe3efcf, secondary: 0x3f7a35, trim: 0x9dff5a, glow: 0x7dff6a, cape: 0x2f6b2a },
  elf_star_archer: { primary: 0xe0ecff, secondary: 0x1d4ed8, trim: 0x9be2ff, glow: 0x7fe0ff, cape: 0x1e40af, head: 'winghelm' },
  elf_oracle: { hair: 0xffffff, primary: 0x1e2f6b, secondary: 0x6d8bff, trim: 0xd9f6ff, glow: 0x9bf3ff, cape: 0x3b4fb0 },
  elf_shadow: { primary: 0x0b1f2a, secondary: 0x0e7490, trim: 0x5effe6, glow: 0x5effe6, weapon: 'sword', cape: 0x0e7490 },
  // Paladinos: branco celestial e ouro vivo
  pal_bulwark: { primary: 0xf4f1e6, secondary: 0xc98a1b, trim: 0xffc21a, glow: 0xffe14a, cape: 0xc98a1b, bulk: 1.34 },
  pal_champion: { primary: 0xffcf3f, secondary: 0xf4f1e6, trim: 0xffffff, glow: 0xffe14a, cape: 0xf8fafc, bulk: 1.18 },
  pal_cleric: { primary: 0xffd766, secondary: 0xffffff, trim: 0xffffff, glow: 0xb6ffb0, cape: 0xf8fafc },
  pal_inquisitor: { primary: 0xf4f1e6, secondary: 0xc98a1b, trim: 0xffc21a, glow: 0xfff07a, cape: 0xf8fafc },
  pal_standard: { primary: 0xf4f1e6, secondary: 0x1e40af, trim: 0xffc21a, glow: 0xffd84a, head: 'winghelm', cape: 0x2563eb, bulk: 1.1 },
  pal_templar: { primary: 0xffcf3f, secondary: 0x7f1d1d, trim: 0xffffff, glow: 0xffe14a, weapon: 'sword', cape: 0xf8fafc },
};

function getLook(defId: string, level: UnitLevel): Look {
  const base = LOOKS[defId] ?? fallbackLook(defId);
  if (level === 1) return base;
  const race = UNIT_MAP[defId]?.race;
  const elite = race && ELITE[race];
  // Raças novas: a armadura de elite da raça, com a cor original da tropa nos detalhes
  const evolved: Partial<Look> = EVOLVED[defId] ??
    (elite && {
      ...elite,
      secondary: base.primary,
      cape: base.cape ?? base.primary,
      bulk: (base.bulk ?? 1) + 0.08,
    }) ?? {};
  const look: Look = { ...base, ...evolved, regalia: race };
  if (level === 2) return look;
  // Nível 3: a mesma armadura banhada em ouro e luz
  return { ...look, trim: 0xfff1b0, secondary: 0xc9962e, cape: look.glow, bulk: (look.bulk ?? 1) + 0.06 };
}

// ==================== Utilidades de cor e forma ====================

// ==================== Armas (mão na origem, lâmina para cima) ====================

function drawWeapon(c: Ctx, w: Weapon, L: Look, pull: number): void {
  switch (w) {
    case 'cannon':
    case 'claws':
    case 'hammer':
    case 'wrench':
    case 'trident':
    case 'tankard':
    case 'scythe':
    case 'none':
      drawExtraWeapon(c, w, L, pull);
      break;
    case 'axe':
    case 'greataxe': {
      const len = w === 'axe' ? 17 : 24;
      line(c, shade(WOOD, -0.7), 4, [0, 6, 0, -len]);
      line(c, shade(WOOD, 0.1), 2.2, [0, 6, 0, -len]);
      const s = w === 'axe' ? 0.8 : 1.15;
      const blade = (dir: number) => {
        c.beginPath();
        c.moveTo(dir, -len + 1);
        c.quadraticCurveTo(dir * 7 * s, -len - 3 * s, dir * 11 * s, -len - 5 * s);
        c.quadraticCurveTo(dir * 14 * s, -len + 4 * s, dir * 10 * s, -len + 12 * s);
        c.quadraticCurveTo(dir * 6 * s, -len + 8 * s, dir, -len + 8 * s);
        c.closePath();
        paint(c, STEEL, -len - 6, -len + 12, 1.2);
      };
      blade(1);
      if (w === 'greataxe') blade(-1);
      break;
    }
    case 'sword':
    case 'greatsword': {
      const big = w === 'greatsword';
      const len = big ? 29 : 20;
      const hw = big ? 3 : 2;
      poly(c, [-hw, -3, -hw, -len + 4, 0, -len - 1, hw, -len + 4, hw, -3]);
      paint(c, STEEL, -len, 0, 1.2);
      line(c, rgba(L.glow, 0.85), big ? 1.6 : 1, [0, -5, 0, -len + 5]);
      rr(c, -hw - 3.5, -4.5, hw * 2 + 7, 3, 1.2);
      paint(c, L.trim, -5, -1, 1);
      line(c, shade(L.secondary, -0.3), 2.6, [0, -1, 0, 5]);
      ell(c, 0, 6, 1.8, 1.8);
      paint(c, L.trim, 4, 8, 0.8);
      break;
    }
    case 'dagger': {
      c.beginPath();
      c.moveTo(-1.8, -2);
      c.quadraticCurveTo(-2.6, -10, 2.4, -15);
      c.quadraticCurveTo(2.6, -8, 1.8, -2);
      c.closePath();
      paint(c, STEEL, -15, 0, 1);
      line(c, rgba(L.glow, 0.9), 0.9, [0.3, -4, 1.2, -11]);
      line(c, shade(L.trim, -0.2), 2, [-3, -2, 3, -2]);
      line(c, shade(L.secondary, -0.3), 2.4, [0, -1, 0, 3]);
      break;
    }
    case 'mace':
    case 'club': {
      const iron = w === 'mace';
      line(c, shade(WOOD, -0.75), 4.4, [0, 5, 0, -13]);
      line(c, shade(iron ? DARK_STEEL : WOOD, 0.15), 2.6, [0, 5, 0, -13]);
      if (iron) {
        for (const a of [-0.9, 0, 0.9]) {
          at(c, 0, -17, a, () => {
            poly(c, [-2, 0, 0, -8, 2, 0]);
            paint(c, L.trim, -8, 0, 1);
          });
        }
        ell(c, 0, -17, 5, 5);
        paint(c, STEEL, -22, -12, 1.2);
      } else {
        poly(c, [-3, -6, -5.5, -22, -2, -26, 3, -26, 5.5, -21, 3, -6]);
        paint(c, WOOD, -26, -6, 1.3);
        c.fillStyle = shade(STEEL, 0.2);
        for (const [x, y] of [[-6.5, -20], [6.5, -18], [-5.2, -13], [0, -27]]) {
          poly(c, [x - 1.6, y + 1.6, x * 1.5, y - 1.5, x + 1.6, y + 1.8]);
          c.fill();
        }
      }
      break;
    }
    case 'bow': {
      c.beginPath();
      c.moveTo(-3, -18);
      c.quadraticCurveTo(9, -10, 3, 0);
      c.quadraticCurveTo(9, 10, -3, 18);
      c.strokeStyle = shade(L.primary, -0.75);
      c.lineWidth = 4.4;
      c.stroke();
      c.strokeStyle = shade(L.trim, 0);
      c.lineWidth = 2.2;
      c.stroke();
      line(c, 'rgba(240,250,255,0.9)', 0.8, [-3, -18, -3 - pull * 9, 0, -3, 18]);
      if (pull > 0.1) {
        line(c, shade(L.glow, 0.5), 1.4, [-3 - pull * 9, 0, 12, 0]);
        glowDot(c, 12, 0, 2.4, L.glow);
      }
      break;
    }
    case 'crossbow': {
      rr(c, -8, -1.8, 20, 3.8, 1.4);
      paint(c, WOOD, -2, 3, 1.1);
      c.beginPath();
      c.moveTo(6, -10);
      c.quadraticCurveTo(14, -6, 11, 0);
      c.quadraticCurveTo(14, 6, 6, 10);
      c.strokeStyle = shade(DARK_STEEL, -0.6);
      c.lineWidth = 4;
      c.stroke();
      c.strokeStyle = shade(STEEL, 0);
      c.lineWidth = 2;
      c.stroke();
      line(c, 'rgba(255,220,225,0.9)', 0.8, [6, -10, 5 - pull * 7, 0, 6, 10]);
      glowDot(c, 14, 0, 2, L.glow);
      break;
    }
    case 'staff':
    case 'skullstaff':
    case 'leafstaff':
    case 'sunstaff': {
      const shaft = w === 'sunstaff' ? 0xc9962e : WOOD;
      line(c, shade(shaft, -0.75), 4, [0, 14, 0, -20]);
      line(c, shade(shaft, 0.12), 2.1, [0, 14, 0, -20]);
      if (w === 'skullstaff') {
        ell(c, 0, -24, 5, 4.6);
        paint(c, BONE, -29, -19, 1.1);
        rr(c, -2.8, -21.5, 5.6, 3.6, 1);
        paint(c, BONE, -22, -18, 0.8);
        glowDot(c, -1.9, -24, 1.3, L.glow);
        glowDot(c, 2, -24, 1.3, L.glow);
      } else if (w === 'leafstaff') {
        for (const a of [-1, -0.35, 0.35, 1]) {
          at(c, 0, -20, a, () => {
            ell(c, 0, -6, 2.4, 5.5);
            paint(c, 0x4d9e3a, -11, 0, 0.9);
          });
        }
        glowDot(c, 0, -22, 3, L.glow);
      } else if (w === 'sunstaff') {
        for (let i = 0; i < 8; i++) {
          at(c, 0, -25, (i * Math.PI) / 4, () => {
            poly(c, [-1.4, -4, 0, -8.5, 1.4, -4]);
            paint(c, 0xfacc15, -8, -4, 0.7);
          });
        }
        ell(c, 0, -25, 4.2, 4.2);
        paint(c, 0xfde68a, -29, -21, 1);
        glowDot(c, 0, -25, 2.6, L.glow);
      } else {
        line(c, shade(shaft, -0.6), 2.6, [-0.5, -19, -4.5, -23, -3, -28]);
        line(c, shade(shaft, -0.6), 2.6, [0.5, -19, 4.5, -23, 3, -28]);
        glowDot(c, 0, -25, 3.8, L.glow);
      }
      break;
    }
    case 'orb':
      glowDot(c, 1, -7, 5, L.glow);
      ell(c, 1, -7, 4, 4);
      c.strokeStyle = shade(L.glow, 0.6);
      c.lineWidth = 0.9;
      c.stroke();
      break;
    case 'banner': {
      line(c, shade(0xc9962e, -0.75), 4, [0, 14, 0, -34]);
      line(c, shade(0xc9962e, 0.2), 2, [0, 14, 0, -34]);
      c.beginPath();
      c.moveTo(1, -33);
      c.quadraticCurveTo(9, -37, 19, -32 - pull * 2);
      c.lineTo(15, -24);
      c.lineTo(19, -15 + pull * 2);
      c.quadraticCurveTo(9, -19, 1, -15);
      c.closePath();
      paint(c, L.cape ?? L.secondary, -36, -14, 1.2);
      c.fillStyle = shade(L.trim, 0.1);
      ell(c, 8, -25, 3.4, 3.4);
      c.fill();
      line(c, shade(0xfacc15, 0), 1.2, [8, -31, 8, -19]);
      line(c, shade(0xfacc15, 0), 1.2, [3, -25, 13, -25]);
      poly(c, [-2.4, -34, 0, -40, 2.4, -34]);
      paint(c, 0xfacc15, -40, -34, 0.9);
      break;
    }
    case 'drum':
      line(c, shade(WOOD, -0.6), 3.6, [0, 3, 0, -11]);
      line(c, shade(BONE, 0), 1.8, [0, 3, 0, -11]);
      ell(c, 0, -12, 2.8, 2.8);
      paint(c, BONE, -15, -9, 1);
      break;
  }
}

function drawShield(c: Ctx, L: Look): void {
  switch (L.shield) {
    case 'round':
      ell(c, 0, 0, 9, 10.5);
      paint(c, L.body === 'bones' ? DARK_STEEL : WOOD, -10, 10, 1.5);
      ell(c, 0, 0, 7, 8.4);
      c.strokeStyle = shade(L.trim, 0);
      c.lineWidth = 1.6;
      c.stroke();
      ell(c, 0, 0, 3, 3.3);
      paint(c, STEEL, -3, 3, 1);
      break;
    case 'kite':
      c.beginPath();
      c.moveTo(-8, -10);
      c.quadraticCurveTo(0, -14, 8, -10);
      c.quadraticCurveTo(9, 4, 0, 14);
      c.quadraticCurveTo(-9, 4, -8, -10);
      c.closePath();
      paint(c, L.primary, -13, 14, 1.5);
      c.strokeStyle = shade(L.trim, 0);
      c.lineWidth = 1.2;
      c.stroke();
      // Brasão de morcego
      poly(c, [0, -3, 2, -6, 3, -3, 7, -5, 5, 1, 2, 0, 0, 4, -2, 0, -5, 1, -7, -5, -3, -3, -2, -6]);
      c.fillStyle = shade(L.trim, 0.15);
      c.fill();
      break;
    case 'bark':
      c.beginPath();
      c.moveTo(-7, -12);
      c.quadraticCurveTo(1, -16, 8, -11);
      c.quadraticCurveTo(11, 0, 6, 12);
      c.quadraticCurveTo(0, 16, -6, 11);
      c.quadraticCurveTo(-10, 0, -7, -12);
      c.closePath();
      paint(c, 0x7a5530, -14, 14, 1.5);
      line(c, 'rgba(40,24,10,0.6)', 1, [-3, -9, -4, 0, -2, 9]);
      line(c, 'rgba(40,24,10,0.6)', 1, [3, -10, 4, 1, 2, 10]);
      for (const a of [-0.7, 0, 0.7]) {
        at(c, 0, 3, a, () => {
          ell(c, 0, -5, 2.3, 5);
          paint(c, L.trim, -10, 0, 0.8);
        });
      }
      break;
    case 'tower':
      rr(c, -9, -15, 18, 29, 4);
      paint(c, L.primary, -15, 14, 1.6);
      rr(c, -6.8, -12.8, 13.6, 24.6, 3);
      c.strokeStyle = shade(L.trim, 0);
      c.lineWidth = 1.3;
      c.stroke();
      line(c, shade(L.trim, 0.2), 2.4, [0, -9, 0, 8]);
      line(c, shade(L.trim, 0.2), 2.4, [-4.5, -3, 4.5, -3]);
      break;
  }
}

// ==================== Partes do corpo ====================

function drawLeg(c: Ctx, x: number, lift: number, swing: number, L: Look): void {
  const bones = L.body === 'bones';
  const color = bones ? BONE : L.body === 'plate' ? L.primary : L.secondary;
  const hip = -12;
  const footX = x + swing;
  const footY = -lift;
  line(c, shade(color, -0.8), bones ? 4 : 8.4, [x, hip, footX, footY - 3]);
  line(c, shade(color, -0.12), bones ? 2 : 5.4, [x, hip, footX, footY - 3]);
  c.beginPath();
  c.moveTo(footX - 3.6, footY);
  c.lineTo(footX - 3.4, footY - 5);
  c.lineTo(footX + 2, footY - 5);
  c.quadraticCurveTo(footX + 6.5, footY - 3.5, footX + 6.2, footY);
  c.closePath();
  paint(c, bones ? BONE : L.body === 'plate' ? DARK_STEEL : 0x4a3323, footY - 5, footY, 1.2);
}

function drawArm(c: Ctx, sx: number, sy: number, angle: number, L: Look): { x: number; y: number } {
  const len = 9.5;
  const hx = sx + Math.sin(angle) * len;
  const hy = sy + Math.cos(angle) * len;
  const sleeve =
    L.body === 'bones' ? BONE : L.body === 'bare' || L.body === 'element' ? L.skin : L.body === 'plate' ? L.primary : L.secondary;
  const thin = L.body === 'bones';
  line(c, shade(sleeve, -0.8), thin ? 4 : 7.6, [sx, sy, hx, hy]);
  line(c, shade(sleeve, 0.05), thin ? 2 : 4.8, [sx, sy, hx, hy]);
  ell(c, hx, hy, 3.1, 3.1);
  paint(c, L.body === 'plate' ? STEEL : L.skin, hy - 3, hy + 3, 1.1);
  return { x: hx, y: hy };
}

function drawCape(c: Ctx, L: Look, sway: number): void {
  if (L.cape === undefined) return;
  c.beginPath();
  c.moveTo(-5, -27);
  c.lineTo(5, -27);
  c.quadraticCurveTo(4, -12, 2, -4);
  c.lineTo(-3 - sway * 0.6, -6);
  c.lineTo(-7 - sway, -3);
  c.lineTo(-11 - sway * 1.3, -7);
  c.quadraticCurveTo(-13 - sway, -18, -5, -27);
  c.closePath();
  paint(c, L.cape, -27, -3, 1.4);
}

function drawTorso(c: Ctx, L: Look, b: number, sway: number): void {
  const w = 9 * b;
  switch (L.body) {
    case 'element':
      drawElementBody(c, L, sway);
      break;
    case 'robe': {
      c.beginPath();
      c.moveTo(-w * 0.72, -27);
      c.lineTo(w * 0.72, -27);
      c.quadraticCurveTo(w * 0.95, -14, w * 1.25 + sway * 0.3, -1.5);
      c.quadraticCurveTo(0, 2, -w * 1.25 - sway * 0.6, -1.5);
      c.quadraticCurveTo(-w * 0.95, -14, -w * 0.72, -27);
      c.closePath();
      paint(c, L.primary, -27, 1, 1.5);
      // Painel frontal e barra
      poly(c, [0, -26, 5, -26, 6.5, -1.4, 1, -0.6]);
      c.fillStyle = shade(L.secondary, 0.05);
      c.fill();
      c.beginPath();
      c.moveTo(-w * 1.2 - sway * 0.6, -3.2);
      c.quadraticCurveTo(0, 0, w * 1.2 + sway * 0.3, -3.2);
      c.strokeStyle = shade(L.trim, 0);
      c.lineWidth = 1.6;
      c.stroke();
      line(c, shade(L.trim, -0.1), 2.2, [-w * 0.82, -15, w * 0.85, -15]);
      glowDot(c, 3, -15, 1.4, L.glow);
      break;
    }
    case 'bones': {
      line(c, shade(BONE, -0.75), 4.4, [0, -26, 0, -12]);
      line(c, shade(BONE, -0.1), 2.4, [0, -26, 0, -12]);
      for (let i = 0; i < 3; i++) {
        const y = -24 + i * 3.7;
        const rw = 7.4 - i * 1.1;
        for (const [col, lw] of [[shade(BONE, -0.75), 3.4], [shade(BONE, 0.1), 1.7]] as const) {
          c.beginPath();
          c.ellipse(0, y, rw, 2.6, 0, 0.15, Math.PI - 0.15);
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.stroke();
        }
      }
      poly(c, [-6, -13, 6, -13, 4.5, -8, -4.5, -8]);
      paint(c, L.secondary, -13, -8, 1.2);
      break;
    }
    case 'bare': {
      c.beginPath();
      c.moveTo(-w, -26);
      c.quadraticCurveTo(0, -29, w, -26);
      c.quadraticCurveTo(w * 0.95, -16, w * 0.7, -11);
      c.lineTo(-w * 0.7, -11);
      c.quadraticCurveTo(-w * 0.95, -16, -w, -26);
      c.closePath();
      paint(c, L.skin, -28, -11, 1.5);
      line(c, 'rgba(20,40,10,0.4)', 1, [2, -25, 2.5, -14]);
      line(c, 'rgba(20,40,10,0.35)', 1, [-4, -20.5, 0, -19.5, 2, -20.5, 6, -19.5]);
      line(c, shade(L.secondary, -0.2), 3.4, [-w * 0.8, -25, w * 0.72, -13]);
      line(c, shade(L.trim, -0.15), 1.2, [-w * 0.8, -25, w * 0.72, -13]);
      line(c, shade(L.hair, 0), 1.6, [4, -23, 8, -21.5]);
      line(c, shade(L.hair, 0), 1.6, [4, -21, 8, -19.5]);
      poly(c, [-w * 0.8, -13, w * 0.8, -13, w * 0.75, -5, 2, -7, -1, -4, -w * 0.75, -6]);
      paint(c, L.primary, -13, -4, 1.2);
      break;
    }
    default: {
      const plate = L.body === 'plate';
      c.beginPath();
      c.moveTo(-w, -26);
      c.quadraticCurveTo(0, -29, w, -26);
      c.quadraticCurveTo(w * 1.02, -16, w * 0.74, -10.5);
      c.lineTo(-w * 0.74, -10.5);
      c.quadraticCurveTo(-w * 1.02, -16, -w, -26);
      c.closePath();
      paint(c, L.primary, -28, -10, 1.5);
      if (plate) {
        // Peitoral com brilho e gema
        c.beginPath();
        c.ellipse(-w * 0.35, -22, w * 0.28, 3.4, -0.5, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,0.28)';
        c.fill();
        line(c, shade(L.trim, 0), 1.4, [-w * 0.8, -25, 1.5, -19, w * 0.85, -25]);
        glowDot(c, 1.5, -18.5, 1.5, L.glow);
        for (const x of [-w * 0.55, 0, w * 0.55]) {
          rr(c, x - w * 0.3, -12, w * 0.6, 6.4, 1.6);
          paint(c, L.secondary, -12, -5, 1);
        }
      } else {
        line(c, shade(L.secondary, -0.2), 2.6, [-w * 0.8, -25, w * 0.7, -13]);
        poly(c, [-w * 0.8, -12, w * 0.8, -12, w * 0.85, -5, w * 0.2, -7, -w * 0.3, -4.5, -w * 0.85, -6]);
        paint(c, L.secondary, -12, -4, 1.1);
      }
      line(c, shade(0x3b2a1a, -0.3), 3, [-w * 0.74, -12.5, w * 0.76, -12.5]);
      rr(c, 0, -14.2, 4, 3.6, 1);
      paint(c, L.trim, -14, -10, 0.8);
    }
  }
}

function drawPauldron(c: Ctx, x: number, L: Look, b: number): void {
  if (L.body !== 'plate') return;
  ell(c, x, -25.5, 5.6 * b, 4.6 * b, x > 0 ? 0.35 : -0.35);
  paint(c, L.primary, -30, -21, 1.3);
  c.beginPath();
  c.ellipse(x, -25, 4.6 * b, 3.6 * b, 0, 0.2, Math.PI - 0.2);
  c.strokeStyle = shade(L.trim, 0);
  c.lineWidth = 1.3;
  c.stroke();
}

function drawEars(c: Ctx, L: Look, front: boolean): void {
  if (!L.ears) return;
  const len = L.ears === 'goblin' ? 14 : 9;
  const s = front ? -1 : 1;
  c.beginPath();
  c.moveTo(s * 6.5, -38);
  c.quadraticCurveTo(s * (8 + len * 0.6), -43, s * (6 + len), -42 - (L.ears === 'pointy' ? 3 : 0));
  c.quadraticCurveTo(s * (6 + len * 0.55), -35, s * 6.5, -33.5);
  c.closePath();
  paint(c, L.skin, -45, -33, 1.2);
}

function drawFace(c: Ctx, L: Look): void {
  const y = -35.5;
  const fierce = L.head !== 'bare' && L.head !== 'circlet' && L.head !== 'mitre';
  for (const x of [1, 6.4]) {
    ell(c, x, y, 1.75, 2.3);
    c.fillStyle = '#fdfdfd';
    c.fill();
    ell(c, x + 0.5, y + 0.2, 1.15, 1.7);
    c.fillStyle = shade(L.eyes, -0.15);
    c.fill();
    ell(c, x + 0.6, y + 0.4, 0.6, 0.95);
    c.fillStyle = '#0b0b12';
    c.fill();
    ell(c, x + 0.1, y - 0.6, 0.45, 0.45);
    c.fillStyle = '#ffffff';
    c.fill();
  }
  const brow = fierce ? 1 : -0.2;
  const browColor = L.hair ? shade(L.hair, -0.35) : shade(L.skin, -0.7);
  line(c, browColor, 1.3, [-1, y - 3.4 - brow * 0.4, 2.4, y - 3 + brow]);
  line(c, browColor, 1.3, [5, y - 3 + brow, 8, y - 3.4 - brow * 0.4]);
  line(c, shade(L.skin, -0.6), 1, [2.4, -30.4, 5.8, -30.6]);
  if (L.tusks) {
    c.fillStyle = shade(BONE, 0.4);
    poly(c, [1, -30, 1.7, -34, 3, -30]);
    c.fill();
    poly(c, [5.4, -30, 6.9, -34, 7.4, -30.2]);
    c.fill();
  }
}

function glowEyes(c: Ctx, L: Look): void {
  glowDot(c, 1.2, -35.5, 2, L.eyes);
  glowDot(c, 6.6, -35.5, 2, L.eyes);
}

/** Domo de elmo/capuz/cabelo cobrindo o topo da cabeça. */
function dome(c: Ctx, color: number, drop: number, r = 10.6): void {
  c.beginPath();
  c.arc(0, -36, r, Math.PI - 0.1, Math.PI * 2 + 0.1);
  c.quadraticCurveTo(r * 0.5, -40.5 + drop, 0, -39.5 + drop);
  c.quadraticCurveTo(-r * 0.6, -38 + drop, -r, -35 + drop);
  c.closePath();
  paint(c, color, -47, -34, 1.4);
}

function drawHead(c: Ctx, L: Look, sway: number): void {
  if (drawCreatureHead(c, L, sway, () => drawFace(c, L))) return;
  // Volumes atrás da cabeça
  if (L.head === 'longhair' || L.head === 'circlet' || L.head === 'slick') {
    c.beginPath();
    c.moveTo(5, -46);
    c.quadraticCurveTo(-15, -48, -12, -32);
    const end = L.head === 'slick' ? -28 : -18;
    c.quadraticCurveTo(-13 - sway, end - 4, -10 - sway, end);
    c.quadraticCurveTo(-3, end - 2, 0, -28);
    c.closePath();
    paint(c, L.hair, -47, end, 1.4);
  }
  if (L.head === 'ponytail') {
    c.beginPath();
    c.moveTo(-5, -46);
    c.quadraticCurveTo(-18, -48, -17 - sway, -32);
    c.quadraticCurveTo(-16 - sway, -26, -12 - sway, -25);
    c.quadraticCurveTo(-13, -36, -5, -39);
    c.closePath();
    paint(c, L.hair, -47, -25, 1.3);
  }
  if (L.head === 'antlers') {
    for (const s of [-1, 1]) {
      for (const [col, lw] of [[shade(0x8b6b43, -0.7), 4], [shade(0x8b6b43, 0.25), 2]] as const) {
        line(c, col, lw, [s * 4, -44, s * 8, -51, s * 7, -58]);
        line(c, col, lw, [s * 8, -51, s * 14, -55]);
        line(c, col, lw, [s * 6, -48, s * 11, -48.5]);
      }
    }
  }
  if (L.head === 'hornhelm') {
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 7, -43);
      c.quadraticCurveTo(s * 17, -43, s * 15, -55);
      c.quadraticCurveTo(s * 11, -48, s * 5, -47);
      c.closePath();
      paint(c, BONE, -55, -42, 1.3);
    }
  }
  if (L.head === 'winghelm') {
    for (const s of [-1, 1]) {
      poly(c, [s * 8, -39, s * 13, -46, s * 12, -55, s * 9, -50, s * 6, -46]);
      paint(c, 0xf8fafc, -55, -39, 1.2);
    }
  }

  drawEars(c, L, false);

  if (L.head === 'skull') {
    // Crânio completo
    ell(c, 0, -37, 9.6, 9.4);
    paint(c, BONE, -47, -28, 1.5);
    rr(c, -3, -31, 10, 5, 1.6);
    paint(c, BONE, -31, -26, 1.2);
    for (const x of [-0.5, 2, 4.5]) line(c, shade(BONE, -0.6), 0.8, [x, -29.5, x, -26.8]);
    c.fillStyle = '#17131f';
    ell(c, 0.8, -35.5, 2.8, 3);
    c.fill();
    ell(c, 6.6, -35.5, 2.3, 2.8);
    c.fill();
    poly(c, [3.3, -31.5, 4.2, -33.4, 5, -31.5]);
    c.fill();
    glowEyes(c, L);
    if (L.body === 'robe') {
      c.beginPath();
      c.arc(-1, -36.5, 11.6, Math.PI * 0.62, Math.PI * 1.86);
      c.quadraticCurveTo(0, -43, -3, -37);
      c.quadraticCurveTo(-5, -31, -4, -27);
      c.closePath();
      paint(c, L.primary, -48, -26, 1.4);
    } else {
      dome(c, DARK_STEEL, 0);
      line(c, shade(L.trim, 0), 1.3, [-10, -36.4, 0, -40, 10, -36.8]);
    }
    return;
  }

  if (L.head === 'greathelm') {
    rr(c, -10, -47, 20, 20.5, 7);
    paint(c, L.primary, -47, -27, 1.6);
    rr(c, -3, -38, 13, 4, 1.4);
    c.fillStyle = '#0d0a14';
    c.fill();
    glowEyes(c, L);
    line(c, shade(L.trim, 0), 1.6, [3.6, -46.6, 3.6, -38.6]);
    line(c, shade(L.trim, 0), 1.4, [-9.4, -39.8, 9.6, -39.8]);
    for (const x of [3, 6]) line(c, 'rgba(10,8,16,0.7)', 1, [x, -32.5, x, -29.5]);
    if (L.tusks) {
      poly(c, [-1, -29, 0, -35, 2.4, -29]);
      paint(c, BONE, -35, -28, 0.8);
      poly(c, [7, -29, 9.6, -35, 10, -29]);
      paint(c, BONE, -35, -28, 0.8);
    } else {
      // Penacho
      c.beginPath();
      c.moveTo(3, -46);
      c.quadraticCurveTo(-2, -57, -13, -52);
      c.quadraticCurveTo(-18 - sway, -46, -16 - sway, -39);
      c.quadraticCurveTo(-10, -46, -3, -46);
      c.closePath();
      paint(c, L.cape ?? L.trim, -56, -40, 1.3);
    }
    return;
  }

  // Cabeça base
  const shadowed = L.head === 'hood' && !L.hair;
  ell(c, 0, -36, 9.6, 9.6);
  paint(c, L.skin, -46, -26, 1.5);
  if (shadowed) glowEyes(c, L);
  else drawFace(c, L);
  drawEars(c, L, true);

  if (L.head === 'maskhood') {
    c.beginPath();
    c.moveTo(-5, -33.4);
    c.quadraticCurveTo(3, -31.6, 9.6, -33.6);
    c.quadraticCurveTo(8, -26, 0, -26);
    c.quadraticCurveTo(-6, -27, -5, -33.4);
    c.closePath();
    paint(c, L.trim, -34, -26, 1);
  }

  switch (L.head) {
    case 'mohawk':
      c.beginPath();
      c.moveTo(5, -44);
      c.lineTo(7, -53);
      c.lineTo(1, -50);
      c.lineTo(-1, -57);
      c.lineTo(-5, -51);
      c.lineTo(-10, -54);
      c.lineTo(-10, -47);
      c.lineTo(-15, -45);
      c.lineTo(-9, -38);
      c.quadraticCurveTo(-3, -45, 5, -44);
      c.closePath();
      paint(c, L.hair, -57, -38, 1.4);
      break;
    case 'bare':
    case 'longhair':
    case 'circlet':
    case 'ponytail':
    case 'antlers':
      dome(c, L.hair, 0);
      if (L.head === 'circlet' || L.head === 'antlers') {
        line(c, shade(L.trim, -0.1), 1.8, [-9.6, -37.5, 0, -41, 9.8, -38.6]);
        glowDot(c, 4, -40.6, 1.8, L.glow);
      }
      if (L.head === 'ponytail') {
        line(c, shade(L.trim, 0), 2, [-7, -45, -9, -40]);
      }
      break;
    case 'slick':
      c.beginPath();
      c.arc(0, -36, 10.6, Math.PI - 0.1, Math.PI * 2 - 0.15);
      c.quadraticCurveTo(7, -43, 3.6, -38.5);
      c.quadraticCurveTo(-1, -44, -6, -36);
      c.closePath();
      paint(c, L.hair, -47, -34, 1.4);
      break;
    case 'bandana':
      dome(c, L.trim === 0xbef264 ? 0x9f2d20 : L.primary, 0);
      poly(c, [-9, -38, -17 - sway, -41, -15 - sway, -36, -18 - sway, -32, -9, -35]);
      paint(c, L.trim === 0xbef264 ? 0x9f2d20 : L.primary, -41, -32, 1.1);
      break;
    case 'skullcap':
      dome(c, BONE, 0, 11);
      c.fillStyle = '#2a211b';
      ell(c, 2, -42.4, 1.8, 1.5);
      c.fill();
      ell(c, 7, -42, 1.4, 1.4);
      c.fill();
      for (const [x, a] of [[-8, -0.7], [-3, -0.25], [2, 0.15]]) {
        at(c, x, -45, a, () => {
          ell(c, 0, -6, 1.9, 6);
          paint(c, L.trim, -12, 0, 0.9);
        });
      }
      break;
    case 'hornhelm':
      dome(c, L.body === 'plate' ? L.primary : DARK_STEEL, 1.4, 11);
      line(c, shade(L.trim, 0), 1.6, [-10.4, -35.6, 0, -38.4, 10.4, -36.4]);
      line(c, shade(L.trim, 0), 1.8, [4, -47, 4, -34]);
      break;
    case 'winghelm':
      dome(c, L.primary, 1, 11);
      line(c, shade(L.trim, 0), 1.8, [-10.4, -35.8, 0, -38.6, 10.4, -36.8]);
      glowDot(c, 4, -41, 2, L.glow);
      break;
    case 'leafhelm':
      dome(c, L.primary, 1, 11);
      for (const [x, a] of [[-9, -1.1], [-5, -0.6], [0, -0.1], [5, 0.4]]) {
        at(c, x, -44, a, () => {
          ell(c, 0, -4, 2.5, 5.6);
          paint(c, 0x4d9e3a, -10, 1, 1);
        });
      }
      line(c, shade(L.trim, 0), 1.5, [-10.4, -35.8, 0, -38.6, 10.4, -36.8]);
      break;
    case 'mitre':
      c.beginPath();
      c.moveTo(-10, -38);
      c.quadraticCurveTo(-11, -50, 0, -60);
      c.quadraticCurveTo(11, -50, 10, -39.5);
      c.quadraticCurveTo(0, -43, -10, -38);
      c.closePath();
      paint(c, L.primary, -60, -38, 1.5);
      line(c, shade(L.trim, 0), 1.8, [2, -56, 2.4, -43]);
      line(c, shade(L.trim, 0), 1.8, [-2.4, -50, 7, -50]);
      line(c, shade(L.trim, -0.1), 2.2, [-9.8, -39, 0, -42.4, 9.8, -40.2]);
      break;
    case 'widehat':
      ell(c, 0, -42, 17, 4.6, -0.08);
      paint(c, L.secondary, -47, -37, 1.4);
      c.beginPath();
      c.moveTo(-9, -43);
      c.quadraticCurveTo(-8, -54, 0, -54);
      c.quadraticCurveTo(8, -55, 9, -44);
      c.quadraticCurveTo(0, -41, -9, -43);
      c.closePath();
      paint(c, L.primary, -55, -42, 1.3);
      line(c, shade(L.trim, 0), 2, [-8.8, -44.6, 0, -43, 8.8, -45.4]);
      c.beginPath();
      c.moveTo(-7, -46);
      c.quadraticCurveTo(-14, -57, -20 - sway, -52);
      c.quadraticCurveTo(-14, -49, -7, -44);
      c.closePath();
      paint(c, L.trim, -56, -44, 1);
      break;
    case 'maskhood':
    case 'hood':
      c.beginPath();
      c.moveTo(9.4, -40);
      c.quadraticCurveTo(7, -48, -3, -49);
      c.quadraticCurveTo(-9, -50, -15 - sway * 0.6, -46);
      c.quadraticCurveTo(-13, -36, -9, -26);
      c.quadraticCurveTo(-5, -25, -3, -27);
      c.quadraticCurveTo(-6, -38, 1, -41.4);
      c.quadraticCurveTo(5, -42, 9.4, -40);
      c.closePath();
      paint(c, L.head === 'hood' && L.body === 'plate' ? L.secondary : L.primary, -49, -26, 1.5);
      c.beginPath();
      c.moveTo(-3.4, -28);
      c.quadraticCurveTo(-6, -38, 1, -41.2);
      c.quadraticCurveTo(5, -42, 9, -40);
      c.strokeStyle = shade(L.trim, 0);
      c.lineWidth = 1.2;
      c.stroke();
      break;
  }
}

// ==================== Nível 3: ascensão ====================

/** Mandala de luz e raios atrás do corpo. */
function drawAscendedAura(c: Ctx, glow: number, pose: Pose): void {
  const spin = pose.kind === 'attack' ? 0 : pose.t * (Math.PI / 6);
  const g = c.createRadialGradient(0, -27, 6, 0, -27, 38);
  g.addColorStop(0, rgba(0xfff1b0, 0.6));
  g.addColorStop(0.6, rgba(glow, 0.32));
  g.addColorStop(1, rgba(glow, 0));
  c.fillStyle = g;
  ell(c, 0, -27, 38, 38);
  c.fill();
  for (let i = 0; i < 12; i++) {
    at(c, 0, -27, spin + (i * Math.PI) / 6, () => {
      poly(c, [-1.8, -22, 0, i % 2 ? -32 : -38, 1.8, -22]);
      c.fillStyle = rgba(i % 2 ? glow : 0xffe27a, 0.8);
      c.fill();
    });
  }
  c.beginPath();
  c.arc(0, -27, 26, 0, Math.PI * 2);
  c.strokeStyle = rgba(0xffe27a, 0.85);
  c.lineWidth = 1.6;
  c.stroke();
}

/** Coroa flutuante, sinal do nível máximo. */
function drawAscendedCrown(c: Ctx, defId: string, pose: Pose): void {
  const look = getLook(defId, 3);
  const y = (defId === 'ele_stone' ? -62 : defId === 'drc_whelp' ? -58 : -66) * (look.height ?? 1);
  at(c, 1, y + Math.sin(pose.t * Math.PI * 2) * 0.8, 0, () => {
    glowDot(c, 0, -1, 7, 0xffd84a);
    poly(c, [-7, 3, -8, -4, -3.6, -1, 0, -7, 3.6, -1, 8, -4, 7, 3]);
    paint(c, 0xffd84a, -7, 3, 1.1);
    glowDot(c, 0, -0.5, 1.4, look.glow);
  });
}

// ==================== Insígnias de nível 2 ====================

/** Adornos atrás do corpo: silhueta própria de cada raça evoluída. */
function drawRegaliaBack(c: Ctx, L: Look, flap: number): void {
  if (!L.regalia) return;
  const halo = c.createRadialGradient(0, -26, 4, 0, -26, 34);
  halo.addColorStop(0, rgba(L.glow, 0.5));
  halo.addColorStop(1, rgba(L.glow, 0));
  c.fillStyle = halo;
  ell(c, 0, -26, 34, 34);
  c.fill();

  switch (L.regalia) {
    case 'vampires':
      // Asas de morcego
      for (const s of [-1, 1]) {
        at(c, s * 5, -25, s * flap, () => {
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(s * 9, -20, s * 26, -21);
          c.quadraticCurveTo(s * 32, -9, s * 30, 5);
          c.quadraticCurveTo(s * 25, -3, s * 21, 6);
          c.quadraticCurveTo(s * 16, -1, s * 11, 8);
          c.quadraticCurveTo(s * 7, 2, 0, 7);
          c.closePath();
          paint(c, 0x7a1030, -21, 8, 1.4);
          for (const [x, y] of [[29, 4], [21, 5], [11, 7]]) line(c, 'rgba(20,4,10,0.6)', 1.1, [s * 10, -14, s * x, y]);
          line(c, shade(L.trim, -0.1), 1.6, [0, 0, s * 10, -14, s * 26, -21]);
        });
      }
      break;
    case 'elves':
      // Asas translúcidas de luz estelar
      for (const s of [-1, 1]) {
        for (const [a, len, w] of [[-0.95, 30, 8], [-0.25, 24, 7], [0.4, 17, 5.5]]) {
          at(c, s * 4, -23, s * (Math.PI / 2 + a + flap), () => {
            const g = c.createLinearGradient(0, 0, 0, -len);
            g.addColorStop(0, rgba(L.glow, 0.75));
            g.addColorStop(1, 'rgba(255,255,255,0.55)');
            c.beginPath();
            c.moveTo(0, 0);
            c.quadraticCurveTo(w, -len * 0.6, 0, -len);
            c.quadraticCurveTo(-w, -len * 0.6, 0, 0);
            c.fillStyle = g;
            c.fill();
            c.strokeStyle = rgba(L.glow, 0.95);
            c.lineWidth = 1;
            c.stroke();
          });
        }
      }
      break;
    case 'paladins':
      // Asas emplumadas e auréola
      for (const s of [-1, 1]) {
        for (let i = 4; i >= 0; i--) {
          at(c, s * 5, -25, s * (0.75 + i * 0.3 + flap), () => {
            ell(c, 0, -15 + i * 0.8, 3.8, 14 - i * 1.4);
            paint(c, i % 2 ? 0xfff0bf : 0xffffff, -30, 0, 1.1);
          });
        }
      }
      break;
    case 'undead':
      // Chamas-fantasma e costelas erguidas nas costas
      for (const s of [-1, 1]) {
        for (const [a, len] of [[0.55, 26], [1.05, 23], [1.55, 18]]) {
          at(c, s * 4, -22, s * (a + flap * 0.4), () => {
            line(c, shade(BONE, -0.7), 4, [0, 0, s * 3, -len * 0.6, 0, -len]);
            line(c, shade(BONE, 0.1), 2, [0, 0, s * 3, -len * 0.6, 0, -len]);
            glowDot(c, 0, -len - 2, 2.6, L.glow);
          });
        }
      }
      break;
    case 'dwarves':
      // Engrenagem e chaminés da forja
      at(c, 0, -27, flap * 2, () => {
        for (let i = 0; i < 10; i++) {
          at(c, 0, 0, (i * Math.PI) / 5, () => {
            rr(c, -3.4, -25, 6.8, 8, 1.4);
            paint(c, 0xb98a3a, -25, -17, 1.2);
          });
        }
        ell(c, 0, 0, 19, 19);
        paint(c, 0xc9962e, -19, 19, 1.6);
        ell(c, 0, 0, 13.5, 13.5);
        paint(c, 0x57534e, -13, 13, 1.2);
      });
      for (const s of [-1, 1]) {
        rr(c, s * 16 - 3, -46, 6, 20, 1.5);
        paint(c, DARK_STEEL, -46, -26, 1.2);
        glowDot(c, s * 16, -47, 3, L.glow);
      }
      break;
    case 'draconians':
      drawWings(c, 'bat', 0xc2410c, 1.12, flap);
      for (const y of [-34, -27, -20]) {
        poly(c, [-10, y - 3, -19, y - 5, -10, y + 4]);
        paint(c, 0xffc24a, y - 5, y + 4, 1);
      }
      break;
    case 'demons':
      drawWings(c, 'bat', 0x2a0a12, 1.2, flap);
      for (const s of [-1, 1]) for (const [x, y] of [[20, -46], [29, -34]]) glowDot(c, s * x, y - flap * 10, 2.6, 0xff4a1a);
      break;
    case 'elementals':
      // Fragmentos dos quatro elementos em órbita
      [0xff6a1a, 0x9be8ff, 0xc4a5ff, 0xd6a45a].forEach((col, i) => {
        const a = (i * Math.PI) / 2 + 0.6 + flap * 3;
        const x = Math.cos(a) * 27;
        const y = -26 + Math.sin(a) * 23;
        glowDot(c, x, y, 5, col);
        poly(c, [x, y - 7, x + 4, y, x, y + 7, x - 4, y]);
        paint(c, col, y - 7, y + 7, 1);
      });
      break;
    case 'beasts':
      // Juba espinhosa e garras espirituais
      for (let i = 0; i < 9; i++) {
        at(c, -2, -30, -2.3 + i * 0.5 + flap * 0.5, () => {
          poly(c, [-4, -8, 0, -27 - (i % 2) * 5, 4, -8]);
          paint(c, i % 2 ? L.primary : L.hair, -30, -8, 1.1);
        });
      }
      for (const s of [-1, 1]) for (const d of [0, 5, 10]) line(c, rgba(L.glow, 0.7), 1.8, [s * (20 + d), -40 + d, s * (24 + d), -22 + d * 1.4]);
      break;
    case 'darkelves':
      // Patas de aranha
      for (const s of [-1, 1]) {
        for (const [a, len] of [[-0.75, 27], [-0.2, 30], [0.4, 27]]) {
          const kx = s * Math.cos(a) * len * 0.62;
          const ky = -26 + Math.sin(a) * len * 0.8 - 8 - flap * 12;
          const tx = s * (Math.cos(a) * len + 5);
          const ty = ky + 21;
          line(c, '#0a0612', 5, [s * 4, -24, kx, ky, tx, ty]);
          line(c, shade(0x5b3a8c, 0), 2.8, [s * 4, -24, kx, ky, tx, ty]);
          glowDot(c, kx, ky, 1.8, L.glow);
        }
      }
      break;
    case 'celestials':
      drawWings(c, 'feather', 0xfff4cf, 1.25, flap);
      break;
    case 'orcs':
      // Presas de besta e estandartes de guerra nas costas
      for (const s of [-1, 1]) {
        for (const [a, len] of [[0.5, 30], [1.0, 26], [1.5, 20]]) {
          at(c, s * 5, -22, s * (a + flap * 0.3), () => {
            c.beginPath();
            c.moveTo(-3, 0);
            c.quadraticCurveTo(-s * 6, -len * 0.6, s * 3, -len);
            c.quadraticCurveTo(s * 1, -len * 0.5, 3.4, 0);
            c.closePath();
            paint(c, BONE, -len, 0, 1.3);
            line(c, rgba(L.glow, 0.9), 1.6, [-2, -5, 2.4, -5]);
          });
        }
      }
      break;
  }
}

/** Adornos à frente: auréola, pintura de guerra ou gema na testa. */
function drawRegaliaFront(c: Ctx, L: Look): void {
  if (!L.regalia) return;
  if (L.regalia === 'paladins') {
    const y = L.head === 'mitre' ? -64 : -56;
    for (const [col, lw] of [[rgba(L.glow, 0.45), 5], ['#fff6c2', 1.8]] as const) {
      c.beginPath();
      c.ellipse(0, y, 10, 3, -0.06, 0, Math.PI * 2);
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.stroke();
    }
  } else if (L.regalia === 'orcs') {
    if (L.head !== 'maskhood') {
      line(c, rgba(0xe11d1d, 0.9), 1.6, [-3.4, -33, 0, -31.4]);
      line(c, rgba(0xe11d1d, 0.9), 1.6, [-4, -30.6, -0.6, -29.4]);
    }
  } else if (L.regalia === 'celestials') {
    for (const [r, lw] of [[13, 2.4], [17, 1.2]]) {
      c.beginPath();
      c.ellipse(0, -55, r, r * 0.3, -0.05, 0, Math.PI * 2);
      c.strokeStyle = rgba(0xfff0a8, 0.95);
      c.lineWidth = lw;
      c.stroke();
    }
    glowDot(c, 0, -60, 2.4, 0xffffff);
  } else if (L.regalia === 'elves') {
    for (const [x, y] of [[-14, -46], [16, -50], [-18, -30]]) glowDot(c, x, y, 1.5, L.glow);
  }
}

// ==================== Poses ====================

interface Rig {
  bob: number;
  lean: number;
  legA: number;
  legB: number;
  liftA: number;
  liftB: number;
  frontArm: number;
  frontWeapon: number;
  backArm: number;
  backWeapon: number;
  sway: number;
  pull: number;
  shift: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function buildRig(L: Look, pose: Pose): Rig {
  const phase = pose.t * Math.PI * 2;
  const rig: Rig = {
    bob: 0, lean: 0, legA: -3, legB: 3, liftA: 0, liftB: 0,
    frontArm: 0.75, frontWeapon: 0.25, backArm: 0.55, backWeapon: 0.35,
    sway: 0, pull: 0, shift: 0,
  };
  const upright = ['staff', 'skullstaff', 'leafstaff', 'sunstaff', 'banner'].includes(L.weapon);
  const shooter = L.weapon === 'bow' || L.weapon === 'crossbow';
  if (upright) {
    rig.frontArm = 1.05;
    rig.frontWeapon = 0.05;
  } else if (shooter) {
    rig.frontArm = 1.25;
    rig.frontWeapon = 0.15;
  } else if (L.weapon === 'cannon') {
    rig.frontArm = 1.3;
    rig.frontWeapon = 0;
  } else if (L.weapon === 'orb') {
    rig.frontArm = 1.2;
    rig.frontWeapon = 0;
  }

  if (pose.kind === 'idle') {
    rig.bob = Math.sin(phase) * 0.9;
    rig.sway = Math.sin(phase + 0.8) * 1.1;
    rig.frontArm += Math.sin(phase) * 0.06;
  } else if (pose.kind === 'walk') {
    const s = Math.sin(phase);
    rig.legA = -2 + s * 6;
    rig.legB = 2 - s * 6;
    rig.liftA = Math.max(0, Math.cos(phase)) * 4;
    rig.liftB = Math.max(0, -Math.cos(phase)) * 4;
    rig.bob = -Math.abs(Math.cos(phase)) * 1.8;
    rig.lean = 0.07;
    rig.sway = 3 + s * 1.5;
    rig.frontArm += s * 0.18;
    rig.backArm -= s * 0.35;
  } else {
    const t = pose.t;
    const swing = t < 0.33 ? 0 : (t - 0.33) / 0.67;
    rig.legA = -5;
    rig.legB = 5;
    rig.sway = 2 + swing * 3;
    if (upright || L.weapon === 'orb') {
      rig.frontArm = lerp(1.5, 2.1, Math.sin(t * Math.PI));
      rig.frontWeapon = lerp(-0.1, 0.35, swing);
      rig.backArm = lerp(1.2, 2.2, Math.sin(t * Math.PI));
      rig.bob = -Math.sin(t * Math.PI) * 2.5;
      rig.pull = Math.sin(t * Math.PI);
    } else if (shooter) {
      rig.frontArm = 1.5;
      rig.frontWeapon = 0;
      rig.backArm = 1.2;
      rig.pull = t < 0.5 ? 1 : 0;
      rig.lean = t < 0.5 ? -0.05 : 0.05;
      rig.shift = t < 0.5 ? 0 : -2;
    } else {
      if (L.weapon === 'cannon') {
        rig.frontArm = 1.35;
        rig.frontWeapon = 0;
        rig.pull = 1 - t;
        rig.shift = t < 0.4 ? -4 : -1;
        return rig;
      }
      rig.frontArm = t < 0.2 ? 2.7 : lerp(2.3, 0.7, swing);
      rig.frontWeapon = t < 0.2 ? -0.75 : lerp(0.5, 2.0, swing);
      rig.backArm = lerp(0.2, 1.7, swing);
      rig.backWeapon = lerp(-0.2, 1.7, swing);
      rig.lean = t < 0.2 ? -0.12 : 0.16;
      rig.shift = t < 0.2 ? -2 : 3;
    }
  }
  return rig;
}

/** Rastro luminoso do golpe corpo a corpo. */
function drawSwoosh(c: Ctx, color: number, t: number, r: number): void {
  if (t < 0.3 || t > 0.8) return;
  const end = t < 0.5 ? 0.1 : 0.75;
  c.save();
  c.translate(4, -21);
  c.beginPath();
  c.arc(0, 0, r, -Math.PI * 0.55, end);
  c.arc(-3, 2, r * 0.62, end, -Math.PI * 0.45, true);
  c.closePath();
  const g = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.8, rgba(color, 0.55));
  g.addColorStop(1, 'rgba(255,255,255,0.9)');
  c.fillStyle = g;
  c.fill();
  c.restore();
}

function drawHumanoid(c: Ctx, L: Look, pose: Pose): void {
  const rig = buildRig(L, pose);
  const b = L.bulk ?? 1;
  c.translate(rig.shift, 0);
  if (L.height) c.scale(1.06, L.height);

  c.save();
  c.translate(0, rig.bob);
  c.rotate(rig.lean);
  drawRegaliaBack(c, L, rig.sway * 0.05);
  if (L.wings) drawWings(c, L.wings.kind, L.wings.color, L.regalia ? 1.18 : 0.92, rig.sway * 0.06);
  drawCape(c, L, rig.sway);
  c.restore();

  if (L.body === 'element') {
    // Elementais flutuam: a base do corpo é desenhada junto do tronco
  } else if (L.body !== 'robe') {
    drawLeg(c, -3.6 * b, rig.liftA, rig.legA * 0.6, L);
    drawLeg(c, 3.6 * b, rig.liftB, rig.legB * 0.6, L);
  } else {
    // Pontas dos pés sob o manto
    drawLeg(c, -3, rig.liftA * 0.4, rig.legA * 0.5, L);
    drawLeg(c, 3, rig.liftB * 0.4, rig.legB * 0.5, L);
  }

  c.translate(0, rig.bob);
  c.rotate(rig.lean);

  // Mão de trás: arma quando há escudo ou par de armas; senão, braço livre
  const melee = !['cannon', 'wrench', 'tankard', 'none', 'bow', 'crossbow', 'staff', 'skullstaff', 'leafstaff', 'sunstaff', 'orb', 'banner'].includes(L.weapon);
  const swingT = pose.kind === 'attack' ? pose.t : 0;
  if (L.shield) {
    const arm = pose.kind === 'attack' ? rig.frontArm : -0.5;
    const back = drawArm(c, -7.5 * b, -23, arm, L);
    at(c, back.x, back.y, pose.kind === 'attack' ? rig.frontWeapon : -0.3, () => drawWeapon(c, L.weapon, L, 0));
  } else {
    const back = drawArm(c, -7.5 * b, -23, L.dual ? -rig.backArm * (pose.kind === 'attack' ? -1 : 1) : rig.backArm * 0.4, L);
    if (L.dual || L.weapon === 'drum') {
      at(c, back.x, back.y, pose.kind === 'attack' ? rig.backWeapon : -rig.backWeapon, () =>
        drawWeapon(c, L.weapon, L, 0)
      );
    }
  }

  drawTorso(c, L, b, rig.sway);
  drawPauldron(c, -8.4 * b, L, b);
  drawHead(c, L, rig.sway);
  drawRegaliaFront(c, L);

  if (L.weapon === 'drum') {
    // Tambor de guerra pendurado na cintura
    rr(c, -5, -17, 17, 12, 4);
    paint(c, 0x9a3412, -17, -5, 1.4);
    ell(c, 3.5, -17, 8.5, 3);
    paint(c, BONE, -20, -14, 1.2);
    for (const x of [-2, 3.5, 9]) line(c, shade(L.trim, 0), 1, [x, -13.4, x + 2, -6]);
  }

  if (L.shield) {
    const push = pose.kind === 'attack' ? 0 : 2;
    drawArm(c, 7 * b, -23, 0.8, L);
    at(c, 9.5 * b + push, -15, 0.04, () => drawShield(c, L));
  } else {
    const front = drawArm(c, 7.5 * b, -23, rig.frontArm, L);
    at(c, front.x, front.y, rig.frontWeapon, () => drawWeapon(c, L.weapon, L, rig.pull));
  }
  drawPauldron(c, 8.4 * b, L, b);
  if (melee) drawSwoosh(c, L.glow, swingT, L.weapon === 'greatsword' || L.weapon === 'greataxe' ? 36 : 28);
}

// ==================== Criaturas especiais ====================

function drawGolem(c: Ctx, pose: Pose, ROCK = 0x3f4c60, GLOW = 0x38bdf8): void {
  const phase = pose.t * Math.PI * 2;
  const walk = pose.kind === 'walk' ? Math.sin(phase) : 0;
  const atk = pose.kind === 'attack' ? Math.sin(Math.min(1, pose.t * 1.2) * Math.PI) : 0;
  const breathe = pose.kind === 'idle' ? Math.sin(phase) * 0.8 : -Math.abs(walk);
  const boulder = (pts: number[], top: number, bottom: number) => {
    poly(c, pts);
    paint(c, ROCK, top, bottom, 1.6);
  };
  const arm = (x: number, dir: number, raise: number) =>
    at(c, x, -29, dir * raise, () => {
      boulder([-5, -4, 5, -5, 6, 8, -4, 9], -5, 9);
      boulder([-7, 9, 6, 8, 9, 19, 2, 25, -8, 21], 8, 25);
      line(c, rgba(GLOW, 0.9), 1.3, [-3, 13, 1, 16, 0, 21]);
    });

  arm(-15, 1, 0.25 + walk * 0.25 - atk * 1.2);
  boulder([-11 + walk * 3, -14, -2 + walk * 3, -14, -1 + walk * 4, 0, -13 + walk * 4, 0], -14, 0);
  boulder([2 - walk * 3, -14, 11 - walk * 3, -14, 13 - walk * 4, 0, 1 - walk * 4, 0], -14, 0);
  c.translate(atk * 3, breathe);
  boulder([-16, -32, -6, -39, 8, -38, 17, -31, 13, -15, 3, -10, -10, -13], -39, -10);
  // Núcleo e fissuras
  line(c, rgba(GLOW, 0.95), 1.6, [-9, -30, -4, -26, 0, -25, 6, -30]);
  line(c, rgba(GLOW, 0.95), 1.6, [1, -24, 3, -17, 8, -14]);
  glowDot(c, 1, -25, 4.6, GLOW);
  boulder([-6, -37, -7, -46, 1, -50, 10, -46, 10, -38, 3, -35], -50, -35);
  line(c, '#0b1220', 3.4, [0, -42.5, 8.5, -42.5]);
  glowDot(c, 1.6, -42.5, 1.9, GLOW);
  glowDot(c, 7, -42.5, 1.9, GLOW);
  // Cristais nas costas
  for (const [x, y, a, s] of [[-13, -34, -0.6, 1], [-8, -38, -0.25, 1.3], [12, -34, 0.6, 0.9]]) {
    at(c, x, y, a, () => {
      poly(c, [-2.6 * s, 0, -2 * s, -8 * s, 0, -12 * s, 2.4 * s, -7 * s, 2.6 * s, 0]);
      paint(c, GLOW, -12 * s, 0, 1);
    });
  }
  arm(16, -1, 0.2 - walk * 0.25 + atk * 1.9);
}

/** Gárgula de pedra em voo; as asas batem em todas as poses. */
function drawGargoyle(c: Ctx, pose: Pose): void {
  const phase = pose.t * Math.PI * 2;
  const flap = Math.sin(phase) * 0.55;
  const STONE = 0x64748b;
  const WING = 0x3b4256;
  const EYE = 0xf472b6;
  c.translate(0, -Math.sin(phase) * 2.4);

  const wing = (s: number) =>
    at(c, s * 5, -30, s * (flap - 0.1), () => {
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(s * 13, -20, s * 31, -17);
      c.quadraticCurveTo(s * 34, -5, s * 31, 8);
      c.quadraticCurveTo(s * 26, 0, s * 21, 8);
      c.quadraticCurveTo(s * 15, 0, s * 10, 10);
      c.quadraticCurveTo(s * 6, 4, 0, 9);
      c.closePath();
      paint(c, WING, -20, 9, 1.4);
      for (const [x, y] of [[30, 6], [20, 6], [10, 8]]) line(c, 'rgba(10,12,20,0.6)', 1.1, [s * 11, -13, s * x, y]);
      line(c, shade(STONE, 0.15), 2, [0, 0, s * 11, -13, s * 31, -17]);
    });
  wing(-1);
  wing(1);

  // Cauda e pernas recolhidas
  line(c, shade(STONE, -0.6), 5, [-4, -16, -13, -9, -19, -13]);
  line(c, shade(STONE, 0), 3, [-4, -16, -13, -9, -19, -13]);
  poly(c, [-18, -16, -25, -15, -19, -10]);
  paint(c, EYE, -16, -10, 0.9);
  for (const x of [-4, 4]) {
    line(c, shade(STONE, -0.6), 6, [x, -17, x - 4, -9, x + 1, -5]);
    line(c, shade(STONE, 0), 4, [x, -17, x - 4, -9, x + 1, -5]);
    line(c, shade(BONE, 0), 1.4, [x + 1, -5, x + 4, -3]);
  }

  // Tronco
  c.beginPath();
  c.moveTo(-9, -33);
  c.quadraticCurveTo(0, -38, 9, -33);
  c.quadraticCurveTo(9, -22, 5, -14);
  c.lineTo(-5, -14);
  c.quadraticCurveTo(-9, -22, -9, -33);
  c.closePath();
  paint(c, STONE, -37, -14, 1.5);
  line(c, rgba(EYE, 0.85), 1.3, [-3, -30, 1, -26, -1, -20]);

  // Garras à frente
  for (const y of [-29, -25]) {
    line(c, shade(STONE, -0.6), 5, [6, y, 15, y + 4]);
    line(c, shade(STONE, 0.05), 3.2, [6, y, 15, y + 4]);
    for (const d of [-2, 0, 2]) line(c, shade(BONE, 0), 1.2, [16, y + 4 + d, 20, y + 5 + d * 1.5]);
  }

  // Cabeça chifruda
  for (const [x, dir] of [[-4, -1], [4, 1]]) {
    poly(c, [x - 2, -44, x + dir * 6, -55, x + 2.4, -45]);
    paint(c, BONE, -55, -44, 1.1);
  }
  ell(c, 1, -41, 8, 7);
  paint(c, STONE, -48, -34, 1.5);
  poly(c, [6, -42, 14, -38, 6, -35]);
  paint(c, STONE, -42, -35, 1.1);
  line(c, shade(STONE, -0.7), 1.6, [0, -45, 7, -43]);
  glowDot(c, 4, -42, 2, EYE);
}

const MALAKOR = { SCALE: 0xa3201c, BELLY: 0xe0a94a, HORN: 0xf0dcb0, ARMOR: 0x33202a, GOLD: 0xfbbf24, WING: 0x6b1016 };
const ANCESTRAL_DRAGON: typeof MALAKOR = {
  SCALE: 0x14807a, BELLY: 0xe8dcae, HORN: 0xfff3cf, ARMOR: 0x1c3a4a, GOLD: 0x8bffe9, WING: 0x0b4a58,
};

function drawDragonLord(c: Ctx, pose: Pose, { SCALE, BELLY, HORN, ARMOR, GOLD, WING } = MALAKOR): void {
  const phase = pose.t * Math.PI * 2;
  const walk = pose.kind === 'walk' ? Math.sin(phase) : 0;
  const t = pose.kind === 'attack' ? pose.t : 0;
  const attacking = pose.kind === 'attack';
  const flap = attacking ? -0.25 + t * 0.4 : Math.sin(phase) * 0.12;

  // Asas
  for (const s of [-1, 1]) {
    at(c, s * 7, -36, s * flap, () => {
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(s * 16, -26, s * 34, -28);
      c.quadraticCurveTo(s * 38, -12, s * 37, 6);
      c.quadraticCurveTo(s * 30, -3, s * 26, 6);
      c.quadraticCurveTo(s * 20, -3, s * 15, 10);
      c.quadraticCurveTo(s * 10, 2, 0, 12);
      c.closePath();
      paint(c, WING, -28, 10, 1.6);
      for (const [x, y] of [[37, 5], [26, 5], [15, 9]]) {
        line(c, shade(SCALE, -0.2), 1.8, [s * 12, -17, s * x, y]);
      }
      line(c, shade(SCALE, -0.75), 4.6, [0, 0, s * 13, -18, s * 34, -28]);
      line(c, shade(SCALE, 0.15), 2.6, [0, 0, s * 13, -18, s * 34, -28]);
      poly(c, [s * 32, -27, s * 36, -35, s * 37, -26]);
      paint(c, HORN, -35, -26, 1);
    });
  }

  // Cauda
  c.beginPath();
  c.moveTo(-6, -14);
  c.quadraticCurveTo(-22, -8, -28, -4 - walk * 2);
  c.quadraticCurveTo(-32, -3, -34, -10 - walk * 3);
  c.quadraticCurveTo(-28, -10, -24, -13);
  c.quadraticCurveTo(-14, -20, -5, -22);
  c.closePath();
  paint(c, SCALE, -22, -2, 1.5);
  poly(c, [-31, -8 - walk * 3, -40, -14 - walk * 3, -33, -16 - walk * 3]);
  paint(c, GOLD, -16, -7, 1);

  // Pernas
  for (const [x, s] of [[-7, 1], [7, -1]]) {
    const fx = x + s * walk * 5;
    const fy = -Math.max(0, s * Math.cos(phase) * (pose.kind === 'walk' ? 4 : 0));
    line(c, shade(ARMOR, -0.7), 13, [x, -16, fx, fy - 5]);
    line(c, shade(ARMOR, 0.1), 9.6, [x, -16, fx, fy - 5]);
    line(c, shade(GOLD, -0.1), 1.8, [fx - 4.6, fy - 9, fx + 4.6, fy - 9]);
    poly(c, [fx - 6, fy, fx - 5, fy - 6, fx + 5, fy - 6, fx + 10, fy]);
    paint(c, SCALE, fy - 6, fy, 1.3);
    for (const d of [2, 6]) line(c, shade(HORN, 0), 1.6, [fx + d, fy - 1.4, fx + d + 3, fy - 0.4]);
  }

  c.translate(attacking ? (t < 0.2 ? -3 : 4) : 0, pose.kind === 'idle' ? Math.sin(phase) : -Math.abs(walk) * 1.5);

  // Braço de trás com garras
  line(c, shade(SCALE, -0.75), 10, [-14, -34, -20, -24, -15, -17]);
  line(c, shade(SCALE, 0), 7, [-14, -34, -20, -24, -15, -17]);
  for (const d of [-2, 1, 4]) line(c, shade(HORN, 0), 1.8, [-15 + d, -16, -14 + d * 1.4, -11]);

  // Tronco
  c.beginPath();
  c.moveTo(-15, -38);
  c.quadraticCurveTo(0, -45, 15, -38);
  c.quadraticCurveTo(15, -22, 9, -13);
  c.lineTo(-9, -13);
  c.quadraticCurveTo(-15, -22, -15, -38);
  c.closePath();
  paint(c, ARMOR, -43, -12, 1.7);
  poly(c, [-4, -39, 9, -39, 7, -14, -1, -14]);
  paint(c, BELLY, -40, -13, 1);
  for (let y = -35; y < -15; y += 4.4) line(c, shade(BELLY, -0.45), 1, [-3, y, 7.8, y]);
  line(c, shade(GOLD, 0), 2, [-14, -37, -4, -30, -2, -14]);
  line(c, shade(GOLD, 0), 2, [14, -37, 9, -30, 7, -14]);
  glowDot(c, 3, -31, 4.4, 0xff7a1a);
  for (const x of [-6, 0, 6]) {
    rr(c, x - 3.4, -15, 6.8, 9, 2);
    paint(c, ARMOR, -15, -6, 1.1);
  }
  line(c, shade(GOLD, -0.1), 3, [-9.6, -14.6, 9.6, -14.6]);

  // Ombreiras com espinhos
  for (const s of [-1, 1]) {
    poly(c, [s * 12, -42, s * 22, -52, s * 19, -40]);
    paint(c, HORN, -52, -40, 1.1);
    ell(c, s * 15, -38, 7.4, 6);
    paint(c, ARMOR, -44, -32, 1.4);
    c.beginPath();
    c.ellipse(s * 15, -37.6, 6, 4.6, 0, 0.2, Math.PI - 0.2);
    c.strokeStyle = shade(GOLD, 0);
    c.lineWidth = 1.6;
    c.stroke();
  }

  // Chifres, cabeça e focinho
  for (const [x, dir] of [[-6, -1], [4, 1]]) {
    c.beginPath();
    c.moveTo(x - 3, -56);
    c.quadraticCurveTo(x + dir * 9, -62, x + dir * 8, -74);
    c.quadraticCurveTo(x + dir * 16, -62, x + 4 + dir, -53);
    c.closePath();
    paint(c, HORN, -74, -53, 1.4);
  }
  c.beginPath();
  c.moveTo(-11, -46);
  c.quadraticCurveTo(-12, -60, 0, -60);
  c.quadraticCurveTo(8, -60, 11, -54);
  c.quadraticCurveTo(20, -53, 21, -47);
  c.quadraticCurveTo(20, -42, 10, -41);
  c.quadraticCurveTo(-6, -38, -11, -46);
  c.closePath();
  paint(c, SCALE, -60, -40, 1.7);
  line(c, shade(SCALE, -0.7), 1.3, [20, -46, 12, -45, 6, -46.5]);
  c.fillStyle = shade(HORN, 0.3);
  for (const x of [10, 14, 18]) {
    poly(c, [x - 1.2, -45.6, x, -42.4, x + 1.2, -45.6]);
    c.fill();
  }
  ell(c, 18.6, -50, 1, 0.8);
  c.fillStyle = '#2a0505';
  c.fill();
  glowDot(c, 5.4, -52, 2.6, 0xfff04a);
  line(c, shade(SCALE, -0.75), 2, [1, -56, 9, -53.6]);
  for (const [x, y] of [[-9, -57], [-12, -51], [-12, -45]]) {
    poly(c, [x + 2, y - 2, x - 6, y - 2, x + 2, y + 3]);
    paint(c, GOLD, y - 3, y + 3, 0.9);
  }
  if (attacking && t > 0.3) {
    glowDot(c, 24, -45, 6, 0xff7a1a);
  }

  // Braço da frente e espada flamejante
  const arm = attacking ? (t < 0.2 ? 2.7 : lerp(2.2, 0.8, (t - 0.33) / 0.67)) : 0.8 + walk * 0.12;
  const hx = 15 + Math.sin(arm) * 14;
  const hy = -34 + Math.cos(arm) * 14;
  const wrot = attacking ? (t < 0.2 ? -0.7 : lerp(0.5, 1.9, (t - 0.33) / 0.67)) : 0.35;
  at(c, hx, hy, wrot, () => {
    const g = c.createLinearGradient(0, -46, 0, 0);
    g.addColorStop(0, 'rgba(255,120,20,0)');
    g.addColorStop(0.5, 'rgba(255,140,30,0.5)');
    g.addColorStop(1, 'rgba(255,90,10,0.1)');
    c.fillStyle = g;
    ell(c, 0, -24, 9, 26);
    c.fill();
    poly(c, [-4, -4, -5, -34, 0, -44, 5, -34, 4, -4]);
    paint(c, 0x4a1d1d, -44, -4, 1.4);
    line(c, '#ffb13d', 2.4, [0, -7, 0, -36]);
    line(c, '#fff2b0', 1, [0, -9, 0, -34]);
    rr(c, -9, -5.5, 18, 4, 1.6);
    paint(c, GOLD, -6, -1, 1.1);
    line(c, shade(ARMOR, 0), 3.4, [0, -1, 0, 8]);
  });
  line(c, shade(SCALE, -0.75), 10, [15, -34, hx, hy]);
  line(c, shade(SCALE, 0.05), 7, [15, -34, hx, hy]);
  ell(c, hx, hy, 4.6, 4.6);
  paint(c, ARMOR, hy - 4, hy + 4, 1.2);
  if (attacking) drawSwoosh(c, 0xff7a1a, t, 56);
}

// ==================== API ====================

export interface SheetSpec {
  /** lado do quadro em unidades de desenho */
  frame: number;
  /** posição dos pés dentro do quadro (0..1) */
  footX: number;
  footY: number;
  /** pixels de textura por unidade de desenho */
  res: number;
}

const HUMANOID_SHEET: SheetSpec = { frame: 92, footX: 0.46, footY: 0.82, res: 2 };
/** Raças aladas precisam de um quadro mais largo para as asas abertas. */
const WINGED_SHEET: SheetSpec = { frame: 112, footX: 0.5, footY: 0.8, res: 2 };
const LARGE_SHEET: SheetSpec = { frame: 92, footX: 0.46, footY: 0.82, res: 2.6 };
const LARGE_ENEMIES = ['obsidian_golem', 'armored_ogre', 'warlord_grukk', 'siege_colossus', 'lich_veyra', 'gua_golem'];
const WINGED_BOSSES = ['boss_azgaroth', 'boss_ignar', 'boss_nihil'];
const BOSS_SHEET: SheetSpec = { frame: 136, footX: 0.44, footY: 0.86, res: 2.6 };

export function getSheetSpec(defId: string): SheetSpec {
  if (defId === 'boss_malakor' || defId === 'gua_dragon') return BOSS_SHEET;
  if (defId.startsWith('sum_')) return { ...HUMANOID_SHEET, res: 1.6 };
  if (WINGED_BOSSES.includes(defId)) return { ...WINGED_SHEET, res: 2.8 };
  if (defId === 'malakor_spawn' || defId === 'gua_spirit') return WINGED_SHEET;
  if (LARGE_ENEMIES.includes(defId)) return LARGE_SHEET;
  return isWinged(defId) ? WINGED_SHEET : HUMANOID_SHEET;
}

function isWinged(defId: string): boolean {
  return ['draconians', 'demons', 'celestials'].includes(UNIT_MAP[defId]?.race);
}

function fallbackLook(defId: string): Look {
  const unit = UNIT_MAP[defId];
  const enemy = ENEMIES[defId];
  const race = unit ? RACES[unit.race] : undefined;
  const cls: UnitClass = unit?.unitClass ?? enemy?.unitClass ?? 'dps';
  const primary = race?.primaryColor ?? enemy?.color ?? 0x64748b;
  const accent = race?.accentColor ?? enemy?.accentColor ?? 0xe2e8f0;
  const caster = cls === 'healer' || cls === 'support';
  return {
    skin: 0xe8c49a, hair: 0x292524, primary, secondary: race?.secondaryColor ?? 0x1f2937, trim: accent,
    eyes: accent, head: caster ? 'hood' : 'hornhelm', body: caster ? 'robe' : 'plate',
    weapon: caster ? 'staff' : cls === 'ranged' ? 'bow' : 'sword', glow: accent,
  };
}

/** Desenha o personagem com os pés na origem atual do contexto. */
export function drawCharacter(c: Ctx, defId: string, pose: Pose, level: UnitLevel = 1): void {
  c.save();
  if (level === 3) drawAscendedAura(c, getLook(defId, level).glow, pose);
  if (defId === 'boss_malakor') drawDragonLord(c, pose);
  else if (defId === 'gua_dragon') drawDragonLord(c, pose, ANCESTRAL_DRAGON);
  else if (defId === 'gua_golem') drawGolem(c, pose, 0x4a7a62, 0x7dffa8);
  else if (defId === 'obsidian_golem') drawGolem(c, pose);
  else if (defId === 'siege_colossus') drawGolem(c, pose, 0x5f564e, 0xff7a1a);
  else if (defId === 'malakor_spawn') drawWhelp(c, pose, 2);
  else if (defId === 'gargoyle') drawGargoyle(c, pose);
  else if (defId === 'drc_whelp') drawWhelp(c, pose, level);
  else if (defId === 'sum_bat') drawBat(c, pose);
  else if (defId === 'sum_turret') drawTurret(c, pose);
  else if (defId === 'ele_stone') drawGolem(c, pose, level > 1 ? 0x6b5a48 : 0x8a7256, level > 1 ? 0xffc24a : 0xa3e635);
  else drawHumanoid(c, getLook(defId, level), pose);
  c.restore();
  if (level === 3) drawAscendedCrown(c, defId, pose);
}

const portraitCache = new Map<string, string>();

/** Retrato (busto) do personagem como data URL, para uso em <img>. */
export function getPortraitUrl(defId: string, level: UnitLevel = 1, size = 96): string {
  const key = `${defId}:${level}:${size}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const boss = defId === 'boss_malakor' || defId === 'gua_dragon';
  const winged = defId === 'drc_whelp' || defId === 'malakor_spawn' || WINGED_BOSSES.includes(defId) || defId === 'gua_spirit' || (level > 1 && isWinged(defId));
  const view = boss ? 84 : winged ? 88 : level > 1 ? 70 : 58;
  c.scale(size / view, size / view);
  c.translate(view * (winged ? 0.5 : 0.46), boss ? 82 : winged ? 76 : level > 1 ? 69 : 61);
  drawCharacter(c, defId, POSES[0], level);
  const url = canvas.toDataURL();
  portraitCache.set(key, url);
  return url;
}
