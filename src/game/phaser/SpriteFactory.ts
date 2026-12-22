import Phaser from 'phaser';
import { ENEMIES } from '../../data/enemies';
import { SUMMONS } from '../../data/summons';
import { RaceId, UnitLevel } from '../../data/types';
import { UNITS } from '../../data/units';
import { drawCharacter, getSheetSpec, POSES } from './CharacterArt';
import { paintSpellTextures } from './SpellTextures';
import { paintCitadel, paintForest, paintPvpArena, paintTdField } from './FieldArt';

type Ctx = CanvasRenderingContext2D;

/** Densidade de pixels interna: o jogo é desenhado em 2x para ficar nítido em telas grandes. */
export const RENDER_SCALE = 2;

const SHEET_COLS = 4;

export function charKey(defId: string, level: UnitLevel = 1): string {
  return level > 1 ? `char_${defId}_l${level}` : `char_${defId}`;
}

/** Folha de quadros de uma tropa, gerada na primeira vez em que ela é usada. */
export function ensureCharacter(scene: Phaser.Scene, defId: string, level: UnitLevel): string {
  const key = charKey(defId, level);
  if (!scene.textures.exists(key)) createCharacterSheet(scene, defId, level);
  return key;
}

/** Descarta as tropas das raças que não estão na partida, para não acumular memória entre partidas. */
export function releaseUnusedRaces(scene: Phaser.Scene, inUse: RaceId[]): void {
  for (const u of UNITS) {
    if (inUse.includes(u.race)) continue;
    for (const level of [1, 2, 3] as const) {
      const key = charKey(u.id, level);
      if (scene.textures.exists(key)) scene.textures.remove(key);
    }
  }
}

/** Gera as texturas compartilhadas do jogo (executado uma única vez por cena). */
export function ensureGameTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('citadel')) return;

  for (const id of [...Object.keys(ENEMIES), ...Object.keys(SUMMONS)]) createCharacterSheet(scene, id);
  createFxTextures(scene);
  canvasTexture(scene, 'map_td', 1024, 640, RENDER_SCALE, paintTdField);
  canvasTexture(scene, 'map_forest', 256, 256, RENDER_SCALE, paintForest);
  canvasTexture(scene, 'map_pvp', 1024, 640, RENDER_SCALE, paintPvpArena);
  canvasTexture(scene, 'citadel', 176, 176, RENDER_SCALE, paintCitadel);
}

function canvasTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  res: number,
  draw: (c: Ctx, w: number, h: number) => void
): void {
  const tex = scene.textures.createCanvas(key, w * res, h * res)!;
  const c = tex.getContext();
  c.save();
  c.scale(res, res);
  draw(c, w, h);
  c.restore();
  tex.refresh();
}

function createCharacterSheet(scene: Phaser.Scene, id: string, level: UnitLevel = 1): void {
  const spec = getSheetSpec(id);
  const px = Math.round(spec.frame * spec.res);
  const rows = Math.ceil(POSES.length / SHEET_COLS);
  const key = charKey(id, level);
  const tex = scene.textures.createCanvas(key, px * SHEET_COLS, px * rows)!;
  const c = tex.getContext();

  POSES.forEach((pose, i) => {
    const x = (i % SHEET_COLS) * px;
    const y = Math.floor(i / SHEET_COLS) * px;
    c.save();
    c.beginPath();
    c.rect(x, y, px, px);
    c.clip();
    c.translate(x + spec.footX * px, y + spec.footY * px);
    c.scale(spec.res, spec.res);
    drawCharacter(c, id, pose, level);
    c.restore();
    tex.add(i, 0, x, y, px, px);
  });
  tex.refresh();
}

// ==================== Texturas de efeitos (brancas, tingidas em tempo real) ====================

function createFxTextures(scene: Phaser.Scene): void {
  const fx = (key: string, size: number, draw: (c: Ctx) => void) =>
    canvasTexture(scene, key, size, size, 2, (c) => {
      c.translate(size / 2, size / 2);
      c.fillStyle = '#fff';
      c.strokeStyle = '#fff';
      c.lineCap = 'round';
      c.lineJoin = 'round';
      draw(c);
    });

  const radial = (c: Ctx, r: number, stops: Array<[number, number]>) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [pos, alpha] of stops) g.addColorStop(pos, `rgba(255,255,255,${alpha})`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
  };

  paintSpellTextures(fx);
  fx('fx_glow', 64, (c) => radial(c, 32, [[0, 1], [0.25, 0.65], [0.6, 0.18], [1, 0]]));
  fx('fx_smoke', 64, (c) => {
    for (const [x, y, r] of [[-8, 4, 18], [9, 6, 16], [0, -8, 18], [4, 2, 20]]) {
      c.save();
      c.translate(x, y);
      radial(c, r, [[0, 0.4], [0.6, 0.2], [1, 0]]);
      c.restore();
    }
  });
  fx('fx_spark', 32, (c) => {
    for (const [len, w] of [[15, 2.4], [8, 1.8]]) {
      for (let i = 0; i < 4; i++) {
        c.save();
        c.rotate((i * Math.PI) / 2 + (len === 8 ? Math.PI / 4 : 0));
        c.beginPath();
        c.moveTo(-w, 0);
        c.lineTo(0, -len);
        c.lineTo(w, 0);
        c.fill();
        c.restore();
      }
    }
  });
  fx('fx_ring', 128, (c) => {
    const g = c.createRadialGradient(0, 0, 40, 0, 0, 62);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.45)');
    g.addColorStop(0.9, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 62, 0, Math.PI * 2);
    c.fill();
  });
  // Lua crescente afilada para cortes
  fx('fx_slash', 128, (c) => {
    const g = c.createRadialGradient(0, 0, 34, 0, 0, 60);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 60, -Math.PI * 0.62, Math.PI * 0.42);
    c.quadraticCurveTo(52, 6, 30, -26);
    c.quadraticCurveTo(12, -48, Math.cos(-Math.PI * 0.62) * 60, Math.sin(-Math.PI * 0.62) * 60);
    c.fill();
  });
  // Círculo mágico rúnico
  fx('fx_rune', 256, (c) => {
    radial(c, 122, [[0, 0.16], [0.7, 0.06], [0.95, 0.24], [1, 0]]);
    c.lineWidth = 3;
    for (const r of [120, 98]) {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.lineWidth = 2;
    for (const off of [0, Math.PI / 3]) {
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = off + (i * Math.PI * 2) / 3 - Math.PI / 2;
        c.lineTo(Math.cos(a) * 97, Math.sin(a) * 97);
      }
      c.closePath();
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, 47, 0, Math.PI * 2);
    c.stroke();
    // Glifos entre os anéis
    const glyphs = [[-4, 6, 0, -6, 4, 6], [-4, -6, 4, -6, -4, 6, 4, 6], [0, -6, 0, 6, 4, 0, 0, -2], [-4, 0, 0, -6, 4, 0, 0, 6, -4, 0]];
    for (let i = 0; i < 16; i++) {
      c.save();
      c.rotate((i * Math.PI) / 8);
      c.translate(0, -109);
      const gl = glyphs[i % glyphs.length];
      c.beginPath();
      for (let k = 0; k < gl.length; k += 2) c.lineTo(gl[k], gl[k + 1]);
      c.stroke();
      c.restore();
    }
  });
  // Bolha protetora com malha hexagonal
  fx('fx_shield', 96, (c) => {
    radial(c, 46, [[0, 0.04], [0.65, 0.14], [0.92, 0.6], [1, 0]]);
    c.save();
    c.beginPath();
    c.arc(0, 0, 44, 0, Math.PI * 2);
    c.clip();
    c.lineWidth = 0.9;
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    const s = 11;
    for (let row = -5; row <= 5; row++) {
      for (let col = -4; col <= 4; col++) {
        const x = col * s * 1.732 + (row % 2 ? s * 0.866 : 0);
        const y = row * s * 1.5;
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 + Math.PI / 6;
          c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
        }
        c.closePath();
        c.stroke();
      }
    }
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath();
    c.ellipse(-17, -25, 11, 5, -0.7, 0, Math.PI * 2);
    c.fill();
  });
  // Coluna de luz (origem na base)
  canvasTexture(scene, 'fx_beam', 64, 160, 1, (c, w, h) => {
    for (let x = 0; x < w; x++) {
      const k = Math.pow(1 - Math.abs(x - w / 2) / (w / 2), 1.6);
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.6, `rgba(255,255,255,${0.55 * k})`);
      g.addColorStop(1, `rgba(255,255,255,${0.95 * k})`);
      c.fillStyle = g;
      c.fillRect(x, 0, 1, h);
    }
  });
  fx('fx_crack', 256, (c) => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 11; i++) {
      let a = (i / 11) * Math.PI * 2 + rnd() * 0.3;
      let x = 0;
      let y = 0;
      for (let s = 0; s < 6; s++) {
        const nx = x + Math.cos(a) * 20;
        const ny = y + Math.sin(a) * 20;
        c.lineWidth = 7 - s * 1.1;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(nx, ny);
        c.stroke();
        x = nx;
        y = ny;
        a += (rnd() - 0.5) * 1.1;
      }
    }
  });

  // Símbolos
  fx('fx_cross', 24, (c) => {
    c.beginPath();
    c.roundRect(-3, -10, 6, 20, 2);
    c.roundRect(-10, -3, 20, 6, 2);
    c.fill();
  });
  fx('fx_leaf', 24, (c) => {
    c.beginPath();
    c.moveTo(0, -11);
    c.quadraticCurveTo(9, -2, 0, 11);
    c.quadraticCurveTo(-9, -2, 0, -11);
    c.fill();
  });
  fx('fx_drop', 24, (c) => {
    c.beginPath();
    c.moveTo(0, -11);
    c.bezierCurveTo(3, -4, 7, 0, 7, 4);
    c.arc(0, 4, 7, 0, Math.PI);
    c.bezierCurveTo(-7, 0, -3, -4, 0, -11);
    c.fill();
  });
  fx('fx_chevron', 24, (c) => {
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-8, 1);
    c.lineTo(0, -7);
    c.lineTo(8, 1);
    c.moveTo(-8, 9);
    c.lineTo(0, 1);
    c.lineTo(8, 9);
    c.stroke();
  });
  fx('fx_skull', 32, (c) => {
    c.beginPath();
    c.arc(0, -3, 11, 0, Math.PI * 2);
    c.roundRect(-6, 4, 12, 9, 2);
    c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(-4.4, -2, 3.2, 0, Math.PI * 2);
    c.arc(4.4, -2, 3.2, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 1.2;
    for (const x of [-2.5, 0, 2.5]) {
      c.beginPath();
      c.moveTo(x, 8);
      c.lineTo(x, 13);
      c.stroke();
    }
  });

  // Projéteis (apontam para a direita)
  fx('fx_arrow', 40, (c) => {
    c.lineWidth = 2;
    c.strokeStyle = '#f1e3c4';
    c.beginPath();
    c.moveTo(-15, 0);
    c.lineTo(11, 0);
    c.stroke();
    c.beginPath();
    c.moveTo(19, 0);
    c.lineTo(9, -4.5);
    c.lineTo(11, 0);
    c.lineTo(9, 4.5);
    c.fill();
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(-10, 0);
      c.lineTo(-15, s * 4.5);
      c.lineTo(-19, s * 4.5);
      c.lineTo(-15, 0);
    }
    c.fill();
  });
  fx('fx_lance', 64, (c) => {
    const g = c.createLinearGradient(-30, 0, 30, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, '#fff');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-30, 0);
    c.lineTo(12, -4);
    c.lineTo(14, -9);
    c.lineTo(31, 0);
    c.lineTo(14, 9);
    c.lineTo(12, 4);
    c.closePath();
    c.fill();
  });
  fx('fx_bat', 40, (c) => {
    c.beginPath();
    c.moveTo(0, -7);
    c.quadraticCurveTo(6, -4, 18, -10);
    c.quadraticCurveTo(17, 0, 14, 4);
    c.quadraticCurveTo(9, 0, 6, 5);
    c.quadraticCurveTo(3, 3, 0, 9);
    c.quadraticCurveTo(-3, 3, -6, 5);
    c.quadraticCurveTo(-9, 0, -14, 4);
    c.quadraticCurveTo(-17, 0, -18, -10);
    c.quadraticCurveTo(-6, -4, 0, -7);
    c.fill();
  });
  fx('fx_axe', 40, (c) => {
    c.strokeStyle = '#3b2413';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, 16);
    c.lineTo(0, -13);
    c.stroke();
    c.strokeStyle = '#9a6a3a';
    c.lineWidth = 2.6;
    c.stroke();
    c.fillStyle = '#dbe4ee';
    c.strokeStyle = '#26303d';
    c.lineWidth = 1.6;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s, -11);
      c.quadraticCurveTo(s * 8, -14, s * 12, -18);
      c.quadraticCurveTo(s * 17, -7, s * 11, 3);
      c.quadraticCurveTo(s * 7, -3, s, -3);
      c.closePath();
      c.fill();
      c.stroke();
    }
  });
}
