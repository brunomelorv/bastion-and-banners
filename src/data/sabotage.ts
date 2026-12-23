import { WAVES_PER_ARENA } from './schedule';
import { WaveSpawnGroup } from './types';

export type SabotageId = 'swarm' | 'wings' | 'colossus';

/** Monstros pagos com ouro que reforçam a próxima wave do rival. Não dão ouro a quem os derrota. */
export interface SabotageDef {
  id: SabotageId;
  name: string;
  enemyId: string;
  description: string;
  /** primeira wave que pode ser sabotada */
  minWave: number;
  interval: number;
  startDelay: number;
  /** preço e quantidade nas waves 1–10, 11–20 e 21–30 */
  cost: [number, number, number];
  count: [number, number, number];
}

export const MAX_SABOTAGES_PER_WAVE = 3;

export const SABOTAGES: Record<SabotageId, SabotageDef> = {
  swarm: {
    id: 'swarm',
    name: 'Praga Explosiva',
    enemyId: 'plague_bomber',
    description: 'Carniçais que explodem ao morrer e ferem as tropas próximas.',
    minWave: 3,
    interval: 0.8,
    startDelay: 2,
    cost: [80, 220, 360],
    count: [3, 7, 10],
  },
  wings: {
    id: 'wings',
    name: 'Revoada',
    enemyId: 'gargoyle',
    description: 'Gárgulas que voam direto para a cidadela. Só ataques à distância e assassinos as alcançam.',
    minWave: 4,
    interval: 0.6,
    startDelay: 3,
    cost: [150, 340, 520],
    count: [4, 8, 12],
  },
  colossus: {
    id: 'colossus',
    name: 'Colosso de Cerco',
    enemyId: 'siege_colossus',
    description: 'Lento e enorme. Se chegar à cidadela, o estrago é grande.',
    minWave: 7,
    interval: 4,
    startDelay: 4,
    cost: [280, 480, 700],
    count: [1, 2, 3],
  },
};

export const SABOTAGE_LIST = Object.values(SABOTAGES);

const tierOf = (wave: number) => Math.min(2, Math.floor((Math.max(1, wave) - 1) / WAVES_PER_ARENA));

export function getSabotageCost(id: SabotageId, wave: number): number {
  return SABOTAGES[id].cost[tierOf(wave)];
}

export function getSabotageCount(id: SabotageId, wave: number): number {
  return SABOTAGES[id].count[tierOf(wave)];
}

export function toSpawnGroups(ids: SabotageId[], wave: number): WaveSpawnGroup[] {
  return ids.map((id) => {
    const { enemyId, interval, startDelay } = SABOTAGES[id];
    return { enemyId, interval, startDelay, count: getSabotageCount(id, wave) };
  });
}
