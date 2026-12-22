import Phaser from 'phaser';
import { SpellVisual } from '../../data/types';
import { AbilityFxEvent } from '../core/EventBus';
import type { SpellFx } from './SpellFx';

const TEX = 0.5;
const GROUND = 0.55;
const TAU = Math.PI * 2;
const FIRE = [0xffe08a, 0xff9a2a, 0xff4a1a];

interface Cast {
  fx: SpellFx;
  scene: Phaser.Scene;
  x: number;
  y: number;
  /** posição de quem conjurou */
  ox: number;
  oy: number;
  r: number;
  color: number;
  /** magia de nível 2 */
  big: boolean;
}

/** Desenha a assinatura visual de uma magia no ponto de impacto. */
export function castSignature(fx: SpellFx, visual: SpellVisual, ev: AbilityFxEvent): void {
  SIGNATURES[visual]({
    fx,
    scene: fx.scene,
    x: ev.x,
    y: ev.y,
    ox: ev.targetX ?? ev.x,
    oy: ev.targetY ?? ev.y,
    r: Phaser.Math.Clamp(ev.radius, 52, 150),
    color: ev.color,
    big: Boolean(ev.empowered),
  });
}

/** Agenda parte do efeito preservando o brilho reduzido do momento da conjuração. */
function later(k: Cast, delay: number, run: () => void): void {
  const dim = k.fx.dim;
  k.scene.time.delayedCall(delay, () => {
    const current = k.fx.dim;
    k.fx.dim = dim;
    run();
    k.fx.dim = current;
  });
}

/** Pontos distribuídos em um círculo achatado no chão. */
function around(k: Cast, n: number, dist: number, run: (x: number, y: number, i: number, angle: number) => void, spin = 0): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + spin;
    run(k.x + Math.cos(a) * dist, k.y + 10 + Math.sin(a) * dist * GROUND, i, a);
  }
}

/** Objeto que brota do chão, permanece um instante e some. */
function sprout(k: Cast, key: string, x: number, y: number, color: number, height: number, hold: number, tilt = 0, additive = true): void {
  const img = k.fx.image(x, y, key, color, 32, additive).setOrigin(0.5, 1).setAngle(tilt);
  const s = height / (img.height || 1);
  img.setScale(s * 0.9, 0);
  k.scene.tweens.add({ targets: img, scaleY: s, scaleX: s, duration: 170, ease: 'Back.easeOut' });
  k.fx.fade(img, 320, { scaleY: s * 0.3 }, 'Quad.easeIn', 170 + hold);
}

/** Labareda em três tons, como as chamas dos personagens. */
function blaze(k: Cast, x: number, y: number, height: number, hold: number): void {
  const tilt = Phaser.Math.Between(-10, 10);
  sprout(k, 'fx_flame', x, y, 0xe8380d, height, hold, tilt, false);
  sprout(k, 'fx_flame', x, y - 1, 0xff9a1f, height * 0.7, hold, tilt * 0.7, false);
  sprout(k, 'fx_flame', x, y - 2, 0xfff0a0, height * 0.4, hold, 0, false);
}

function flames(k: Cast, x: number, y: number, count: number, size = 0.9, colors = FIRE): void {
  k.fx.burst(x, y, 'fx_flame', { color: colors, count, speed: [30, 110], angle: [-115, -65], life: 720, scale: [size, 0.1], spread: 12 });
}

/** Imagem girando rente ao chão. */
function groundSigil(k: Cast, key: string, color: number, radius: number, duration: number, spin: number): void {
  const box = k.scene.add.container(k.x, k.y + 12).setScale(1, GROUND).setDepth(6);
  const img = k.scene.add.image(0, 0, key).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  const s = (radius * 2) / img.width;
  img.setScale(s * 0.3);
  box.add(img);
  k.scene.tweens.add({ targets: img, scale: s, alpha: k.fx.dim, duration: 240, ease: 'Back.easeOut' });
  k.scene.tweens.add({ targets: img, angle: spin, duration, ease: 'Sine.easeOut' });
  k.scene.tweens.add({ targets: img, alpha: 0, delay: duration * 0.65, duration: duration * 0.35, onComplete: () => box.destroy() });
}

/** Raio irregular do céu até o chão. */
function bolt(k: Cast, x: number, y: number, color: number, width: number): void {
  const g = k.scene.add.graphics().setDepth(35).setBlendMode(Phaser.BlendModes.ADD).setAlpha(Math.min(1, k.fx.dim * 1.2));
  const points: Phaser.Math.Vector2[] = [];
  const top = y - 300;
  const lean = Phaser.Math.Between(-50, 50);
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const jitter = i === 9 ? 0 : Phaser.Math.Between(-17, 17);
    points.push(new Phaser.Math.Vector2(x + lean * (1 - t) + jitter, top + (y - top) * t));
  }
  for (const [w, c, a] of [[width * 3.2, color, 0.3], [width * 1.5, color, 0.8], [width * 0.6, 0xffffff, 1]] as const) {
    g.lineStyle(w, c, a).strokePoints(points);
  }
  const fork = points[5];
  g.lineStyle(width * 0.7, color, 0.8).lineBetween(fork.x, fork.y, fork.x + lean + 26, fork.y + 48);
  k.scene.tweens.add({ targets: g, alpha: { from: g.alpha, to: 0.25 }, duration: 55, yoyo: true, repeat: 1, onComplete: () => {
    k.scene.tweens.add({ targets: g, alpha: 0, duration: 130, onComplete: () => g.destroy() });
  } });
  k.fx.flash(x, y, color, 46, 240);
  k.fx.burst(x, y, 'fx_spark', { color: [color, 0xffffff], count: 7, speed: [60, 190], life: 340, scale: [0.6, 0], spin: true });
}

/** Objeto caindo em diagonal, com rastro, até explodir. */
function fall(k: Cast, key: string, tx: number, ty: number, size: number, color: number, duration: number, onHit: () => void, dx = 150, additive = false): void {
  const img = k.fx.image(tx + dx, ty - 320, key, color, 35, additive).setScale(size);
  const glow = k.fx.image(img.x, img.y, 'fx_glow', FIRE[1], 34).setScale(size * 1.6);
  let last = 0;
  k.scene.tweens.add({
    targets: [img, glow],
    x: tx,
    y: ty,
    duration,
    ease: 'Quad.easeIn',
    onUpdate: (_t, target) => {
      if (target !== img || k.scene.time.now - last < 26) return;
      last = k.scene.time.now;
      img.angle += 14;
      k.fx.burst(img.x, img.y, 'fx_flame', { color: FIRE, count: 2, speed: [10, 50], life: 380, scale: [size * 1.5, 0.1], spin: true });
    },
    onComplete: () => {
      img.destroy();
      glow.destroy();
      onHit();
    },
  });
}

function explosion(k: Cast, x: number, y: number, r: number): void {
  k.fx.flash(x, y, 0xffd27a, r * 1.3, 340);
  k.fx.groundRing(x, y, 0xff9a2a, r * 1.1, 460);
  k.fx.burst(x, y, 'fx_flame', { color: FIRE, count: 16, speed: [60, 210], life: 620, scale: [1.1, 0.1], spin: true });
  k.fx.burst(x, y, 'fx_rock', { color: [0x6b4a30, 0x3f2d20], count: 9, speed: [100, 240], angle: [-150, -30], gravity: 480, life: 720, scale: [0.6, 0.35], spin: true, additive: false });
  k.fx.burst(x, y, 'fx_smoke', { color: 0x3a2f2a, count: 8, speed: [20, 80], life: 950, scale: [0.6, 1.5], additive: false });
}

export function batSwarm(k: Pick<Cast, 'fx' | 'scene' | 'x' | 'y' | 'r' | 'color'>, count: number): void {
  for (let i = 0; i < count; i++) {
    const bat = k.fx.image(k.x, k.y - 10, 'fx_bat', i % 2 ? k.color : 0xff2d55, 34, false).setScale(0.2);
    const a0 = (i / count) * TAU;
    const state = { t: 0 };
    k.scene.tweens.add({
      targets: state,
      t: 1,
      duration: 820,
      delay: i * 28,
      ease: 'Sine.easeOut',
      onUpdate: () => {
        const a = a0 + state.t * 3.6;
        const d = 12 + state.t * k.r * 0.95;
        bat.setPosition(k.x + Math.cos(a) * d, k.y - 12 - state.t * 30 + Math.sin(a) * d * GROUND);
        bat.setScale(0.5, 0.5 * (0.6 + 0.4 * Math.sin(state.t * 40)));
        bat.setAlpha(1 - state.t * state.t);
      },
      onComplete: () => bat.destroy(),
    });
  }
}

export function starRain(k: Pick<Cast, 'fx' | 'scene' | 'x' | 'y' | 'r' | 'color'>, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const d = k.r * 0.85 * Math.sqrt((i + 0.5) / count);
    const tx = k.x + Math.cos(a) * d;
    const ty = k.y + 10 + Math.sin(a) * d * GROUND;
    const star = k.fx.image(tx + 70, ty - 190, 'fx_lance', i % 2 ? k.color : 0xffffff, 34)
      .setScale(0.6)
      .setRotation(Math.atan2(190, -70));
    k.scene.tweens.add({
      targets: star,
      x: tx,
      y: ty,
      duration: 260,
      delay: i * 45,
      ease: 'Quad.easeIn',
      onComplete: () => {
        star.destroy();
        k.fx.flash(tx, ty, k.color, 26, 220);
        k.fx.burst(tx, ty, 'fx_spark', { color: [k.color, 0xffffff], count: 5, speed: [40, 110], life: 320, scale: [0.5, 0] });
      },
    });
  }
}

const SIGNATURES: Record<SpellVisual, (k: Cast) => void> = {
  meteor(k) {
    groundSigil(k, 'fx_rune', k.color, k.r * 0.8, 900, 80);
    fall(k, 'fx_rock', k.x, k.y, k.big ? 1.7 : 1.3, 0x8a4a2a, 300, () => {
      explosion(k, k.x, k.y, k.r);
      k.fx.crack(k.x, k.y, 0xff6a1a, k.r * 0.9);
      k.scene.cameras.main.shake(170, 0.004);
    });
    if (!k.big) return;
    around(k, 4, k.r * 0.75, (x, y, i) =>
      later(k, 180 + i * 90, () => fall(k, 'fx_rock', x, y, 0.7, 0x8a4a2a, 250, () => {
        k.fx.flash(x, y, 0xff9a2a, 44);
        flames(k, x, y, 6, 1);
      }, 110)), 0.4);
  },

  fire(k) {
    k.fx.flash(k.x, k.y, 0xff6a1a, k.r * 0.8, 260);
    k.fx.crack(k.x, k.y, 0xff6a1a, k.r * 0.7);
    // Duas ondas de labaredas se abrindo do centro
    for (const [wave, n] of [[0.45, 7], [0.92, k.big ? 14 : 10]] as const) {
      later(k, wave * 170, () =>
        around(k, n, k.r * wave, (x, y, i) => {
          blaze(k, x, y + 6, k.big ? 60 : 48, 90 + (i % 3) * 50);
        }, wave));
    }
    flames(k, k.x, k.y, 8, 1);
  },

  breath(k) {
    const dx = k.x - k.ox;
    const dy = k.y - k.oy;
    const n = k.big ? 26 : 18;
    for (let i = 0; i < n; i++) {
      later(k, i * 15, () => {
        const f = k.fx.image(k.ox, k.oy - 20, 'fx_flame', FIRE[i % 3], 34).setScale(0.3).setRotation(Math.atan2(dy, dx) + Math.PI / 2);
        const side = Phaser.Math.FloatBetween(-0.5, 0.5) * k.r * 1.2;
        const len = Math.hypot(dx, dy) || 1;
        k.fx.fade(f, 430, { x: k.x - (dy / len) * side, y: k.y + (dx / len) * side, scale: k.big ? 1.7 : 1.3 }, 'Quad.easeOut');
      });
    }
    later(k, 260, () => {
      k.fx.crack(k.x, k.y, 0xff6a1a, k.r * 0.8);
      k.fx.groundRing(k.x, k.y, 0xff9a2a, k.r, 460);
      around(k, 9, k.r * 0.6, (x, y, i) => blaze(k, x, y + 6, 40 + (i % 3) * 8, 140));
    });
  },

  hellfire(k) {
    groundSigil(k, 'fx_penta', 0xff3b1a, k.r, 1250, 50);
    k.fx.groundRing(k.x, k.y, 0xff2d1a, k.r * 1.05, 520);
    around(k, 5, k.r * 0.86, (x, y, i) =>
      later(k, 110 + i * 60, () => {
        k.fx.lightColumn(x, y, 0xff3b1a, 26, k.big ? 160 : 110, 560);
        blaze(k, x, y + 8, 56, 180);
        flames(k, x, y, 5, 0.9, [0xff9a2a, 0xff2d1a, 0x991b1b]);
      }), -Math.PI / 2);
    later(k, 420, () => {
      k.fx.lightColumn(k.x, k.y, 0xff4a1a, 92, k.big ? 280 : 210, 620);
      flames(k, k.x, k.y, k.big ? 26 : 16, 1.4, [0xffc24a, 0xff3b1a, 0x991b1b]);
    });
  },

  portal(k) {
    groundSigil(k, 'fx_penta', 0xff3b1a, k.r, 1300, -90);
    // Fenda oval aberta no ar
    const y = k.y - 34;
    const dark = k.fx.image(k.x, y, 'fx_disc', 0x1a0308, 31, false).setScale(0);
    const swirl = k.fx.image(k.x, y, 'fx_vortex', 0xff5a1a, 32).setScale(0);
    const rim = k.fx.image(k.x, y, 'fx_ring', 0xffb13d, 33).setScale(0);
    const h = k.big ? 1.2 : 1;
    k.scene.tweens.add({ targets: dark, scaleX: 0.62 * h, scaleY: 0.92 * h, duration: 240, ease: 'Back.easeOut' });
    k.scene.tweens.add({ targets: rim, scaleX: 0.34 * h, scaleY: 0.5 * h, duration: 240, ease: 'Back.easeOut' });
    k.scene.tweens.add({ targets: swirl, scale: 0.32 * h, angle: 420, duration: 950 });
    for (const img of [dark, swirl, rim]) k.fx.fade(img, 240, { scaleX: 0 }, 'Quad.easeIn', 960);
    flames(k, k.x, k.y + 14, 20, 1.1);
  },

  blood(k) {
    const reds = [k.color, 0xff2d2d, 0x991b1b];
    k.fx.flash(k.x, k.y, 0xff1f3d, k.r * 0.9, 300);
    // Essência sugada de volta para o conjurador
    around(k, k.big ? 18 : 12, k.r, (x, y, i) => {
      const drop = k.fx.image(x, y, 'fx_drop', reds[i % 3], 34, false).setScale(0.55).setAlpha(0);
      k.scene.tweens.add({ targets: drop, alpha: 1, duration: 120, delay: i * 14 });
      k.scene.tweens.add({ targets: drop, x: k.x, y: k.y - 18, scale: 0.15, angle: 200, delay: 140 + i * 18, duration: 380, ease: 'Quad.easeIn', onComplete: () => drop.destroy() });
    });
    for (let i = 0; i < 3; i++) k.fx.slash(k.x, k.y - 8, i % 2 ? 0xff5c7a : 0xff1f3d, k.r * (0.6 + i * 0.18), i * 120, 220, 340, i * 70);
    later(k, 480, () => k.fx.burst(k.x, k.y - 16, 'fx_drop', { color: reds, count: 20, speed: [70, 210], angle: [-160, -20], gravity: 420, life: 700, scale: [0.8, 0.3], additive: false }));
  },

  bats(k) {
    k.fx.burst(k.x, k.y, 'fx_smoke', { color: 0x3b0b18, count: 9, speed: [20, 70], life: 760, scale: [0.4, 1.2], additive: false });
    k.fx.runeCircle(k.x, k.y, k.color, k.r * 0.8, 900, -140);
    batSwarm(k, k.big ? 16 : 10);
  },

  blizzard(k) {
    k.fx.groundRing(k.x, k.y, 0xd9f6ff, k.r * 1.1, 620);
    const mist = k.fx.image(k.x, k.y + 6, 'fx_smoke', 0xbfeaff, 7).setScale(0.4);
    k.fx.fade(mist, 1100, { scaleX: (k.r / 32) * 0.8, scaleY: (k.r / 32) * 0.46, angle: 40 });
    // Cristais irrompendo do chão, de dentro para fora
    for (const [ring, n] of [[0, 1], [0.92, k.big ? 13 : 9]] as const) {
      later(k, ring * 230, () =>
        around(k, n, k.r * ring, (x, y, i) =>
          sprout(k, 'fx_ice', x, y + 8, i % 2 ? 0xffffff : 0x9be8ff, (ring === 0 ? 74 : 48) * (k.big ? 1.15 : 1), 380, (x - k.x) * 0.24, false), ring * 2));
    }
    for (let i = 0; i < 3; i++) {
      later(k, i * 170, () =>
        k.fx.burst(k.x + 20, k.y - 95, 'fx_spark', { color: [0xffffff, 0xbfeaff], count: 13, speed: [90, 170], angle: [95, 125], life: 760, scale: [0.4, 0.15], spread: k.r, spin: true }));
    }
  },

  lightning(k) {
    const n = k.big ? 8 : 5;
    // Nuvem carregada sobre a área
    for (const [dx, s] of [[-34, 0.9], [30, 0.95], [0, 1.2]]) {
      const cloud = k.fx.image(k.x + dx, k.y - 175, 'fx_smoke', 0x3b2f6b, 34, false).setScale(0.2).setAlpha(0.9);
      k.scene.tweens.add({ targets: cloud, scale: s * 1.5, duration: 200 });
      k.fx.fade(cloud, 380, {}, 'Linear', 600);
    }
    bolt(k, k.x, k.y, k.color, 5);
    around(k, n, k.r * 0.72, (x, y, i) => later(k, 80 + i * 75, () => bolt(k, x, y, i % 2 ? 0xfff7a8 : k.color, 3.4)), 0.7);
    k.fx.groundRing(k.x, k.y, k.color, k.r, 520);
    k.fx.runeCircle(k.x, k.y, k.color, k.r * 0.9, 1000, 160);
  },

  water(k) {
    const tones = [k.color, 0xffffff];
    for (let i = 0; i < (k.big ? 4 : 3); i++) k.fx.groundRing(k.x, k.y, i % 2 ? 0xffffff : k.color, k.r * (0.7 + i * 0.16), 720, i * 130);
    k.fx.lightColumn(k.x, k.y, k.color, 74, 150, 760);
    // Chafariz e gotas caindo de volta
    k.fx.burst(k.x, k.y, 'fx_drop', { color: tones, count: k.big ? 34 : 24, speed: [130, 250], angle: [-125, -55], gravity: 430, life: 1050, scale: [0.75, 0.35] });
    around(k, 9, k.r * 0.8, (x, y, i) => later(k, 180 + i * 25, () =>
      k.fx.burst(x, y, 'fx_drop', { color: tones, count: 3, speed: [50, 110], angle: [-105, -75], gravity: 250, life: 620, scale: [0.6, 0.2] })));
  },

  wind(k) {
    // Tornado: anéis empilhados girando em desalinho
    const layers = k.big ? 9 : 7;
    for (let i = 0; i < layers; i++) {
      const t = i / layers;
      const s = (0.12 + t * 0.34) * (k.big ? 1.2 : 1);
      const ring = k.fx.image(k.x, k.y + 10 - t * 120, 'fx_vortex', i % 2 ? 0xffffff : k.color, 33).setScale(s, s * 0.4).setAlpha(0);
      const state = { t: 0 };
      const dim = k.fx.dim;
      k.scene.tweens.add({
        targets: state,
        t: 1,
        duration: 1050,
        delay: i * 22,
        onUpdate: () => {
          ring.setX(k.x + Math.sin(state.t * 13 + i * 0.8) * (5 + t * 13));
          ring.setScale(s * (0.75 + 0.35 * Math.abs(Math.sin(state.t * 16 + i))) * (i % 2 ? -1 : 1), s * 0.4);
          ring.setAlpha(dim * Math.min(1, state.t * 6, (1 - state.t) * 3));
        },
        onComplete: () => ring.destroy(),
      });
    }
    for (let i = 0; i < 3; i++) k.fx.slash(k.x, k.y - 14, i % 2 ? 0xffffff : k.color, k.r * (0.55 + i * 0.2), i * 130, 300, 420, i * 90);
    k.fx.burst(k.x, k.y, 'fx_leaf', { color: [k.color, 0xffffff], count: 18, speed: [70, 200], angle: [-160, -20], life: 900, scale: [0.7, 0.2], spin: true });
  },

  quake(k) {
    k.fx.crack(k.x, k.y, k.color, k.r);
    k.scene.cameras.main.shake(150, 0.003);
    k.fx.groundRing(k.x, k.y, k.color, k.r * 1.1, 480);
    // Espinhos de rocha
    around(k, k.big ? 10 : 7, k.r * 0.78, (x, y, i) => later(k, i * 28, () => {
      sprout(k, 'fx_spike', x, y + 8, i % 2 ? 0x9a7a54 : 0x7a5f42, k.big ? 56 : 44, 360, (x - k.x) * 0.2, false);
      k.fx.burst(x, y, 'fx_smoke', { color: 0xa89878, count: 2, speed: [15, 45], life: 560, scale: [0.3, 0.8], additive: false });
    }));
    k.fx.burst(k.x, k.y, 'fx_rock', { color: [0x9a7a54, 0x6b5440], count: 14, speed: [110, 250], angle: [-155, -25], gravity: 520, life: 820, scale: [0.6, 0.35], spin: true, additive: false });
  },

  forge(k) {
    // Martelo incandescente descendo sobre a bigorna
    const hammer = k.fx.image(k.x + 34, k.y - 92, 'fx_hammer', 0xffc24a, 35).setOrigin(0.5, 1).setScale(k.big ? 1.25 : 1).setAngle(62);
    k.scene.tweens.add({ targets: hammer, angle: -18, x: k.x + 8, y: k.y + 6, duration: 220, ease: 'Back.easeIn' });
    k.fx.fade(hammer, 280, {}, 'Linear', 320);
    for (const [dx, dy, s, spin] of [[-26, -8, 0.8, 200], [24, 2, 0.55, -260]]) {
      const gear = k.fx.image(k.x + dx, k.y + dy, 'fx_gear', 0xf0b030, 31, false).setScale(0);
      k.scene.tweens.add({ targets: gear, scale: s, angle: spin, duration: 700 });
      k.fx.fade(gear, 260, {}, 'Linear', 720);
    }
    later(k, 220, () => {
      k.fx.flash(k.x, k.y, 0xffe08a, k.r, 300);
      k.fx.groundRing(k.x, k.y, 0xffb13d, k.r, 460);
      k.fx.burst(k.x, k.y, 'fx_spark', { color: [0xffffff, 0xffd27a, 0xff8a1a], count: k.big ? 44 : 30, speed: [120, 320], angle: [-165, -15], gravity: 560, life: 760, scale: [0.6, 0.1], spin: true });
      if (k.big) around(k, 4, k.r * 0.7, (x, y) => bolt(k, x, y, 0xffe08a, 3));
    });
  },

  cannon(k) {
    // Clarão no cano e obus em arco até o alvo
    k.fx.flash(k.ox, k.oy - 16, 0xffd27a, 40, 180);
    k.fx.burst(k.ox, k.oy - 16, 'fx_smoke', { color: 0xb8ada0, count: 5, speed: [20, 60], life: 620, scale: [0.35, 1], additive: false });
    const shell = k.fx.image(k.ox, k.oy - 18, 'fx_bomb', 0xffffff, 35, false).setScale(k.big ? 0.85 : 0.65);
    const state = { t: 0 };
    k.scene.tweens.add({
      targets: state,
      t: 1,
      duration: 190,
      onUpdate: () => shell.setPosition(k.ox + (k.x - k.ox) * state.t, k.oy - 18 + (k.y - k.oy + 18) * state.t - Math.sin(state.t * Math.PI) * 42),
      onComplete: () => {
        shell.destroy();
        explosion(k, k.x, k.y, k.r);
        k.scene.cameras.main.shake(130, 0.003);
      },
    });
    if (k.big) around(k, 5, k.r * 0.75, (x, y, i) => later(k, 320 + i * 70, () => explosion(k, x, y, 34)));
  },

  souls(k) {
    groundSigil(k, 'fx_rune', k.color, k.r * 0.85, 1200, -120);
    k.fx.lightColumn(k.x, k.y, k.color, 70, k.big ? 210 : 160, 950);
    const n = k.big ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const ghost = k.fx.image(k.x, k.y, i % 3 ? 'fx_ghost' : 'fx_skull', i % 2 ? k.color : 0xd9fff5, 34).setAlpha(0);
      const a0 = (i / n) * TAU;
      const state = { t: 0 };
      const dim = k.fx.dim;
      k.scene.tweens.add({
        targets: state,
        t: 1,
        duration: 1150,
        delay: i * 45,
        ease: 'Sine.easeOut',
        onUpdate: () => {
          const a = a0 + state.t * 4;
          const d = k.r * 0.7 * (1 - state.t * 0.55);
          ghost.setPosition(k.x + Math.cos(a) * d, k.y + 8 + Math.sin(a) * d * GROUND - state.t * 105);
          ghost.setScale(0.5 + state.t * 0.35).setFlipX(Math.sin(a) > 0);
          ghost.setAlpha(dim * Math.min(1, state.t * 5, (1 - state.t) * 2.4));
        },
        onComplete: () => ghost.destroy(),
      });
    }
  },

  shadow(k) {
    // Eclipse: disco negro com coroa, tentáculos e estilhaços
    const y = k.y - 62;
    const corona = k.fx.image(k.x, y, 'fx_glow', k.color, 32).setScale(0);
    const disc = k.fx.image(k.x, y, 'fx_disc', 0x0a0412, 33, false).setScale(0);
    const rim = k.fx.image(k.x, y, 'fx_ring', 0xf0abfc, 34).setScale(0);
    const s = k.big ? 1.25 : 1;
    k.scene.tweens.add({ targets: corona, scale: 1.3 * s, duration: 260, ease: 'Back.easeOut' });
    k.scene.tweens.add({ targets: disc, scale: 0.5 * s, duration: 260, ease: 'Back.easeOut' });
    k.scene.tweens.add({ targets: rim, scale: 0.27 * s, duration: 260, ease: 'Back.easeOut' });
    for (const img of [corona, disc, rim]) k.fx.fade(img, 300, { scale: 0 }, 'Back.easeIn', 520);
    around(k, k.big ? 12 : 8, k.r * 0.8, (x, gy, i) => later(k, i * 26, () => {
      sprout(k, 'fx_spike', x, gy + 8, 0x2a1046, 60, 300, (x - k.x) * -0.3, false);
      k.fx.burst(x, gy, 'fx_glow', { color: k.color, count: 3, speed: [20, 70], angle: [-110, -70], life: 700, scale: [0.35, 0] });
    }));
    k.fx.burst(k.x, k.y, 'fx_smoke', { color: 0x1f0f33, count: 12, speed: [25, 90], life: 900, scale: [0.5, 1.4], additive: false });
  },

  venom(k) {
    const tones = [k.color, 0xd9f99d, 0x4d7c0f];
    const cloud = k.fx.image(k.x, k.y, 'fx_smoke', 0x65a30d, 31, false).setScale(0.4).setAlpha(0.8);
    k.fx.fade(cloud, 1200, { scaleX: (k.r / 32) * 0.8, scaleY: (k.r / 32) * 0.5, angle: 60 });
    k.fx.groundRing(k.x, k.y, k.color, k.r, 620);
    // Bolhas tóxicas que incham e estouram
    around(k, k.big ? 14 : 9, k.r * 0.6, (x, y, i) => {
      const spot = { x: x + Phaser.Math.Between(-14, 14), y: y + Phaser.Math.Between(-8, 8) };
      later(k, i * 55, () => {
        const bubble = k.fx.image(spot.x, spot.y, 'fx_bubble', tones[i % 2], 34).setScale(0.1);
        k.scene.tweens.add({
          targets: bubble,
          scale: 0.55 + (i % 3) * 0.18,
          y: spot.y - 26 - (i % 4) * 9,
          duration: 420,
          ease: 'Sine.easeOut',
          onComplete: () => {
            k.fx.burst(bubble.x, bubble.y, 'fx_drop', { color: tones, count: 5, speed: [40, 100], gravity: 260, life: 420, scale: [0.45, 0.15] });
            bubble.destroy();
          },
        });
      });
    });
    k.fx.burst(k.x, k.y, 'fx_skull', { color: k.color, count: k.big ? 5 : 3, speed: [25, 55], angle: [-105, -75], life: 1100, scale: [0.9, 0.5], spread: k.r * 0.5 });
  },

  howl(k) {
    // Lua cheia atrás do conjurador e ondas sonoras
    const moon = k.fx.image(k.x, k.y - 78, 'fx_disc', 0xfff3c4, 30, false).setScale(0).setAlpha(0.9);
    const halo = k.fx.image(k.x, k.y - 78, 'fx_glow', k.color, 29).setScale(0);
    const s = k.big ? 1.15 : 0.9;
    k.scene.tweens.add({ targets: moon, scale: s * 0.55, duration: 280, ease: 'Back.easeOut' });
    k.scene.tweens.add({ targets: halo, scale: s * 2, duration: 280 });
    for (const img of [moon, halo]) k.fx.fade(img, 380, {}, 'Linear', 700);
    for (let i = 0; i < (k.big ? 6 : 4); i++) {
      later(k, i * 110, () => {
        const wave = k.fx.image(k.x, k.y - 14, 'fx_ring', i % 2 ? 0xffffff : k.color, 33).setScale(0.05);
        k.fx.fade(wave, 560, { scale: (k.r / 62) * TEX * 1.05 });
      });
    }
    k.fx.burst(k.x, k.y, 'fx_claw', { color: [k.color, 0xffffff], count: 10, speed: [70, 170], life: 700, scale: [0.7, 0.2] });
  },

  claws(k) {
    // Três garras enormes rasgando o ar, em cruz no nível 2
    const rend = (angle: number, delay: number) => later(k, delay, () => {
      const claw = k.fx.image(k.x, k.y - 14, 'fx_claw', k.color, 35).setAngle(angle).setScale(k.r / 62, 0.1);
      const core = k.fx.image(k.x, k.y - 14, 'fx_claw', 0xffffff, 36).setAngle(angle).setScale(k.r / 74, 0.1);
      const s = k.r / 62;
      for (const img of [claw, core]) {
        k.scene.tweens.add({ targets: img, scaleY: s, duration: 90, ease: 'Quad.easeOut' });
        k.fx.fade(img, 260, {}, 'Quad.easeIn', 130);
      }
      k.fx.flash(k.x, k.y - 10, k.color, k.r * 0.8, 220);
      k.fx.burst(k.x, k.y - 10, 'fx_drop', { color: [0xdc2626, 0x991b1b], count: 9, speed: [90, 230], gravity: 420, life: 560, scale: [0.6, 0.2], additive: false });
    });
    rend(18, 0);
    rend(-28, 130);
    if (k.big) {
      rend(70, 260);
      k.fx.crack(k.x, k.y, k.color, k.r * 0.7);
    }
  },

  judgement(k) {
    groundSigil(k, 'fx_rune', 0xffe27a, k.r * 0.95, 1250, 100);
    const h = k.big ? 1.55 : 1.2;
    const drop = (x: number, y: number, size: number, delay: number, main: boolean) => {
      const sword = k.fx.image(x, y - 330, 'fx_sword', 0xfff3b0, 35).setOrigin(0.5, 0.94).setScale(size).setVisible(false);
      k.scene.tweens.add({
        targets: sword,
        y: y + 10,
        delay,
        duration: 200,
        ease: 'Quad.easeIn',
        onStart: () => sword.setVisible(true),
        onComplete: () => {
          k.fx.flash(x, y, 0xffd84a, main ? k.r * 0.75 : 34, 260);
          k.fx.groundRing(x, y, 0xffe27a, main ? k.r * 1.1 : 36, 480);
          if (main) {
            k.fx.crack(x, y, 0xffd84a, k.r * 0.75);
            k.fx.lightColumn(x, y, 0xb8891f, 60, 230, 560);
            k.fx.burst(x, y - 10, 'fx_feather', { color: [0xffffff, 0xffe9a8], count: 14, speed: [50, 150], angle: [-160, -20], gravity: 70, life: 1150, scale: [0.75, 0.35], spin: true });
          }
          k.fx.fade(sword, 320, {}, 'Quad.easeIn', 260);
        },
      });
    };
    drop(k.x, k.y, h, 0, true);
    if (k.big) around(k, 6, k.r * 0.85, (x, y, i) => drop(x, y, 0.6, 180 + i * 55, false), 0.5);
  },

  wings(k) {
    // Asas de luz abrindo atrás do conjurador
    const s = k.big ? 0.74 : 0.56;
    for (const side of [-1, 1]) {
      const wing = k.fx.image(k.x + side * 5, k.y - 20, 'fx_wing', k.color, 31).setOrigin(0, 0.72).setScale(0, s * 0.4);
      k.scene.tweens.add({ targets: wing, scaleX: side * s, scaleY: s, duration: 320, ease: 'Back.easeOut' });
      k.fx.fade(wing, 380, { y: k.y - 44 }, 'Quad.easeIn', 560);
    }
    const halo = k.fx.image(k.x, k.y - 72, 'fx_ring', 0xffe88a, 34).setScale(0);
    k.scene.tweens.add({ targets: halo, scaleX: 0.3, scaleY: 0.1, duration: 300, ease: 'Back.easeOut' });
    k.fx.fade(halo, 340, { y: k.y - 100 }, 'Quad.easeIn', 580);
    k.fx.lightColumn(k.x, k.y, k.color, 64, 170, 860);
    k.fx.groundRing(k.x, k.y, k.color, k.r, 640);
    k.fx.burst(k.x, k.y - 90, 'fx_feather', { color: [0xffffff, k.color], count: k.big ? 22 : 14, speed: [15, 55], angle: [40, 140], life: 1500, scale: [0.7, 0.4], spread: k.r * 0.8, spin: true });
  },

  starfall(k) {
    k.fx.runeCircle(k.x, k.y, k.color, k.r * 0.8, 1000, 120);
    starRain(k, k.big ? 14 : 8);
  },
};

/** Reação elemental: os quatro elementos colidindo no alvo. */
export function elementalReaction(fx: SpellFx, x: number, y: number): void {
  fx.flash(x, y - 8, 0xffffff, 58, 260);
  [0xff6a1a, 0x9be8ff, 0xc4a5ff, 0xd6a45a].forEach((color, i) => {
    fx.groundRing(x, y, color, 46 + i * 12, 420, i * 45);
    fx.burst(x, y - 8, 'fx_spark', { color, count: 5, speed: [70, 190], life: 460, scale: [0.7, 0], spin: true });
  });
}
