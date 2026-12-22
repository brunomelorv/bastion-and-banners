import { BALANCE_CONFIG } from '../../data/balance';
import { GridCell } from '../../data/types';
import { Rng } from './Rng';

export type TileKind = 'deployable' | 'spawn' | 'base';

export interface WorldPoint {
  x: number;
  y: number;
}

/**
 * Campo aberto de 16x10 tiles:
 * - Linha 0 (norte): floresta corrompida, de onde surgem os invasores.
 * - Avenida central: os invasores descem por ela em linha reta até a cidadela.
 * - Cidadela 2x2 no centro da borda sul.
 * - Todo o restante do campo é livre para posicionamento.
 */
const SPAWN_ROW = 0;
const BASE_COLS = [7, 8];
const BASE_ROWS = [8, 9];

export class MapLayout {
  readonly cols = BALANCE_CONFIG.grid.cols;
  readonly rows = BALANCE_CONFIG.grid.rows;
  readonly tileSize = BALANCE_CONFIG.grid.tileSize;
  private rng: Rng = Math.random;
  private spawnSeq = Math.random();

  setRng(rng: Rng): void {
    this.rng = rng;
    this.spawnSeq = rng();
  }

  getTileKind(col: number, row: number): TileKind {
    if (row === SPAWN_ROW) return 'spawn';
    if (BASE_COLS.includes(col) && BASE_ROWS.includes(row)) return 'base';
    return 'deployable';
  }

  isInside(col: number, row: number): boolean {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
  }

  isDeployable(col: number, row: number): boolean {
    return this.isInside(col, row) && this.getTileKind(col, row) === 'deployable';
  }

  cellToWorld(col: number, row: number): WorldPoint {
    return {
      x: col * this.tileSize + this.tileSize / 2,
      y: row * this.tileSize + this.tileSize / 2,
    };
  }

  worldToCell(x: number, y: number): GridCell | null {
    const col = Math.floor(x / this.tileSize);
    const row = Math.floor(y / this.tileSize);
    if (!this.isInside(col, row)) return null;
    return { col, row };
  }

  /** Onde surge o guardião invocado com ouro: diante da cidadela ou, na Arena, atrás da linha de frente. */
  getGuardianPos(arenaTeam?: 'player' | 'enemy'): WorldPoint {
    const w = this.cols * this.tileSize;
    if (!arenaTeam) return { x: w / 2, y: this.tileSize * 6.6 };
    return { x: arenaTeam === 'player' ? w * 0.27 : w * 0.73, y: this.tileSize * 5 };
  }

  /** Centro da cidadela, na borda sul do campo. */
  getBaseWorldPos(): WorldPoint {
    return {
      x: ((BASE_COLS[0] + BASE_COLS[1] + 1) * this.tileSize) / 2,
      y: ((BASE_ROWS[0] + BASE_ROWS[1] + 1) * this.tileSize) / 2,
    };
  }

  /**
   * Próximo ponto de surgimento na borda norte. Usa a razão áurea para espalhar
   * invasores consecutivos por toda a avenida; o Boss sempre surge no centro.
   */
  nextSpawnPos(isBoss = false): WorldPoint {
    const width = this.cols * this.tileSize;
    const y = this.tileSize * 0.6;
    if (isBoss) return { x: width / 2, y };
    this.spawnSeq = (this.spawnSeq + 0.618034) % 1;
    const { tdLaneMinX: min, tdLaneMaxX: max } = BALANCE_CONFIG.combat;
    return { x: min + this.spawnSeq * (max - min), y: y + (this.rng() - 0.5) * 14 };
  }

  /**
   * Ponto para onde um invasor deve caminhar: desce pela própria faixa e
   * converge gradualmente para a cidadela conforme se aproxima do sul.
   */
  getMarchTarget(laneX: number, y: number): WorldPoint {
    const base = this.getBaseWorldPos();
    const start = this.rows * this.tileSize * 0.3;
    const end = base.y - this.tileSize * 2;
    if (y >= end) return base;
    const t = Math.max(0, (y - start) / (end - start));
    return { x: laneX + (base.x - laneX) * t * t, y: y + this.tileSize };
  }

  /**
   * Mapeia as unidades do jogador do mapa TD para o lado esquerdo da Arena PvP (colunas 1..6).
   * No TD a frente é o norte; na Arena é a direita. A formação é girada 90°:
   * quem estava mais ao norte fica na linha de frente (coluna 6).
   */
  mapPlayerUnitsToPvpArena(cells: GridCell[]): GridCell[] {
    if (cells.length === 0) return [];
    const used = new Set<string>();
    const minRow = Math.min(...cells.map((c) => c.row));
    const maxRow = Math.max(...cells.map((c) => c.row));
    const span = Math.max(1, maxRow - minRow);
    const minCol = Math.min(...cells.map((c) => c.col));
    const maxCol = Math.max(...cells.map((c) => c.col));
    const midCol = (minCol + maxCol) / 2;
    const lateralScale = Math.min(1, (this.rows - 3) / Math.max(1, maxCol - minCol));

    return cells.map((cell) => {
      const normalized = (maxRow - cell.row) / span;
      let targetCol = Math.round(1 + normalized * 5);
      // Lateral do campo vira a vertical da Arena, só comprimindo se a formação não couber
      const lateral = 4.5 + (cell.col - midCol) * lateralScale;
      let targetRow = Math.max(1, Math.min(this.rows - 2, Math.round(lateral)));

      // Resolve colisão buscando célula livre mais próxima no lado esquerdo (cols 1..6)
      if (used.has(`${targetCol},${targetRow}`)) {
        let found = false;
        for (let radius = 1; radius <= 6 && !found; radius++) {
          for (let dr = -radius; dr <= radius && !found; dr++) {
            for (let dc = -radius; dc <= radius && !found; dc++) {
              const nc = targetCol + dc;
              const nr = targetRow + dr;
              if (nc >= 1 && nc <= 6 && nr >= 1 && nr <= this.rows - 2) {
                if (!used.has(`${nc},${nr}`)) {
                  targetCol = nc;
                  targetRow = nr;
                  found = true;
                }
              }
            }
          }
        }
      }

      used.add(`${targetCol},${targetRow}`);
      return { col: targetCol, row: targetRow };
    });
  }
}
