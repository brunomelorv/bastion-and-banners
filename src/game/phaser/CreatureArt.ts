import { at, BONE, type Ctx, DARK_STEEL, ell, glowDot, line, paint, poly, rgba, rr, shade, STEEL, WOOD } from './ArtKit';
import type { ExtraWeapon, Look, Pose, WingKind } from './CharacterArt';

/** Partes não humanas dos personagens: cabeças de fera, corpos elementais, asas e criaturas. */

// ==================== Asas ====================

export function drawWings(c: Ctx, kind: WingKind, color: number, size: number, flap: number): void {
  for (const s of [-1, 1]) {
    if (kind === 'feather') {
      for (let i = 5; i >= 0; i--) {
        at(c, s * 5, -26, s * (0.55 + i * 0.28 + flap), () => {
          const len = (33 - i * 3.2) * size;
          c.beginPath();
          c.moveTo(-3.6, 0);
          c.quadraticCurveTo(-5.4, -len * 0.6, 0, -len);
          c.quadraticCurveTo(5.4, -len * 0.6, 3.6, 0);
          c.closePath();
          paint(c, i % 2 ? color : shadeInt(color, -0.12), -len, 0, 1.1);
        });
      }
      continue;
    }
    at(c, s * 5, -26, s * flap, () => {
      c.scale(size, size);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(s * 10, -22, s * 27, -23);
      c.quadraticCurveTo(s * 33, -10, s * 31, 6);
      c.quadraticCurveTo(s * 26, -2, s * 21, 7);
      c.quadraticCurveTo(s * 16, -1, s * 11, 9);
      c.quadraticCurveTo(s * 7, 3, 0, 8);
      c.closePath();
      paint(c, color, -23, 9, 1.4);
      for (const [x, y] of [[30, 5], [21, 6], [11, 8]]) line(c, 'rgba(10,4,8,0.55)', 1.2, [s * 10, -16, s * x, y]);
      line(c, shade(color, 0.35), 2, [0, 0, s * 10, -16, s * 27, -23]);
      poly(c, [s * 25, -22, s * 29, -29, s * 29, -21]);
      paint(c, BONE, -29, -21, 0.9);
    });
  }
}

function shadeInt(color: number, amount: number): number {
  const k = 1 + amount;
  const ch = (n: number) => Math.min(255, Math.round(((color >> n) & 255) * k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// ==================== Cabeças ====================

function darkEye(c: Ctx, x: number, y: number, color: number, r = 2): void {
  ell(c, x, y, r, r * 1.1);
  c.fillStyle = shade(color, 0.1);
  c.fill();
  c.strokeStyle = 'rgba(10,8,12,0.8)';
  c.lineWidth = 0.9;
  c.stroke();
  ell(c, x + 0.4, y, r * 0.38, r * 0.85);
  c.fillStyle = '#0b0b12';
  c.fill();
}

/** Desenha a cabeça se for de uma criatura; retorna false para as cabeças humanas comuns. */
export function drawCreatureHead(c: Ctx, L: Look, sway: number, face: () => void): boolean {
  switch (L.head) {
    case 'wolf':
    case 'tiger':
    case 'bear':
    case 'stag':
      beastHead(c, L, L.head, sway);
      return true;
    case 'dragon':
      dragonHead(c, L, sway);
      return true;
    case 'demon':
      // Chifres curvos atrás, rosto fechado à frente
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 4, -43);
        c.quadraticCurveTo(s * 15, -46, s * 14, -59);
        c.quadraticCurveTo(s * 9, -52, s * 1, -47);
        c.closePath();
        paint(c, 0x2a1a1c, -59, -43, 1.3);
        line(c, rgba(L.glow, 0.9), 1, [s * 10, -48, s * 13, -54]);
      }
      earPair(c, L.skin, 8, -39, 8);
      if (L.hair) {
        c.beginPath();
        c.moveTo(4, -47);
        c.quadraticCurveTo(-15, -48, -12, -30);
        c.quadraticCurveTo(-12 - sway, -22, -8 - sway, -20);
        c.quadraticCurveTo(-3, -28, 0, -30);
        c.closePath();
        paint(c, L.hair, -47, -20, 1.3);
      }
      ell(c, 0, -36, 9.8, 9.6);
      paint(c, L.skin, -46, -26, 1.5);
      if (L.hair) {
        c.beginPath();
        c.arc(0, -37, 10.2, Math.PI, Math.PI * 1.95);
        c.quadraticCurveTo(4, -41, 0, -40);
        c.quadraticCurveTo(-6, -40, -10.2, -35);
        c.closePath();
        paint(c, L.hair, -47, -36, 1.1);
      }
      glowDot(c, 1.2, -35.5, 2, L.eyes);
      glowDot(c, 6.6, -35.5, 2, L.eyes);
      line(c, shade(L.skin, -0.75), 1.6, [-1.4, -39.6, 2.8, -37.6]);
      line(c, shade(L.skin, -0.75), 1.6, [5, -37.6, 9, -39.6]);
      line(c, shade(L.skin, -0.75), 1.4, [0.6, -30.6, 4, -29.8, 7.4, -30.8]);
      c.fillStyle = shade(BONE, 0.4);
      for (const x of [1.4, 6.2]) {
        poly(c, [x - 0.8, -30.4, x, -27.8, x + 0.8, -30.2]);
        c.fill();
      }
      return true;
    case 'dwarf':
      dwarfHead(c, L, sway, face);
      return true;
    case 'harpy':
    case 'halo':
      hairedHead(c, L, sway, face);
      return true;
    case 'flame':
    case 'ice':
    case 'storm':
    case 'water':
    case 'wind':
      elementHead(c, L, L.head, sway);
      return true;
    default:
      return false;
  }
}

function earPair(c: Ctx, color: number, x: number, y: number, len: number): void {
  for (const s of [-1, 1]) {
    poly(c, [s * x, y - 1, s * (x + len), y - 6, s * (x - 0.5), y + 5]);
    paint(c, color, y - 6, y + 5, 1.1);
  }
}

function beastHead(c: Ctx, L: Look, kind: 'wolf' | 'tiger' | 'bear' | 'stag', sway: number): void {
  if (kind === 'stag') {
    for (const s of [-1, 1]) {
      for (const [col, lw] of [[shade(0x8b6b43, -0.7), 4], [shade(0x8b6b43, 0.3), 2]] as const) {
        line(c, col, lw, [s * 3, -44, s * 9, -52, s * 8, -62]);
        line(c, col, lw, [s * 9, -52, s * 17, -57]);
        line(c, col, lw, [s * 9, -57, s * 14, -64]);
      }
      glowDot(c, s * 8, -62, 1.6, L.glow);
    }
  }
  // Juba
  if (kind === 'wolf' || kind === 'bear') {
    c.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * 0.55 + (i / 12) * Math.PI * 1.15;
      const r = i % 2 ? 15.5 : 11.5;
      c.lineTo(-1 + Math.cos(a) * r - (i % 2 ? sway * 0.3 : 0), -35.5 + Math.sin(a) * r);
    }
    c.closePath();
    paint(c, L.hair, -50, -22, 1.3);
  }
  // Orelhas
  for (const [x, back] of [[-6.5, 1], [5, 0]]) {
    if (kind === 'bear' || kind === 'tiger') {
      ell(c, x, -45, 3.8, 3.8);
      paint(c, L.skin, -49, -41, 1.3);
      ell(c, x, -44.6, 1.8, 1.8);
      c.fillStyle = shade(kind === 'tiger' ? L.trim : L.hair, 0);
      c.fill();
    } else {
      poly(c, [x - 3.6, -42, x - 1 - back * 2, -54, x + 3.6, -43]);
      paint(c, L.skin, -54, -42, 1.3);
      poly(c, [x - 1.4, -43.5, x - 0.8 - back * 1.4, -50, x + 1.8, -43.8]);
      c.fillStyle = shade(L.hair, -0.2);
      c.fill();
    }
  }
  ell(c, 0, -36.5, 10, 9.4);
  paint(c, L.skin, -46, -27, 1.5);
  // Focinho
  const long = kind === 'wolf' ? 17 : kind === 'stag' ? 16 : 13.5;
  c.beginPath();
  c.moveTo(3, -38.5);
  c.quadraticCurveTo(long - 3, -38, long, -34.5);
  c.quadraticCurveTo(long, -30, long - 5, -29.4);
  c.quadraticCurveTo(4, -27.4, 1, -31);
  c.closePath();
  paint(c, kind === 'tiger' ? L.trim : shadeInt(L.skin, 0.16), -38, -28, 1.2);
  ell(c, long - 1, -35, 2, 1.6);
  c.fillStyle = '#17110f';
  c.fill();
  line(c, 'rgba(20,12,8,0.75)', 1, [long - 2, -31.6, 7, -30.4]);
  if (kind !== 'stag') {
    c.fillStyle = '#fffdf4';
    for (const x of [8, 11]) {
      poly(c, [x - 1, -31, x, -27.6, x + 1, -31.2]);
      c.fill();
    }
  }
  if (kind === 'tiger') {
    for (const p of [[-8, -41, -3, -39.5], [-9.4, -37, -4, -36.4], [-8, -32.5, -3.6, -33.4], [-1, -46, 0, -42], [3, -45.6, 3, -42]]) {
      line(c, shade(L.hair, 0), 1.8, p);
    }
  }
  darkEye(c, 3.6, -39, L.eyes, 2);
  line(c, 'rgba(15,10,8,0.8)', 1.4, [0.6, -42, 6.2, -40.6]);
  if (kind === 'stag') glowDot(c, 1, -44, 1.8, L.glow);
}

function dragonHead(c: Ctx, L: Look, sway: number): void {
  for (const [x, d] of [[-5, -1], [3, 0]]) {
    c.beginPath();
    c.moveTo(x - 2.5, -43);
    c.quadraticCurveTo(x - 8 + d, -49, x - 14 + d - sway * 0.2, -55);
    c.quadraticCurveTo(x - 4, -53, x + 2.6, -44.5);
    c.closePath();
    paint(c, BONE, -55, -43, 1.2);
  }
  for (const y of [-42, -36, -30]) {
    poly(c, [-8, y - 2, -15, y - 3.4, -8, y + 3]);
    paint(c, L.trim, y - 3, y + 3, 0.9);
  }
  c.beginPath();
  c.moveTo(-9.5, -34);
  c.quadraticCurveTo(-10, -47, 1, -46.5);
  c.quadraticCurveTo(7, -46, 9, -41.5);
  c.quadraticCurveTo(17, -41, 18, -36);
  c.quadraticCurveTo(17.5, -31, 9, -30.4);
  c.quadraticCurveTo(-7, -25, -9.5, -34);
  c.closePath();
  paint(c, L.skin, -47, -27, 1.5);
  line(c, shade(L.skin, -0.75), 1.2, [17, -34, 10, -33.4, 5, -34.6]);
  c.fillStyle = shade(BONE, 0.4);
  for (const x of [9, 12, 15]) {
    poly(c, [x - 1, -33.8, x, -31, x + 1, -34]);
    c.fill();
  }
  ell(c, 16, -38.4, 0.9, 0.7);
  c.fillStyle = '#1a0505';
  c.fill();
  glowDot(c, 4.6, -39.6, 2.1, L.eyes);
  line(c, shade(L.skin, -0.75), 1.7, [1, -43, 8, -41]);
}

function dwarfHead(c: Ctx, L: Look, sway: number, face: () => void): void {
  ell(c, 0, -36, 10, 9.6);
  paint(c, L.skin, -46, -26, 1.5);
  face();
  // Nariz de respeito
  ell(c, 5.4, -32.6, 2.6, 2.2);
  paint(c, shadeInt(L.skin, -0.06), -35, -30, 0.9);
  // Barba trançada, cobrindo o peito
  c.beginPath();
  c.moveTo(-9.6, -36);
  c.quadraticCurveTo(-11, -22, -4 - sway * 0.4, -13);
  c.lineTo(1, -16);
  c.lineTo(5 - sway * 0.2, -11.5);
  c.quadraticCurveTo(11.5, -21, 9.8, -34);
  c.quadraticCurveTo(8, -29, 4.8, -29.6);
  c.quadraticCurveTo(1, -28.6, -2, -31);
  c.quadraticCurveTo(-7, -31, -9.6, -36);
  c.closePath();
  paint(c, L.hair, -34, -12, 1.3);
  for (const [x, y] of [[-2.6, -16.5], [4.4, -15]]) {
    rr(c, x - 1.8, y - 1.4, 3.6, 2.8, 0.8);
    paint(c, L.trim, y - 1, y + 1, 0.7);
  }
  line(c, shade(L.hair, -0.4), 0.9, [-4, -28, -3, -19]);
  line(c, shade(L.hair, -0.4), 0.9, [4, -27, 4.6, -18]);
  // Elmo com rebites; engenheiro e mestre-cervejeiro usam gorro
  const soft = L.weapon === 'tankard';
  c.beginPath();
  c.arc(0, -38, 11.2, Math.PI - 0.05, Math.PI * 2 + 0.05);
  c.quadraticCurveTo(0, -42.5, -11.2, -37);
  c.closePath();
  paint(c, soft ? L.primary : STEEL, -49, -37, 1.4);
  line(c, shade(L.trim, 0), 2.4, [-11, -37.6, 0, -41.4, 11, -38]);
  if (L.weapon === 'wrench' || L.weapon === 'cannon') {
    for (const x of [1, 7]) {
      ell(c, x, -42, 3, 2.6);
      paint(c, 0x8be0ff, -45, -39, 1.2);
    }
  } else if (!soft) {
    for (const s of [-1, 1]) {
      poly(c, [s * 8, -43, s * 16, -50, s * 11, -39]);
      paint(c, BONE, -50, -39, 1.1);
    }
  }
}

function hairedHead(c: Ctx, L: Look, sway: number, face: () => void): void {
  c.beginPath();
  c.moveTo(5, -46);
  c.quadraticCurveTo(-15, -48, -12, -32);
  c.quadraticCurveTo(-13 - sway, -24, -9 - sway, -20);
  c.quadraticCurveTo(-3, -22, 0, -28);
  c.closePath();
  paint(c, L.hair, -47, -20, 1.4);
  ell(c, 0, -36, 9.6, 9.6);
  paint(c, L.skin, -46, -26, 1.5);
  face();
  c.beginPath();
  c.arc(0, -36, 10.6, Math.PI - 0.1, Math.PI * 2 + 0.1);
  c.quadraticCurveTo(5, -40.5, 0, -39.5);
  c.quadraticCurveTo(-6, -38, -10.6, -35);
  c.closePath();
  paint(c, L.hair, -47, -34, 1.4);
  if (L.head === 'harpy') {
    for (const [x, a] of [[-6, -0.8], [-2, -0.35], [2, 0.05]]) {
      at(c, x, -45, a, () => {
        ell(c, 0, -6, 2.2, 7);
        paint(c, L.trim, -13, 1, 0.9);
      });
    }
    poly(c, [7, -34.5, 13, -32, 7, -30.6]);
    paint(c, 0xf0b030, -34, -30, 1);
    return;
  }
  line(c, shade(L.trim, 0), 1.6, [-9.8, -37.8, 0, -41, 10, -38.6]);
  for (const [w, a] of [[4.4, 0.4], [1.8, 1]]) {
    c.beginPath();
    c.ellipse(0, -52, 9.5, 2.9, -0.06, 0, Math.PI * 2);
    c.strokeStyle = rgba(0xffe88a, a);
    c.lineWidth = w;
    c.stroke();
  }
}

function elementHead(c: Ctx, L: Look, kind: 'flame' | 'ice' | 'storm' | 'water' | 'wind', sway: number): void {
  const tuft = (pts: Array<[number, number, number]>, color: number) => {
    for (const [x, h, a] of pts) {
      at(c, x, -40, a - sway * 0.04, () => {
        c.beginPath();
        c.moveTo(-4, 2);
        c.quadraticCurveTo(-5, -h * 0.5, 0, -h);
        c.quadraticCurveTo(4.6, -h * 0.45, 4, 2);
        c.closePath();
        paint(c, color, -h, 2, 1.1);
      });
    }
  };
  if (kind === 'flame') {
    tuft([[-8, 15, -0.75], [-3, 24, -0.32], [3, 21, 0.1], [7, 13, 0.55]], L.primary);
    tuft([[-3, 15, -0.3], [3, 13, 0.1]], L.trim);
  } else if (kind === 'ice') {
    for (const [x, h, a] of [[-8, 13, -0.7], [-3, 21, -0.28], [3, 24, 0.06], [7, 14, 0.5]]) {
      at(c, x, -40, a, () => {
        poly(c, [-3.4, 1, -2.6, -h * 0.7, 0, -h, 2.6, -h * 0.7, 3.4, 1]);
        paint(c, L.skin, -h, 1, 1.1);
        line(c, 'rgba(255,255,255,0.85)', 0.9, [-0.8, -1, -0.8, -h * 0.75]);
      });
    }
  } else if (kind === 'storm') {
    for (const [x, y, r] of [[-9, -44, 7], [0, -48, 8.5], [8, -44, 6.5], [-4, -42, 7]]) {
      ell(c, x - sway * 0.4, y, r, r * 0.85);
      paint(c, L.primary, y - r, y + r, 1.2);
    }
    line(c, '#fff7a8', 1.8, [-7, -47, -11, -54, -7, -55, -10, -62]);
    line(c, '#fff7a8', 1.8, [6, -48, 10, -55, 6, -56, 9, -62]);
  } else if (kind === 'water') {
    c.beginPath();
    c.moveTo(8, -42);
    c.quadraticCurveTo(4, -56, -8, -54);
    c.quadraticCurveTo(-18 - sway, -52, -17 - sway, -42);
    c.quadraticCurveTo(-13, -47, -9, -34);
    c.closePath();
    paint(c, L.primary, -56, -34, 1.3);
    line(c, 'rgba(255,255,255,0.8)', 1.2, [-14, -47, -8, -51, 0, -50]);
  } else {
    for (const [r, y] of [[13, -46], [9, -51], [5, -56]]) {
      c.beginPath();
      c.ellipse(-sway * 0.5, y, r, r * 0.34, -0.1, 0, Math.PI * 1.7);
      c.strokeStyle = shade(L.trim, 0);
      c.lineWidth = 2;
      c.stroke();
    }
  }
  ell(c, 0, -36, 9.4, 9);
  paint(c, L.skin, -45, -27, 1.4);
  glowDot(c, 1.2, -36, 2.2, L.eyes);
  glowDot(c, 6.6, -36, 2.2, L.eyes);
}

// ==================== Corpo elemental ====================

/** Tronco de energia que se desfaz em cauda no lugar das pernas. */
export function drawElementBody(c: Ctx, L: Look, sway: number): void {
  const w = 9.5 * (L.bulk ?? 1);
  const halo = c.createRadialGradient(0, -18, 2, 0, -18, 26);
  halo.addColorStop(0, rgba(L.glow, 0.5));
  halo.addColorStop(1, rgba(L.glow, 0));
  c.fillStyle = halo;
  ell(c, 0, -18, 26, 26);
  c.fill();
  c.beginPath();
  c.moveTo(-w, -26);
  c.quadraticCurveTo(0, -31, w, -26);
  c.quadraticCurveTo(w * 1.1, -14, w * 0.5, -6);
  c.quadraticCurveTo(w * 0.35, -2, 3 - sway, 2);
  c.quadraticCurveTo(0, -3, -4 - sway, 0);
  c.quadraticCurveTo(-3, -4, -9 - sway * 1.5, -2);
  c.quadraticCurveTo(-w * 0.95, -10, -w, -26);
  c.closePath();
  paint(c, L.primary, -30, 0, 1.4);
  c.beginPath();
  c.moveTo(-w * 0.45, -22);
  c.quadraticCurveTo(2, -26, w * 0.6, -21);
  c.quadraticCurveTo(w * 0.4, -10, -1 - sway * 0.5, -4);
  c.quadraticCurveTo(-w * 0.5, -12, -w * 0.45, -22);
  c.closePath();
  c.fillStyle = rgba(L.trim, 0.45);
  c.fill();
  glowDot(c, 1.5, -18, 3.4, L.glow);
}

// ==================== Armas ====================

export function drawExtraWeapon(c: Ctx, w: ExtraWeapon, L: Look, pull: number): void {
  switch (w) {
    case 'none':
      glowDot(c, 0, -2, 4.4, L.glow);
      break;
    case 'claws':
      for (const d of [-3, 0, 3]) {
        c.beginPath();
        c.moveTo(d - 1.3, -1);
        c.quadraticCurveTo(d - 1, -8, d + 3, -12);
        c.quadraticCurveTo(d + 2.4, -6, d + 1.3, -1);
        c.closePath();
        paint(c, BONE, -12, 0, 0.9);
      }
      break;
    case 'hammer':
      line(c, shade(WOOD, -0.7), 4.4, [0, 7, 0, -20]);
      line(c, shade(WOOD, 0.1), 2.4, [0, 7, 0, -20]);
      rr(c, -11, -30, 22, 12, 2);
      paint(c, STEEL, -30, -18, 1.5);
      rr(c, -3.4, -31, 6.8, 14, 1);
      paint(c, L.trim, -31, -17, 1.1);
      glowDot(c, 0, -24, 2, L.glow);
      break;
    case 'wrench':
      line(c, shade(DARK_STEEL, -0.6), 4.6, [0, 5, 0, -13]);
      line(c, shade(STEEL, 0), 2.6, [0, 5, 0, -13]);
      c.beginPath();
      c.arc(0, -17, 5, Math.PI * 0.75, Math.PI * 2.25);
      c.strokeStyle = shade(DARK_STEEL, -0.6);
      c.lineWidth = 5;
      c.stroke();
      c.strokeStyle = shade(STEEL, 0.1);
      c.lineWidth = 3;
      c.stroke();
      break;
    case 'trident':
      line(c, shade(DARK_STEEL, -0.7), 4, [0, 14, 0, -22]);
      line(c, shade(DARK_STEEL, 0.3), 2.1, [0, 14, 0, -22]);
      line(c, shade(L.trim, -0.1), 2.6, [-7, -30, -6, -22, 6, -22, 7, -30]);
      line(c, shade(L.trim, 0.2), 2.6, [0, -22, 0, -33]);
      glowDot(c, 0, -33, 2.4, L.glow);
      break;
    case 'tankard':
      rr(c, -5, -11, 10, 12, 1.6);
      paint(c, WOOD, -11, 1, 1.3);
      for (const y of [-8, -2]) line(c, shade(L.trim, 0), 1.5, [-5, y, 5, y]);
      c.beginPath();
      c.arc(6.5, -5, 3.6, -1.4, 1.4);
      c.strokeStyle = shade(WOOD, -0.4);
      c.lineWidth = 2;
      c.stroke();
      for (const [x, r] of [[-3.4, 2.8], [0.4, 3.4], [3.8, 2.6]]) {
        ell(c, x, -12, r, r * 0.9);
        paint(c, 0xfffaf0, -15, -9, 0.8);
      }
      break;
    case 'scythe':
      line(c, shade(WOOD, -0.75), 4, [0, 14, 0, -26]);
      line(c, shade(WOOD, 0), 2.1, [0, 14, 0, -26]);
      c.beginPath();
      c.moveTo(-2, -27);
      c.quadraticCurveTo(12, -34, 22, -19);
      c.quadraticCurveTo(10, -26, -1, -20);
      c.closePath();
      paint(c, STEEL, -33, -19, 1.2);
      line(c, rgba(L.glow, 0.95), 1.3, [3, -28, 12, -27, 19, -21]);
      glowDot(c, 0, -24, 2.2, L.glow);
      break;
    case 'cannon':
      at(c, 0, 0, 0, () => {
        rr(c, -11, -6, 27, 11, 3);
        paint(c, DARK_STEEL, -6, 5, 1.6);
        for (const x of [-7, 3, 11]) {
          rr(c, x, -7, 3.6, 13, 1);
          paint(c, L.trim, -7, 6, 0.9);
        }
        ell(c, 16, -0.5, 2.6, 5.6);
        c.fillStyle = '#120d0a';
        c.fill();
        if (pull > 0.5) {
          glowDot(c, 20, -0.5, 7, 0xffb13d);
          poly(c, [17, -4, 30, -7, 26, -0.5, 31, 6, 17, 3]);
          c.fillStyle = 'rgba(255,220,130,0.9)';
          c.fill();
        }
      });
      break;
  }
}

// ==================== Criaturas completas ====================

/** Dragão jovem em voo. */
export function drawWhelp(c: Ctx, pose: Pose, level: number): void {
  const elite = level > 1;
  const phase = pose.t * Math.PI * 2;
  const skin = elite ? 0x8f1d2c : 0xd9622a;
  const wing = elite ? 0xffa62b : 0x9a3412;
  const belly = elite ? 0xffd27a : 0xf5cf8a;
  const attack = pose.kind === 'attack';
  c.translate(attack ? pose.t * 3 : 0, -Math.sin(phase) * 2.6);
  c.save();
  c.translate(-2, 2);
  drawWings(c, 'bat', wing, elite ? 1.28 : 1.05, Math.sin(phase) * 0.45);
  c.restore();
  // Cauda
  c.beginPath();
  c.moveTo(-5, -17);
  c.quadraticCurveTo(-17, -4, -27, -11);
  c.quadraticCurveTo(-19, -13, -7, -25);
  c.closePath();
  paint(c, skin, -25, -5, 1.4);
  poly(c, [-24, -14, -33, -13, -25, -7]);
  paint(c, 0xffc24a, -14, -7, 1);
  // Corpo e barriga
  ell(c, 0, -21, 10.5, 11.5, 0.2);
  paint(c, skin, -33, -10, 1.5);
  ell(c, 3.4, -20, 5.8, 8.6, 0.2);
  paint(c, belly, -29, -11, 0.9);
  for (const y of [-25, -21, -17]) line(c, shade(belly, -0.35), 0.9, [-0.6, y, 8, y + 0.5]);
  for (const x of [-3, 4]) {
    line(c, shade(skin, -0.7), 6, [x, -12, x + 1, -5]);
    line(c, shade(skin, 0), 3.8, [x, -12, x + 1, -5]);
    line(c, shade(BONE, 0), 1.3, [x + 1, -4, x + 4, -3]);
  }
  c.save();
  c.translate(3, 0);
  c.scale(1.08, 1.08);
  dragonHead(c, { skin, trim: 0xffc24a, eyes: 0xfff04a } as Look, 0);
  c.restore();
  if (attack && pose.t > 0.25) {
    for (const [x, r] of [[26, 5], [32, 7]]) glowDot(c, x, -38, r, x > 30 ? 0xff6a1a : 0xffd27a);
  }
}

export function drawBat(c: Ctx, pose: Pose): void {
  const flap = Math.sin(pose.t * Math.PI * 2) * 0.7;
  c.translate(0, -2 - flap * 3);
  drawWings(c, 'bat', 0x5f0f22, 0.72, flap);
  ell(c, 0, -22, 6, 7);
  paint(c, 0x2a0a13, -29, -15, 1.3);
  for (const s of [-1, 1]) {
    poly(c, [s * 1.5, -28, s * 5, -36, s * 6, -26]);
    paint(c, 0x2a0a13, -36, -26, 1.1);
  }
  glowDot(c, -1, -24, 1.7, 0xff2d55);
  glowDot(c, 3.4, -24, 1.7, 0xff2d55);
  c.fillStyle = '#fff';
  for (const x of [0, 3]) {
    poly(c, [x - 0.9, -20, x, -17, x + 0.9, -20]);
    c.fill();
  }
}

export function drawTurret(c: Ctx, pose: Pose): void {
  const recoil = pose.kind === 'attack' ? Math.max(0, 1 - pose.t * 1.6) * 4 : 0;
  for (const x of [-12, 0, 12]) {
    line(c, shade(DARK_STEEL, -0.7), 5, [0, -14, x, 0]);
    line(c, shade(DARK_STEEL, 0.2), 2.8, [0, -14, x, 0]);
  }
  ell(c, 0, -17, 9.5, 7);
  paint(c, 0xc9962e, -24, -10, 1.5);
  rr(c, -9, -33, 17, 16, 3);
  paint(c, 0x6b7280, -33, -17, 1.5);
  for (const y of [-29, -22]) {
    rr(c, 2 - recoil, y - 2.6, 19, 5.2, 1.6);
    paint(c, DARK_STEEL, y - 3, y + 3, 1.2);
    rr(c, 17 - recoil, y - 3.4, 4, 6.8, 1);
    paint(c, 0xc9962e, y - 3, y + 3, 1);
  }
  glowDot(c, -4, -26, 2.8, 0xffb13d);
  line(c, shade(0x991b1b, 0), 1.6, [-8, -33, -8, -45]);
  poly(c, [-8, -45, 2, -41.5, -8, -38]);
  paint(c, 0xb91c1c, -45, -38, 1);
  if (pose.kind === 'attack' && pose.t < 0.5) glowDot(c, 24, -25, 6, 0xffd27a);
}
