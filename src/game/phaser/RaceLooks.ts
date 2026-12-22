import { RaceId } from '../../data/types';
import type { Look } from './CharacterArt';

const BONE = 0xe8e0cc;

/** Aparência base das tropas das raças adicionais e das criaturas invocadas. */
export const EXTRA_LOOKS: Record<string, Look> = {
  // ---------- Mortos-vivos ----------
  und_guard: { skin: BONE, hair: 0, primary: 0x55626b, secondary: 0x27323a, trim: 0x5eead4, eyes: 0x5eead4, head: 'skull', body: 'bones', weapon: 'mace', glow: 0x5eead4, shield: 'tower', bulk: 1.14 },
  und_deathknight: { skin: 0x9fb4bd, hair: 0, primary: 0x27303c, secondary: 0x11161d, trim: 0x67e8f9, eyes: 0x67e8f9, head: 'hornhelm', body: 'plate', weapon: 'greatsword', glow: 0x67e8f9, cape: 0x1e3a4a, bulk: 1.16 },
  und_mourner: { skin: BONE, hair: 0, primary: 0x3d4a3f, secondary: 0x182019, trim: 0x86efac, eyes: 0x86efac, head: 'skull', body: 'robe', weapon: 'leafstaff', glow: 0x86efac },
  und_archer: { skin: BONE, hair: 0, primary: 0x4b5563, secondary: 0x3f2f22, trim: 0x99f6e4, eyes: 0x5eead4, head: 'skull', body: 'bones', weapon: 'bow', glow: 0x5eead4 },
  und_necromancer: { skin: 0xa9b8a5, hair: 0, primary: 0x312047, secondary: 0x120a1d, trim: 0x4ade80, eyes: 0x4ade80, head: 'hood', body: 'robe', weapon: 'scythe', glow: 0x4ade80, cape: 0x1d1230 },
  und_wraith: { skin: 0xbdf3e6, hair: 0, primary: 0x2b5a5a, secondary: 0x0f2a2c, trim: 0x99f6e4, eyes: 0xd9fff5, head: 'hood', body: 'element', weapon: 'scythe', glow: 0x99f6e4 },
  // ---------- Anões ----------
  dwf_shieldbreaker: { skin: 0xe0a878, hair: 0xb4531a, primary: 0x7d8794, secondary: 0x4a3018, trim: 0xf0b030, eyes: 0x3b2412, head: 'dwarf', body: 'plate', weapon: 'axe', glow: 0xf59e0b, shield: 'tower', bulk: 1.42, height: 0.84 },
  dwf_hammer: { skin: 0xd99a68, hair: 0x3a2a1e, primary: 0xa8672a, secondary: 0x3a2412, trim: 0xffd27a, eyes: 0x2563eb, head: 'dwarf', body: 'plate', weapon: 'hammer', glow: 0xffc24a, bulk: 1.34, height: 0.84 },
  dwf_brewer: { skin: 0xf0b488, hair: 0xe8d9b8, primary: 0x4f7a3a, secondary: 0x2a401e, trim: 0xfbbf24, eyes: 0x166534, head: 'dwarf', body: 'leather', weapon: 'tankard', glow: 0xfbbf24, bulk: 1.36, height: 0.84 },
  dwf_cannoneer: { skin: 0xd99a68, hair: 0x7c2d12, primary: 0x8c2f1c, secondary: 0x33130c, trim: 0xf0b030, eyes: 0x292524, head: 'dwarf', body: 'leather', weapon: 'cannon', glow: 0xff9a3c, bulk: 1.3, height: 0.84 },
  dwf_engineer: { skin: 0xe8b080, hair: 0xd9822b, primary: 0x2f5f7a, secondary: 0x5b3a1c, trim: 0xffb13d, eyes: 0x0c4a6e, head: 'dwarf', body: 'leather', weapon: 'wrench', glow: 0xffb13d, bulk: 1.24, height: 0.84 },
  dwf_sapper: { skin: 0xc98f60, hair: 0x1c1917, primary: 0x44403c, secondary: 0x231f1c, trim: 0xff7a1a, eyes: 0xf97316, head: 'dwarf', body: 'leather', weapon: 'axe', glow: 0xff7a1a, bulk: 1.2, height: 0.84, dual: true },
  // ---------- Draconianos ----------
  drc_scaleguard: { skin: 0xa8442a, hair: 0, primary: 0x6b2a1c, secondary: 0x2e110b, trim: 0xf0b030, eyes: 0xffe14a, head: 'dragon', body: 'plate', weapon: 'sword', glow: 0xff7a1a, shield: 'kite', bulk: 1.28 },
  drc_blade: { skin: 0xc2551f, hair: 0, primary: 0x7a1f14, secondary: 0x33100a, trim: 0xffb13d, eyes: 0xfff04a, head: 'dragon', body: 'plate', weapon: 'greatsword', glow: 0xff5a1a, cape: 0x5b1a10, bulk: 1.12 },
  drc_flamepriest: { skin: 0xd9853b, hair: 0, primary: 0xf0d9a8, secondary: 0x9a3412, trim: 0xffc24a, eyes: 0xff7a1a, head: 'dragon', body: 'robe', weapon: 'sunstaff', glow: 0xffc24a },
  drc_firemage: { skin: 0x8f2f3f, hair: 0, primary: 0xb91c1c, secondary: 0x3b0a0a, trim: 0xffb13d, eyes: 0xffe14a, head: 'dragon', body: 'robe', weapon: 'orb', glow: 0xff6a1a, cape: 0x450a0a },
  drc_hunter: { skin: 0x7a3a56, hair: 0, primary: 0x3b1c2a, secondary: 0x1c0c14, trim: 0xff8a1a, eyes: 0xffb13d, head: 'dragon', body: 'leather', weapon: 'claws', glow: 0xff4a1a, dual: true, wings: { kind: 'bat', color: 0x7a2a3a } },
  // ---------- Demônios ----------
  dem_warden: { skin: 0x7f1d1d, hair: 0, primary: 0x2a1518, secondary: 0x120708, trim: 0xff5a1a, eyes: 0xffd84a, head: 'demon', body: 'plate', weapon: 'mace', glow: 0xef4444, shield: 'tower', bulk: 1.34 },
  dem_sacrificer: { skin: 0xc02a2a, hair: 0x1a0a0a, primary: 0x4a1212, secondary: 0x1f0808, trim: 0xffb13d, eyes: 0xffe14a, head: 'demon', body: 'bare', weapon: 'greataxe', glow: 0xff2d2d, bulk: 1.22 },
  dem_succubus: { skin: 0xe88aa0, hair: 0x2a0a1e, primary: 0x86123a, secondary: 0x2a0714, trim: 0xfb7185, eyes: 0xffe14a, head: 'demon', body: 'robe', weapon: 'orb', glow: 0xfb7185, wings: { kind: 'bat', color: 0x5f1030 } },
  dem_hexer: { skin: 0x9a2a3a, hair: 0, primary: 0x3b0f1a, secondary: 0x16060a, trim: 0xff4a1a, eyes: 0xff9a3c, head: 'demon', body: 'robe', weapon: 'skullstaff', glow: 0xff3b1a, cape: 0x5b1010 },
  dem_summoner: { skin: 0x6b2a7a, hair: 0, primary: 0x2a1040, secondary: 0x110618, trim: 0xff6a1a, eyes: 0xff7a1a, head: 'demon', body: 'robe', weapon: 'trident', glow: 0xff4a1a, cape: 0x3b0f1a },
  dem_bomber: { skin: 0xf0622a, hair: 0, primary: 0x5b1a0a, secondary: 0x260a04, trim: 0xffd84a, eyes: 0xfff04a, head: 'demon', body: 'bare', weapon: 'claws', glow: 0xff5a1a, dual: true, bulk: 1.08 },
  // ---------- Elementais (o golem tem desenho próprio) ----------
  ele_fire: { skin: 0xff7a1a, hair: 0, primary: 0xe03a0a, secondary: 0x7a1505, trim: 0xffd84a, eyes: 0xfff7c2, head: 'flame', body: 'element', weapon: 'none', glow: 0xffa01a, bulk: 1.12 },
  ele_water: { skin: 0x4cc3f0, hair: 0, primary: 0x1f7fc4, secondary: 0x0b3b66, trim: 0xd9f6ff, eyes: 0xffffff, head: 'water', body: 'element', weapon: 'orb', glow: 0x7fe0ff },
  ele_ice: { skin: 0xc7f0ff, hair: 0, primary: 0x7cc7ea, secondary: 0x2f6f9a, trim: 0xffffff, eyes: 0x0ea5e9, head: 'ice', body: 'element', weapon: 'staff', glow: 0x9be8ff },
  ele_storm: { skin: 0x9a86d9, hair: 0, primary: 0x4a3f8a, secondary: 0x201a4a, trim: 0xe9d5ff, eyes: 0xfff7a8, head: 'storm', body: 'element', weapon: 'none', glow: 0xc4a5ff, bulk: 1.1 },
  ele_wind: { skin: 0xc9f7e2, hair: 0, primary: 0x6fcfa8, secondary: 0x2a6b58, trim: 0xffffff, eyes: 0x0f766e, head: 'wind', body: 'element', weapon: 'sword', glow: 0xa7f3d0, dual: true, bulk: 0.94 },
  // ---------- Feras ----------
  bst_bear: { skin: 0x7a4e2c, hair: 0x4a2e18, primary: 0x5b4a2a, secondary: 0x33240f, trim: 0xd99a4a, eyes: 0x1c1207, head: 'bear', body: 'bare', weapon: 'claws', glow: 0xd99a4a, bulk: 1.5, dual: true },
  bst_werewolf: { skin: 0x6b7280, hair: 0x374151, primary: 0x7a2a2a, secondary: 0x3f3f46, trim: 0xfca5a5, eyes: 0xffc21a, head: 'wolf', body: 'bare', weapon: 'claws', glow: 0xfca5a5, bulk: 1.2, dual: true },
  bst_stag: { skin: 0xb98552, hair: 0x7a5530, primary: 0x4f7a3a, secondary: 0x2a401e, trim: 0xd9f99d, eyes: 0x1c1207, head: 'stag', body: 'robe', weapon: 'leafstaff', glow: 0x86efac },
  bst_harpy: { skin: 0xf0c9a0, hair: 0xb4531a, primary: 0x9a6a34, secondary: 0x5b3a1c, trim: 0xfde68a, eyes: 0xd97706, head: 'harpy', body: 'leather', weapon: 'bow', glow: 0xfde68a, wings: { kind: 'feather', color: 0xc98a4a } },
  bst_alpha: { skin: 0xe2e2da, hair: 0xa3a39a, primary: 0x9a5a1e, secondary: 0x4a2a10, trim: 0xfbbf24, eyes: 0x38bdf8, head: 'wolf', body: 'leather', weapon: 'banner', glow: 0xfbbf24, cape: 0x7a3f14, bulk: 1.16 },
  bst_tiger: { skin: 0xf0912e, hair: 0x2a1608, primary: 0x3b2a1c, secondary: 0x1f140c, trim: 0xfff0d0, eyes: 0x84cc16, head: 'tiger', body: 'bare', weapon: 'claws', glow: 0xffa62b, dual: true, bulk: 1.08 },
  // ---------- Elfos Negros ----------
  drk_spiderguard: { skin: 0x7a6a9a, hair: 0xf1f5f9, primary: 0x33245a, secondary: 0x150d28, trim: 0xc084fc, eyes: 0xff4d8d, head: 'winghelm', body: 'plate', weapon: 'sword', glow: 0xa855f7, ears: 'pointy', shield: 'kite', cape: 0x1f1438, bulk: 1.16 },
  drk_blade: { skin: 0x6f5f92, hair: 0xe2e8f0, primary: 0x2a2140, secondary: 0x120c1f, trim: 0xa3e635, eyes: 0xbef264, head: 'ponytail', body: 'leather', weapon: 'sword', glow: 0x84cc16, ears: 'pointy', dual: true },
  drk_priestess: { skin: 0x8573a8, hair: 0xffffff, primary: 0x4c1d95, secondary: 0x1a0a33, trim: 0xe9d5ff, eyes: 0xf0abfc, head: 'circlet', body: 'robe', weapon: 'staff', glow: 0xc084fc, ears: 'pointy', cape: 0x2a1050 },
  drk_archer: { skin: 0x75659a, hair: 0xcbd5e1, primary: 0x24402a, secondary: 0x101d13, trim: 0xa3e635, eyes: 0xa3e635, head: 'longhair', body: 'leather', weapon: 'bow', glow: 0xa3e635, ears: 'pointy', cape: 0x18261b },
  drk_witch: { skin: 0x8a78ac, hair: 0xd8b4fe, primary: 0x581c87, secondary: 0x1e0a30, trim: 0xf0abfc, eyes: 0xf0abfc, head: 'widehat', body: 'robe', weapon: 'skullstaff', glow: 0xa855f7, ears: 'pointy' },
  drk_assassin: { skin: 0x64548a, hair: 0xe2e8f0, primary: 0x1a1428, secondary: 0x0b0814, trim: 0xc026d3, eyes: 0xff4dff, head: 'maskhood', body: 'leather', weapon: 'dagger', glow: 0xc026d3, ears: 'pointy', cape: 0x120c1f, dual: true },
  // ---------- Celestiais ----------
  cel_sentinel: { skin: 0xf5dcc0, hair: 0xf5e6b8, primary: 0xf4f1e6, secondary: 0x8a94a8, trim: 0xf0c040, eyes: 0x38bdf8, head: 'greathelm', body: 'plate', weapon: 'sword', glow: 0xfff0a8, shield: 'tower', cape: 0xe8c870, bulk: 1.22 },
  cel_angel: { skin: 0xf5d6b3, hair: 0xf0c860, primary: 0xe8edf5, secondary: 0xb08a3e, trim: 0xf0c040, eyes: 0x2563eb, head: 'halo', body: 'plate', weapon: 'greatsword', glow: 0xffe27a, wings: { kind: 'feather', color: 0xffffff }, bulk: 1.08 },
  cel_archangel: { skin: 0xf0cfa6, hair: 0xffffff, primary: 0xfffaf0, secondary: 0xd9b45a, trim: 0xf0c040, eyes: 0x16a34a, head: 'halo', body: 'robe', weapon: 'sunstaff', glow: 0xbbf7d0, wings: { kind: 'feather', color: 0xf4fff6 } },
  cel_herald: { skin: 0xe0b48a, hair: 0x3f3f6b, primary: 0x3b4fb0, secondary: 0xf0e0b0, trim: 0xffe27a, eyes: 0xfacc15, head: 'halo', body: 'robe', weapon: 'orb', glow: 0xfff3b0, cape: 0xf4f1e6 },
  cel_cherub: { skin: 0xf9d9bd, hair: 0xf5b83d, primary: 0xffe9b0, secondary: 0xd98a5a, trim: 0xffffff, eyes: 0x0284c7, head: 'halo', body: 'leather', weapon: 'banner', glow: 0xfde68a, wings: { kind: 'feather', color: 0xfff4d6 }, height: 0.86 },
  cel_avenger: { skin: 0xd9a878, hair: 0xe2e8f0, primary: 0xd9a93a, secondary: 0x6b4a12, trim: 0xffffff, eyes: 0xf97316, head: 'halo', body: 'plate', weapon: 'sword', glow: 0xffe27a, wings: { kind: 'feather', color: 0xffe9a8 }, dual: true },
  // ---------- Invocações ----------
  sum_skeleton: { skin: BONE, hair: 0, primary: 0x475569, secondary: 0x1f2937, trim: 0x4ade80, eyes: 0x4ade80, head: 'skull', body: 'bones', weapon: 'sword', glow: 0x4ade80 },
  sum_imp: { skin: 0xe0402a, hair: 0, primary: 0x4a1010, secondary: 0x1f0707, trim: 0xffb13d, eyes: 0xfff04a, head: 'demon', body: 'bare', weapon: 'trident', glow: 0xff6a1a, wings: { kind: 'bat', color: 0x6b1414 } },
};

/** Armadura de elite (nível 2) de cada raça adicional. */
export const ELITE: Partial<Record<RaceId, Partial<Look>>> = {
  undead: { primary: 0x1c2a33, trim: 0xb6ffe9, glow: 0x7dffd9 },
  dwarves: { primary: 0xd9a62e, trim: 0xfff0b8, glow: 0xffc24a },
  draconians: { primary: 0x2b1216, trim: 0xffd84a, glow: 0xff9a2a },
  demons: { primary: 0x16090d, trim: 0xffc24a, glow: 0xff5a1a },
  elementals: { trim: 0xffffff, bulk: 1.24 },
  beasts: { primary: 0x7a1f1f, trim: 0xffd84a, glow: 0xffc24a },
  darkelves: { primary: 0x12091f, trim: 0xf0abfc, glow: 0xe05cff },
  celestials: { primary: 0xffe08a, trim: 0xffffff, glow: 0xfff3b0 },
};
