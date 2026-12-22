import { RaceId, UnitClass } from './types';

export const RIVAL_TITLES: Record<RaceId, string[]> = {
  orcs: ['Chefe de Guerra Grommash', 'Senhor de Ferro Kargath'],
  vampires: ['Conde Vladislav Carmesim', 'Duquesa Carmilla da Noite'],
  elves: ['Alta Patrulheira Lyrael', 'Guardião Estelar Thalion'],
  paladins: ['Grão-Mestre Aldric', 'Comandante Seraphina'],
  undead: ['Rei Lich Morvath', 'Senhora dos Ossos Ysolde'],
  dwarves: ['Thane Borin Pedraferro', 'Mestra da Forja Helga'],
  draconians: ['Senhora das Brasas Vyrka', 'Alto Escamado Drazhar'],
  demons: ['Arquidemônio Belgaroth', 'Duquesa Infernal Zepharia'],
  elementals: ['Oráculo Primordial Aeon', 'Voz da Tempestade Ira'],
  beasts: ['Alfa Fenrik Presa-Cinza', 'Matriarca Garra Rubra'],
  darkelves: ['Matrona Nyssara do Véu', 'Lâmina Sem Nome'],
  celestials: ['Serafim Auriel', 'Trono Radiante Ophiel'],
};

/** Ordem em que o rival de cada raça recruta (e depois evolui) suas tropas. */
export const RIVAL_BUILD_ORDER: Record<RaceId, UnitClass[]> = {
  orcs: ['tank', 'dps', 'ranged', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  vampires: ['tank', 'dps', 'ranged', 'healer', 'ranged', 'support', 'dps', 'assassin', 'tank', 'ranged', 'healer', 'dps'],
  elves: ['tank', 'ranged', 'ranged', 'healer', 'support', 'assassin', 'tank', 'ranged', 'dps', 'assassin', 'healer', 'ranged'],
  paladins: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  undead: ['tank', 'ranged', 'dps', 'support', 'ranged', 'healer', 'tank', 'assassin', 'dps', 'ranged', 'support', 'dps'],
  dwarves: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  draconians: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  demons: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  elementals: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  beasts: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  darkelves: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
  celestials: ['tank', 'ranged', 'dps', 'healer', 'ranged', 'support', 'tank', 'assassin', 'dps', 'ranged', 'healer', 'dps'],
};
