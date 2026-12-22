import type { Ctx } from './ArtKit';

type FxPainter = (key: string, size: number, draw: (c: Ctx) => void) => void;

const TAU = Math.PI * 2;

/** Formas brancas usadas pelas magias das raças (tingidas em tempo real). */
export function paintSpellTextures(fx: FxPainter): void {
  const vertical = (c: Ctx, top: number, bottom: number, a0: number, a1: number) => {
    const g = c.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, `rgba(255,255,255,${a0})`);
    g.addColorStop(1, `rgba(255,255,255,${a1})`);
    c.fillStyle = g;
  };
  const poly = (c: Ctx, pts: number[]) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
  };

  // Labareda com três línguas; a versão pequena do miolo vai por cima em tom mais claro
  fx('fx_flame', 48, (c) => {
    vertical(c, -23, 22, 0.75, 1);
    c.beginPath();
    c.moveTo(2, -23);
    c.bezierCurveTo(3, -14, 9, -10, 9, -3);
    c.bezierCurveTo(11, -5, 12, -9, 11, -13);
    c.bezierCurveTo(17, -6, 18, 5, 14, 13);
    c.bezierCurveTo(10, 24, -10, 24, -14, 13);
    c.bezierCurveTo(-18, 5, -15, -4, -11, -9);
    c.bezierCurveTo(-11, -4, -9, -2, -7, -1);
    c.bezierCurveTo(-7, -9, -2, -14, 2, -23);
    c.fill();
  });
  // Cristais e espinhos: tons de cinza viram volume quando tingidos
  for (const [key, left, right] of [['fx_ice', '#ffffff', '#b8d4ea'], ['fx_spike', '#ffffff', '#9a9a9a']]) {
    fx(key, 64, (c) => {
      for (const [x, w, h] of [[-13, 7, 26], [13, 7, 32], [0, 10, 58]]) {
        const lean = x * 0.35;
        c.fillStyle = left;
        poly(c, [x - w, 31, x - w * 0.7 + lean, 31 - h * 0.7, x + lean, 31 - h, x, 31]);
        c.fill();
        c.fillStyle = right;
        poly(c, [x + w, 31, x + w * 0.7 + lean, 31 - h * 0.62, x + lean, 31 - h, x, 31]);
        c.fill();
      }
    });
  }
  fx('fx_rock', 32, (c) => {
    poly(c, [-13, 3, -9, -9, 1, -13, 11, -8, 14, 4, 6, 13, -7, 12]);
    c.fill();
    c.fillStyle = 'rgba(0,0,0,0.28)';
    poly(c, [1, 2, 14, 4, 6, 13, -7, 12]);
    c.fill();
  });
  fx('fx_bomb', 32, (c) => {
    c.fillStyle = '#23262e';
    c.strokeStyle = '#0b0d12';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 1, 11, 0, TAU);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.beginPath();
    c.ellipse(-4, -4, 3.4, 2.2, -0.7, 0, TAU);
    c.fill();
    c.fillStyle = '#ffb13d';
    c.beginPath();
    c.arc(-11, 0, 3, 0, TAU);
    c.fill();
  });
  fx('fx_gear', 48, (c) => {
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i * Math.PI) / 4);
      c.fillRect(-4, -22, 8, 9);
      c.restore();
    }
    c.lineWidth = 8;
    c.beginPath();
    c.arc(0, 0, 12, 0, TAU);
    c.stroke();
  });
  fx('fx_hammer', 80, (c) => {
    vertical(c, -38, 38, 1, 0.4);
    c.beginPath();
    c.roundRect(-3.5, -20, 7, 58, 3);
    c.fill();
    c.beginPath();
    c.roundRect(-24, -38, 48, 23, 4);
    c.fill();
  });
  // Três riscos de garra afilados
  fx('fx_claw', 64, (c) => {
    for (const x of [-15, 0, 15]) {
      c.beginPath();
      c.moveTo(x + 5, -29);
      c.quadraticCurveTo(x + 7, 0, x - 6, 29);
      c.quadraticCurveTo(x - 1, 0, x + 5, -29);
      c.lineWidth = 2;
      c.stroke();
      c.fill();
    }
  });
  fx('fx_feather', 32, (c) => {
    c.beginPath();
    c.moveTo(0, -15);
    c.quadraticCurveTo(8, -5, 2, 11);
    c.lineTo(0, 15);
    c.quadraticCurveTo(-9, 2, 0, -15);
    c.fill();
  });
  // Asa aberta para a direita, com a raiz na borda esquerda
  fx('fx_wing', 128, (c) => {
    for (let i = 0; i < 8; i++) {
      c.save();
      c.translate(-60, 26);
      c.rotate(-1.25 + i * 0.23);
      const len = 118 - i * 9;
      const g = c.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.25)');
      g.addColorStop(0.75, 'rgba(255,255,255,0.75)');
      g.addColorStop(1, 'rgba(255,255,255,0.95)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -3);
      c.quadraticCurveTo(len * 0.6, -12, len, 0);
      c.quadraticCurveTo(len * 0.6, 9, 0, 4);
      c.fill();
      c.restore();
    }
  });
  // Espada de luz, ponta para baixo
  fx('fx_sword', 160, (c) => {
    const glow = c.createRadialGradient(0, 0, 4, 0, 0, 78);
    glow.addColorStop(0, 'rgba(255,255,255,0.35)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    c.save();
    c.scale(0.4, 1);
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, 78, 0, TAU);
    c.fill();
    c.restore();
    vertical(c, -40, 72, 0.7, 1);
    poly(c, [-8, -38, 8, -38, 7, 52, 0, 72, -7, 52]);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.9)';
    poly(c, [-26, -46, 0, -41, 26, -46, 23, -36, 0, -33, -23, -36]);
    c.fill();
    c.fillRect(-3, -66, 6, 24);
    c.beginPath();
    c.arc(0, -69, 6, 0, TAU);
    c.fill();
  });
  fx('fx_penta', 256, (c) => {
    c.shadowColor = '#fff';
    c.shadowBlur = 12;
    c.lineWidth = 4;
    for (const r of [120, 106]) {
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
    }
    c.lineWidth = 5;
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * TAU) / 5 - Math.PI / 2;
      c.lineTo(Math.cos(a) * 106, Math.sin(a) * 106);
    }
    c.closePath();
    c.stroke();
  });
  fx('fx_disc', 64, (c) => {
    c.beginPath();
    c.arc(0, 0, 29, 0, TAU);
    c.fill();
  });
  fx('fx_vortex', 160, (c) => {
    for (let arm = 0; arm < 4; arm++) {
      for (let i = 0; i < 26; i++) {
        const a = (arm / 4) * TAU + i * 0.13;
        const r = 74 - i * 2.3;
        c.strokeStyle = `rgba(255,255,255,${0.95 - i / 30})`;
        c.lineWidth = 7 - i * 0.22;
        c.beginPath();
        c.arc(0, 0, r, a, a + 0.17);
        c.stroke();
      }
    }
  });
  fx('fx_ghost', 40, (c) => {
    vertical(c, -17, 18, 1, 0);
    c.beginPath();
    c.arc(0, -6, 11, Math.PI, TAU);
    c.quadraticCurveTo(12, 8, 6, 18);
    c.quadraticCurveTo(3, 9, 0, 17);
    c.quadraticCurveTo(-4, 9, -9, 16);
    c.quadraticCurveTo(-11, 6, -11, -6);
    c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000';
    for (const x of [-4, 4]) {
      c.beginPath();
      c.ellipse(x, -7, 2.4, 3.4, 0, 0, TAU);
      c.fill();
    }
  });
  fx('fx_bubble', 32, (c) => {
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, 0, 13, 0, TAU);
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(-5, -5, 3.6, 2.2, -0.7, 0, TAU);
    c.fill();
  });
}
