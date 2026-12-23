import { ENEMIES } from '../../data/enemies';
import { WaveDef, WaveSpawnGroup } from '../../data/types';
import { WAVES } from '../../data/waves';

export interface ScheduledSpawn {
  enemyId: string;
  /** enviado pelo rival: não dá ouro */
  sabotage: boolean;
  triggerTime: number;
}

export class WaveManager {
  private currentWaveIndex: number = 0;
  private elapsedInWave: number = 0;
  private spawnQueue: ScheduledSpawn[] = [];
  private active: boolean = false;

  reset(): void {
    this.currentWaveIndex = 0;
    this.elapsedInWave = 0;
    this.spawnQueue = [];
    this.active = false;
  }

  jumpTo(waveNumber: number): void {
    this.currentWaveIndex = waveNumber - 1;
    this.spawnQueue = [];
    this.active = false;
  }

  getTotalWaves(): number {
    return WAVES.length;
  }

  getCurrentWaveNumber(): number {
    return Math.min(this.currentWaveIndex + 1, WAVES.length);
  }

  getCurrentWaveDef(): WaveDef | null {
    return WAVES[this.currentWaveIndex] ?? null;
  }

  getWaveDef(waveNumber: number): WaveDef | null {
    return WAVES[waveNumber - 1] ?? null;
  }

  isWaveActive(): boolean {
    return this.active;
  }

  getCompletedCount(): number {
    return this.currentWaveIndex;
  }

  hasMoreWaves(): boolean {
    return this.currentWaveIndex < WAVES.length;
  }

  /** Começa a wave atual, somada aos monstros enviados pelo rival. */
  startCurrentWave(sabotage: WaveSpawnGroup[] = []): WaveDef | null {
    const wave = this.getCurrentWaveDef();
    if (!wave) return null;

    this.elapsedInWave = 0;
    this.spawnQueue = [];
    for (const group of [...wave.groups, ...sabotage]) {
      for (let i = 0; i < group.count; i++) {
        this.spawnQueue.push({
          enemyId: group.enemyId,
          sabotage: sabotage.includes(group),
          triggerTime: group.startDelay + i * group.interval,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.triggerTime - b.triggerTime);
    this.active = true;
    return wave;
  }

  /**
   * Avança o relógio da wave e retorna os inimigos que devem nascer neste tick.
   */
  update(dt: number): ScheduledSpawn[] {
    if (!this.active) return [];
    this.elapsedInWave += dt;
    const due: ScheduledSpawn[] = [];

    while (this.spawnQueue.length > 0 && this.spawnQueue[0].triggerTime <= this.elapsedInWave) {
      const next = this.spawnQueue.shift()!;
      if (ENEMIES[next.enemyId]) {
        due.push(next);
      }
    }

    return due;
  }

  getPendingSpawnCount(): number {
    return this.spawnQueue.length;
  }

  completeCurrentWave(): WaveDef | null {
    const finished = this.getCurrentWaveDef();
    this.active = false;
    this.currentWaveIndex += 1;
    return finished;
  }
}
