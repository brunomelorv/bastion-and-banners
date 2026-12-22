export type DifficultyId = 'normal' | 'hard' | 'nightmare';

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  icon: string;
  description: string;
  enemyHp: number;
  enemyDamage: number;
  /** acréscimo de vida e dano por wave, a partir da wave 5 */
  lateRamp: number;
  /** multiplicador do ouro que o rival recebe */
  rivalIncome: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  normal: {
    id: 'normal',
    name: 'Normal',
    icon: '⚔️',
    description: 'Perdoa alguns erros de posicionamento.',
    enemyHp: 1.0,
    enemyDamage: 1.0,
    lateRamp: 0.05,
    rivalIncome: 1.0,
  },
  hard: {
    id: 'hard',
    name: 'Difícil',
    icon: '🔥',
    description: 'Exige boa formação e evoluções na hora certa.',
    enemyHp: 1.25,
    enemyDamage: 1.2,
    lateRamp: 0.1,
    rivalIncome: 1.1,
  },
  nightmare: {
    id: 'nightmare',
    name: 'Pesadelo',
    icon: '💀',
    description: 'Cada moeda conta. O rival também fica mais rico.',
    enemyHp: 1.45,
    enemyDamage: 1.35,
    lateRamp: 0.13,
    rivalIncome: 1.2,
  },
};

export const DIFFICULTY_LIST = Object.values(DIFFICULTIES);

export interface EnemyModifiers {
  hp: number;
  damage: number;
}

/** Multiplicadores aplicados aos invasores de uma wave na dificuldade escolhida. */
export function getEnemyModifiers(d: DifficultyDef, waveNumber: number): EnemyModifiers {
  const ramp = 1 + d.lateRamp * Math.max(0, waveNumber - 4);
  return { hp: d.enemyHp * ramp, damage: d.enemyDamage * ramp };
}
