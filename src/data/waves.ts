import { WaveDef } from './types';

export const WAVES: WaveDef[] = [
  {
    waveNumber: 1,
    name: 'Batedores da Fronteira',
    description: 'Goblins rápidos testam as primeiras defesas da cidadela.',
    completionReward: 95,
    groups: [
      { enemyId: 'goblin_scout', count: 6, interval: 1.25, startDelay: 0.4 },
    ],
  },
  {
    waveNumber: 2,
    name: 'Marcha dos Ossos',
    description: 'Esqueletos soldados marcham acompanhados por batedores goblins.',
    completionReward: 110,
    groups: [
      { enemyId: 'skeleton_soldier', count: 5, interval: 1.4, startDelay: 0.4 },
      { enemyId: 'goblin_scout', count: 5, interval: 1.1, startDelay: 3.5 },
    ],
  },
  {
    waveNumber: 3,
    name: 'Incursão dos Saqueadores',
    description: 'Saqueadores de ferro avançam com carniçais que explodem ao morrer.',
    completionReward: 125,
    groups: [
      { enemyId: 'skeleton_soldier', count: 5, interval: 1.25, startDelay: 0.4 },
      { enemyId: 'raider_bandit', count: 5, interval: 1.35, startDelay: 2.6 },
      { enemyId: 'plague_bomber', count: 2, interval: 2.5, startDelay: 5 },
    ],
  },
  {
    waveNumber: 4,
    name: 'Muralha de Ogros',
    description: 'Ogros blindados abrem caminho enquanto as primeiras gárgulas passam voando.',
    completionReward: 140,
    groups: [
      { enemyId: 'armored_ogre', count: 3, interval: 2.7, startDelay: 0.4 },
      { enemyId: 'raider_bandit', count: 5, interval: 1.25, startDelay: 2.2 },
      { enemyId: 'gargoyle', count: 3, interval: 1.8, startDelay: 4 },
    ],
  },
  {
    waveNumber: 5,
    name: 'O Quebra-Muralhas',
    description: 'Mini-chefe! Grukk lidera o ataque, protegido por bruxos à distância.',
    completionReward: 155,
    groups: [
      { enemyId: 'warlord_grukk', count: 1, interval: 1.0, startDelay: 0.4 },
      { enemyId: 'skeleton_soldier', count: 6, interval: 1.1, startDelay: 1.5 },
      { enemyId: 'dark_warlock', count: 4, interval: 1.5, startDelay: 3 },
    ],
  },
  {
    waveNumber: 6,
    name: 'Lâminas na Neblina',
    description: 'Assassinos velozes por terra e gárgulas pelo ar, com suporte mágico.',
    completionReward: 170,
    groups: [
      { enemyId: 'armored_ogre', count: 3, interval: 2.5, startDelay: 0.4 },
      { enemyId: 'shadow_assassin', count: 5, interval: 1.25, startDelay: 2.2 },
      { enemyId: 'gargoyle', count: 4, interval: 1.4, startDelay: 3 },
      { enemyId: 'dark_warlock', count: 4, interval: 1.6, startDelay: 4 },
    ],
  },
  {
    waveNumber: 7,
    name: 'Avanço de Obsidiana',
    description: 'Golens massivos, necromantes que curam a tropa e carniçais explosivos.',
    completionReward: 190,
    groups: [
      { enemyId: 'obsidian_golem', count: 2, interval: 3.4, startDelay: 0.5 },
      { enemyId: 'plague_bomber', count: 5, interval: 1.6, startDelay: 1.5 },
      { enemyId: 'dread_necromancer', count: 2, interval: 2.5, startDelay: 2.2 },
      { enemyId: 'dark_warlock', count: 4, interval: 1.45, startDelay: 3.4 },
    ],
  },
  {
    waveNumber: 8,
    name: 'Vanguarda do Abismo',
    description: 'Cavaleiros do Abismo lideram a formação sob uma revoada de gárgulas.',
    completionReward: 210,
    groups: [
      { enemyId: 'abyssal_knight', count: 4, interval: 2.4, startDelay: 0.5 },
      { enemyId: 'shadow_assassin', count: 5, interval: 1.2, startDelay: 2.2 },
      { enemyId: 'gargoyle', count: 6, interval: 1.1, startDelay: 3 },
      { enemyId: 'dread_necromancer', count: 2, interval: 2.5, startDelay: 3.8 },
    ],
  },
  {
    waveNumber: 9,
    name: 'Legião do Crepúsculo',
    description: 'Assalto completo por terra e ar. Guarde ouro para evoluir antes desta wave.',
    completionReward: 240,
    groups: [
      { enemyId: 'obsidian_golem', count: 3, interval: 3, startDelay: 0.4 },
      { enemyId: 'abyssal_knight', count: 4, interval: 2.2, startDelay: 2 },
      { enemyId: 'plague_bomber', count: 4, interval: 1.8, startDelay: 2.5 },
      { enemyId: 'dread_necromancer', count: 2, interval: 2.4, startDelay: 3.2 },
      { enemyId: 'dark_warlock', count: 4, interval: 1.35, startDelay: 4 },
      { enemyId: 'gargoyle', count: 4, interval: 1.4, startDelay: 6 },
    ],
  },
  {
    waveNumber: 10,
    name: 'Lorde Dragão Malakor',
    description: 'O chefe final marcha com sua guarda abissal e fica mais forte com meia vida!',
    completionReward: 300,
    isBossWave: true,
    groups: [
      { enemyId: 'abyssal_knight', count: 3, interval: 2.4, startDelay: 0.4 },
      { enemyId: 'boss_malakor', count: 1, interval: 1.0, startDelay: 3 },
      { enemyId: 'dread_necromancer', count: 2, interval: 2.8, startDelay: 4.5 },
      { enemyId: 'dark_warlock', count: 4, interval: 1.6, startDelay: 6 },
    ],
  },
];
