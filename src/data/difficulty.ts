export type DifficultyId = 'normal' | 'hard' | 'nightmare';

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  icon: string;
  description: string;
  enemyHp: number;
  enemyDamage: number;
  /** acréscimo de vida e dano por wave, da 5 à 10 */
  lateRamp: number;
  /** acréscimo por wave, da 11 à 20, quando o exército cresce com o nível 3 e os guardiões */
  endRamp: number;
  /** acréscimo por wave a partir da 21 */
  finalRamp: number;
  /** chance de o rival do computador sabotar cada wave */
  rivalSabotage: number;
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
    endRamp: 0.17,
    finalRamp: 0.05,
    rivalSabotage: 0.25,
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
    endRamp: 0.13,
    finalRamp: 0.05,
    rivalSabotage: 0.4,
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
    endRamp: 0.075,
    finalRamp: 0.05,
    rivalSabotage: 0.55,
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
  const ramp =
    1 +
    d.lateRamp * Math.max(0, Math.min(waveNumber, 10) - 4) +
    d.endRamp * Math.max(0, Math.min(waveNumber, 20) - 10) +
    d.finalRamp * Math.max(0, waveNumber - 20);
  return { hp: d.enemyHp * ramp, damage: d.enemyDamage * ramp };
}
