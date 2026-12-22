import { ENEMIES } from '../../data/enemies';
import { WaveDef } from '../../data/types';
import { WAVES } from '../../data/waves';

interface ScheduledSpawn {
  enemyId: string;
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

  startCurrentWave(): WaveDef | null {
    const wave = this.getCurrentWaveDef();
    if (!wave) return null;

    this.elapsedInWave = 0;
    this.spawnQueue = [];
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        this.spawnQueue.push({
          enemyId: group.enemyId,
          triggerTime: group.startDelay + i * group.interval,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.triggerTime - b.triggerTime);
    this.active = true;
    return wave;
  }

  /**
   * Avança o relógio da wave e retorna os IDs dos inimigos que devem nascer neste tick.
   */
  update(dt: number): string[] {
    if (!this.active) return [];
    this.elapsedInWave += dt;
    const due: string[] = [];

    while (this.spawnQueue.length > 0 && this.spawnQueue[0].triggerTime <= this.elapsedInWave) {
      const next = this.spawnQueue.shift()!;
      if (ENEMIES[next.enemyId]) {
        due.push(next.enemyId);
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
