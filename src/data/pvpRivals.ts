import { RaceId, UnitClass } from './types';

export const RIVAL_TITLES: Record<RaceId, string[]> = {
  orcs: ['Chefe de Guerra Grommash', 'Senhor de Ferro Kargath'],
  vampires: ['Conde Vladislav Carmesim', 'Duquesa Carmilla da Noite'],
  elves: ['Alta Patrulheira Lyrael', 'Guardião Estelar Thalion'],
  paladins: ['Grão-Mestre Aldric', 'Comandante Seraphina'],
};

/** Ordem em que o rival de cada raça recruta (e depois evolui) suas tropas. */
export const RIVAL_BUILD_ORDER: Record<RaceId, UnitClass[]> = {
  orcs: ['tank', 'dps', 'ranged', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  vampires: ['tank', 'dps', 'ranged', 'healer', 'ranged', 'support', 'dps', 'assassin', 'tank', 'ranged', 'healer', 'dps'],
  elves: ['tank', 'ranged', 'ranged', 'healer', 'support', 'assassin', 'tank', 'ranged', 'dps', 'assassin', 'healer', 'ranged'],
  paladins: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
};
