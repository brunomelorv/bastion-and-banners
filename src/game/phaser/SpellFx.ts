import Phaser from 'phaser';
import { RaceId } from '../../data/types';
import { AbilityFxEvent, ProjectileSnapshot } from '../core/EventBus';
import { batSwarm, castSignature, elementalReaction, starRain } from './RaceSpells';

const ADD = Phaser.BlendModes.ADD;
/** As texturas de efeito são geradas em 2x; 0.5 = tamanho natural. */
const TEX = 0.5;
/** Achatamento dos círculos desenhados no chão. */
const GROUND = 0.55;

interface BurstOpts {
  color: number | number[];
  count: number;
  speed?: [number, number];
  life?: number;
  scale?: [number, number];
  gravity?: number;
  angle?: [number, number];
  spin?: boolean;
  additive?: boolean;
  /** raio (px) da área onde as partículas nascem */
  spread?: number;
}

/** Partícula temática por raça, usada nas curas, buffs e golpes em área. */
const RACE_PARTICLE: Record<RaceId, string> = {
  orcs: 'fx_spark',
  vampires: 'fx_drop',
  elves: 'fx_leaf',
  paladins: 'fx_cross',
  undead: 'fx_skull',
  dwarves: 'fx_gear',
  draconians: 'fx_flame',
  demons: 'fx_flame',
  elementals: 'fx_ice',
  beasts: 'fx_claw',
  darkelves: 'fx_drop',
  celestials: 'fx_feather',
};

/** Magias desenhadas só pela assinatura, sem um efeito base por baixo. */
const NO_BASE = new Set<AbilityFxEvent['effectType']>(['nova', 'summon', 'raise_dead', 'blood_sacrifice']);

/** Efeitos visuais de magias, impactos e mortes. */
export class SpellFx {
  private readonly trail: Phaser.GameObjects.Particles.ParticleEmitter;
  private trailColor = 0xffffff;
  /** instantes das magias recentes, para reduzir o brilho quando há muitas ao mesmo tempo */
  private recentCasts: number[] = [];
  /** brilho dos efeitos sendo criados (menor com muitas magias juntas) */
  dim = 1;
  private readonly projectiles = new Map<
    string,
    { body: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }
  >();

  constructor(readonly scene: Phaser.Scene) {
    this.trail = scene.add
      .particles(0, 0, 'fx_glow', {
        lifespan: 280,
        scale: { start: 0.24, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: { onEmit: () => this.trailColor },
        blendMode: ADD,
        emitting: false,
      })
      .setDepth(24);
  }

  // ==================== Blocos básicos ====================

  burst(x: number, y: number, key: string, o: BurstOpts): void {
    const life = o.life ?? 450;
    const [s0, s1] = o.scale ?? [0.5, 0];
    const spread = o.spread ?? 0;
    const emitter = this.scene.add
      .particles(x, y, key, {
        speed: { min: o.speed?.[0] ?? 40, max: o.speed?.[1] ?? 130 },
        angle: { min: o.angle?.[0] ?? 0, max: o.angle?.[1] ?? 360 },
        x: { min: -spread, max: spread },
        y: { min: -spread * GROUND, max: spread * GROUND },
        lifespan: { min: life * 0.6, max: life },
        scale: { start: s0 * TEX, end: s1 * TEX },
        alpha: { start: Math.min(1, this.dim * 1.3), end: 0 },
        rotate: o.spin ? { start: 0, end: 360 } : 0,
        gravityY: o.gravity ?? 0,
        tint: o.color,
        blendMode: o.additive === false ? Phaser.BlendModes.NORMAL : ADD,
        emitting: false,
      })
      .setDepth(34);
    emitter.explode(o.count);
    this.scene.time.delayedCall(life + 80, () => emitter.destroy());
  }

  image(
    x: number,
    y: number,
    key: string,
    color: number,
    depth: number,
    additive = true
  ): Phaser.GameObjects.Image {
    const img = this.scene.add.image(x, y, key).setTint(color).setDepth(depth).setScale(TEX);
    if (additive) img.setBlendMode(ADD).setAlpha(this.dim);
    return img;
  }

  fade(
    target: Phaser.GameObjects.Image,
    duration: number,
    props: Record<string, unknown> = {},
    ease = 'Quad.easeOut',
    delay = 0
  ): void {
    this.scene.tweens.add({
      targets: target,
      alpha: 0,
      ...props,
      duration,
      delay,
      ease,
      onComplete: () => target.destroy(),
    });
  }

  flash(x: number, y: number, color: number, radius: number, duration = 240): void {
    const img = this.image(x, y, 'fx_glow', color, 33).setScale((radius / 32) * TEX * 0.4);
    this.fade(img, duration, { scale: (radius / 32) * TEX });
  }

  groundRing(x: number, y: number, color: number, radius: number, duration: number, delay = 0): void {
    const s = (radius / 62) * TEX;
    const ring = this.image(x, y + 12, 'fx_ring', color, 6).setScale(s * 0.12, s * 0.12 * GROUND);
    const dim = this.dim;
    if (delay > 0) ring.setAlpha(0);
    this.scene.time.delayedCall(delay, () => {
      if (!ring.active) return;
      ring.setAlpha(dim);
      this.fade(ring, duration, { scaleX: s, scaleY: s * GROUND }, 'Cubic.easeOut');
    });
  }

  /** Círculo rúnico que surge no chão, gira e se desfaz. */
  runeCircle(x: number, y: number, color: number, radius: number, duration: number, spin = 90): void {
    // O container achata o círculo; a imagem gira dentro dele
    const box = this.scene.add.container(x, y + 12).setScale(1, GROUND).setDepth(6);
    const s = (radius / 122) * TEX;
    const rune = this.scene.add.image(0, 0, 'fx_rune').setTint(color).setBlendMode(ADD).setScale(s * 0.3).setAlpha(0);
    box.add(rune);
    this.scene.tweens.add({ targets: rune, angle: spin, duration, ease: 'Sine.easeOut' });
    this.scene.tweens.add({ targets: rune, scale: s, alpha: this.dim, duration: duration * 0.25, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: rune,
      alpha: 0,
      delay: duration * 0.6,
      duration: duration * 0.4,
      onComplete: () => box.destroy(),
    });
  }

  lightColumn(x: number, y: number, color: number, width: number, height: number, duration: number): void {
    const beam = this.image(x, y + 14, 'fx_beam', color, 32).setOrigin(0.5, 1);
    beam.setScale(width / 64, 0.1);
    this.scene.tweens.add({ targets: beam, scaleY: height / 160, duration: duration * 0.25, ease: 'Cubic.easeOut' });
    this.fade(beam, duration * 0.7, { scaleX: 0.05 }, 'Quad.easeIn', duration * 0.3);
  }

  slash(x: number, y: number, color: number, radius: number, from: number, sweep: number, duration: number, delay = 0): void {
    const s = (radius / 60) * TEX;
    const dim = this.dim;
    for (const [tint, k, a] of [[color, 1, 0.95], [0xffffff, 0.86, 0.6]] as const) {
      const img = this.image(x, y, 'fx_slash', tint, 33).setScale(s * k).setAngle(from).setAlpha(0);
      this.scene.time.delayedCall(delay, () => {
        if (!img.active) return;
        img.setAlpha(a * dim);
        this.fade(img, duration, { angle: from + sweep, scale: s * k * 1.12 });
      });
    }
  }

  // ==================== Magias ====================

  castAbility(ev: AbilityFxEvent): void {
    const now = this.scene.time.now;
    this.recentCasts = this.recentCasts.filter((t) => now - t < 900);
    const load = this.recentCasts.length;
    this.recentCasts.push(now);
    this.dim = 1 / (1 + load * 0.4);

    // A camada extra de nível 2 só aparece enquanto a tela não estiver saturada
    if (ev.empowered && load < 3) this.ultimate(ev);
    if (ev.vfx && (load < 5 || NO_BASE.has(ev.effectType))) {
      castSignature(this, ev.vfx, ev);
      // A camada base fica mais discreta para não encobrir a assinatura
      this.dim *= 0.55;
    }
    this.drawSpell(ev);
    this.dim = 1;
  }

  private drawSpell(ev: AbilityFxEvent): void {
    const { x, y, color, radius } = ev;
    const motif = ev.race ? RACE_PARTICLE[ev.race] : 'fx_spark';

    switch (ev.effectType) {
      case 'shield_taunt': {
        this.runeCircle(x, y, color, radius * 0.6, 900, 60);
        this.groundRing(x, y, color, radius, 520);
        this.groundRing(x, y, 0xffffff, radius * 0.8, 420, 120);
        const dome = this.image(x, y - 10, 'fx_shield', color, 32).setScale(0.1);
        this.scene.tweens.add({ targets: dome, scale: 0.85, duration: 220, ease: 'Back.easeOut' });
        this.fade(dome, 380, { scale: 1.05 }, 'Quad.easeIn', 260);
        this.burst(x, y, motif, { color: [color, 0xffffff], count: 16, speed: [70, 170], life: 560, scale: [0.7, 0.1], spin: true });
        break;
      }

      case 'heavy_cleave': {
        const cy = y - 8;
        this.flash(x, cy, color, radius * 0.9);
        this.slash(x, cy, color, radius, -140, 250, 330);
        this.slash(x, cy, color, radius * 0.82, 60, 250, 330, 90);
        this.groundRing(x, y, color, radius, 400);
        if (ev.race === 'paladins') {
          // Julgamento solar: coluna de luz e raios
          this.lightColumn(x, y, color, 74, 190, 620);
          this.runeCircle(x, y, color, radius * 0.8, 800, 120);
        }
        this.burst(x, cy, motif, { color: [color, 0xffffff], count: 24, speed: [90, 240], life: 520, scale: [0.8, 0.1], spin: true });
        this.burst(x, cy, 'fx_glow', { color, count: 14, speed: [60, 190], life: 380, scale: [0.4, 0] });
        break;
      }

      case 'aoe_heal': {
        this.runeCircle(x, y, color, radius * 0.85, 1200, 140);
        this.groundRing(x, y, color, radius, 700);
        this.lightColumn(x, y, color, 86, 170, 900);
        this.burst(x, y + 10, motif, { color: [color, 0xffffff], count: 24, speed: [30, 85], angle: [-105, -75], life: 1000, scale: [0.75, 0.2], spread: radius * 0.65 });
        this.burst(x, y + 10, 'fx_glow', { color, count: 18, speed: [20, 70], angle: [-100, -80], life: 1000, scale: [0.28, 0], spread: radius * 0.7 });
        break;
      }

      case 'single_mega_heal': {
        if (ev.targetX !== undefined && ev.targetY !== undefined) {
          this.lifeStream(ev.targetX, ev.targetY, x, y, color, motif);
        }
        this.runeCircle(x, y, color, 46, 950, 160);
        this.lightColumn(x, y, color, 56, 150, 800);
        this.burst(x, y, motif, { color: [color, 0xffffff], count: 16, speed: [30, 95], angle: [-120, -60], life: 850, scale: [0.8, 0.2], spread: 20 });
        break;
      }

      case 'piercing_volley': {
        this.runeCircle(x, y, color, 40, 620, 120);
        this.flash(x, y - 12, color, 46, 300);
        this.burst(x, y - 12, 'fx_spark', { color: [color, 0xffffff], count: 12, speed: [60, 160], life: 380, scale: [0.6, 0], spin: true });
        break;
      }

      case 'buff_aura': {
        this.runeCircle(x, y, color, radius * 0.6, 1300, 100);
        for (let i = 0; i < 3; i++) this.groundRing(x, y, color, radius, 640, i * 150);
        this.lightColumn(x, y, color, 50, 130, 700);
        this.burst(x, y + 6, 'fx_chevron', { color: [color, 0xffffff], count: 20, speed: [45, 90], angle: [-92, -88], life: 950, scale: [0.8, 0.4], spread: radius * 0.6 });
        break;
      }

      case 'debuff_hex': {
        this.runeCircle(x, y, color, radius * 0.9, 1300, -200);
        const cloud = this.image(x, y, 'fx_smoke', color, 7, false).setScale(0.4).setAlpha(0.75);
        this.fade(cloud, 1100, { scaleX: (radius / 32) * TEX * 1.5, scaleY: (radius / 32) * TEX * 0.9, angle: -50 });
        const skull = this.image(x, y - 18, 'fx_skull', color, 33).setScale(0.3);
        this.scene.tweens.add({ targets: skull, scale: 1.25, y: y - 40, duration: 380, ease: 'Back.easeOut' });
        this.fade(skull, 420, { y: y - 58 }, 'Quad.easeIn', 420);
        this.burst(x, y, 'fx_glow', { color, count: 26, speed: [20, 60], angle: [-110, -70], life: 1000, scale: [0.32, 0], spread: radius * 0.7 });
        break;
      }

      case 'shadow_strike': {
        if (ev.targetX !== undefined && ev.targetY !== undefined) {
          this.dash(ev.targetX, ev.targetY, x, y, color);
        }
        this.slash(x, y - 8, color, 44, -100, 130, 260);
        this.slash(x, y - 8, color, 44, 80, -130, 260, 80);
        this.flash(x, y - 8, color, 52, 280);
        this.burst(x, y - 8, motif, { color: [color, 0xffffff], count: 14, speed: [80, 220], life: 420, scale: [0.7, 0], spin: true });
        break;
      }

      case 'nova':
        if (!ev.vfx) elementalReaction(this, x, y);
        break;

      case 'summon':
      case 'raise_dead':
      case 'blood_sacrifice':
        this.groundRing(x, y, color, radius, 520);
        break;

      case 'boss_slam': {
        this.scene.cameras.main.shake(320, 0.007);
        this.crack(x, y, color, radius);
        this.flash(x, y, 0xffe2a0, radius * 1.2, 340);
        this.groundRing(x, y, color, radius * 1.1, 560);
        this.groundRing(x, y, 0xffd27a, radius, 480, 90);
        // Colunas de fogo ao redor
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          this.scene.time.delayedCall(60 + (i % 3) * 60, () => {
            const fx = x + Math.cos(a) * radius * 0.68;
            const fy = y + Math.sin(a) * radius * 0.68 * GROUND;
            this.lightColumn(fx, fy, color, 30, 95, 520);
            this.burst(fx, fy, 'fx_glow', { color: [0xffd27a, color, 0xdc2626], count: 6, speed: [40, 120], angle: [-120, -60], life: 620, scale: [0.42, 0] });
          });
        }
        this.burst(x, y + 10, 'fx_smoke', { color: 0x3a2a22, count: 16, speed: [60, 150], life: 900, scale: [0.7, 1.5], additive: false });
        break;
      }
    }
  }

  /** Camada extra das magias de nível 2, com assinatura própria de cada raça. */
  private ultimate(ev: AbilityFxEvent): void {
    const { x, y, color } = ev;
    const r = Math.min(150, Math.max(56, ev.radius));
    this.groundRing(x, y, 0xffd84a, r * 1.15, 700, 60);

    switch (ev.race) {
      case 'orcs':
        // Erupção: anel de labaredas e chão rachado
        this.crack(x, y, 0xff6a1a, r);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          this.scene.time.delayedCall(80 + i * 35, () => {
            const px = x + Math.cos(a) * r * 0.7;
            const py = y + Math.sin(a) * r * 0.7 * GROUND;
            this.lightColumn(px, py, 0xff7a1a, 24, 80, 460);
            this.burst(px, py, 'fx_glow', { color: [0xffd27a, 0xff5a1a], count: 4, speed: [40, 110], angle: [-120, -60], life: 520, scale: [0.4, 0] });
          });
        }
        break;
      case 'vampires':
        if (ev.vfx !== 'bats') batSwarm({ fx: this, scene: this.scene, x, y, r, color }, 9);
        break;
      case 'elves':
        if (ev.vfx !== 'starfall') starRain({ fx: this, scene: this.scene, x, y, r, color }, 9);
        break;
      case 'paladins':
        // Pilares de luz celestial
        this.lightColumn(x, y, 0xb8891f, 80, 240, 800);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          this.scene.time.delayedCall(90 + i * 50, () =>
            this.lightColumn(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75 * GROUND, 0xc99a20, 24, 140, 560)
          );
        }
        break;
    }
  }

  /** Chão rachado incandescente. */
  crack(x: number, y: number, color: number, radius: number): void {
    const box = this.scene.add.container(x, y + 14).setScale(1, GROUND).setDepth(3);
    const s = (radius / 118) * TEX;
    const dark = this.scene.add.image(0, 0, 'fx_crack').setTint(0x1a0a05).setScale(s * 1.1);
    const hot = this.scene.add.image(0, 0, 'fx_crack').setTint(color).setBlendMode(ADD).setScale(s);
    box.add([dark, hot]);
    this.scene.tweens.add({ targets: hot, alpha: 0, duration: 1100, delay: 200 });
    this.scene.tweens.add({ targets: dark, alpha: 0, duration: 900, delay: 1300, onComplete: () => box.destroy() });
  }

  /** Transformação ao evoluir uma tropa de nível. */
  evolve(x: number, y: number, color: number, race?: RaceId): void {
    this.runeCircle(x, y, 0xffd84a, 62, 1300, 220);
    this.lightColumn(x, y, 0xffe9a0, 90, 260, 1100);
    for (let i = 0; i < 3; i++) this.groundRing(x, y, i % 2 ? color : 0xffd84a, 80, 600, i * 140);
    this.flash(x, y - 14, 0xffffff, 80, 420);
    this.burst(x, y + 8, race ? RACE_PARTICLE[race] : 'fx_spark', { color: [color, 0xffd84a, 0xffffff], count: 26, speed: [50, 170], angle: [-140, -40], life: 1000, scale: [0.9, 0.1], spin: true, gravity: 60 });
    this.burst(x, y + 10, 'fx_chevron', { color: 0xffd84a, count: 8, speed: [50, 100], angle: [-95, -85], life: 1000, scale: [0.9, 0.4], spread: 24 });
  }

  /** Fluxo curvo de essência do curandeiro até o alvo. */
  private lifeStream(x0: number, y0: number, x1: number, y1: number, color: number, key: string): void {
    const midX = (x0 + x1) / 2;
    const midY = Math.min(y0, y1) - 60;
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(x0, y0 - 16),
      new Phaser.Math.Vector2(midX, midY),
      new Phaser.Math.Vector2(x1, y1 - 10)
    );
    for (let i = 0; i < 14; i++) {
      const img = this.image(x0, y0, i % 2 ? key : 'fx_glow', color, 33).setScale(i % 2 ? 0.4 : 0.3).setVisible(false);
      const state = { t: 0 };
      this.scene.tweens.add({
        targets: state,
        t: 1,
        duration: 380,
        delay: i * 26,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          const p = curve.getPoint(state.t);
          img.setVisible(true).setPosition(p.x, p.y);
        },
        onComplete: () => img.destroy(),
      });
    }
  }

  /** Rastro de sombra entre a origem e o destino de um salto. */
  private dash(x0: number, y0: number, x1: number, y1: number, color: number): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const streak = this.image((x0 + x1) / 2, (y0 + y1) / 2 - 8, 'fx_glow', color, 31)
      .setRotation(Math.atan2(y1 - y0, x1 - x0))
      .setScale((dist / 64) * TEX * 1.4, 0.22);
    this.fade(streak, 300, { scaleY: 0.02 });
    this.burst(x0, y0, 'fx_smoke', { color, count: 7, speed: [10, 45], life: 520, scale: [0.35, 0.8], additive: false });
    const steps = Math.max(3, Math.round(dist / 26));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      this.burst(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 8, 'fx_glow', { color, count: 1, speed: [5, 25], life: 240 + t * 220, scale: [0.42, 0] });
    }
  }

  // ==================== Golpes, impactos e mortes ====================

  meleeHit(x: number, y: number, color: number, fromLeft: boolean, big: boolean): void {
    const r = big ? 46 : 22;
    this.slash(x, y - 10, color, r, fromLeft ? -30 : 150, 70, 170);
    this.burst(x, y - 10, 'fx_spark', { color: [0xffffff, color], count: big ? 9 : 4, speed: [50, 140], life: 240, scale: [big ? 0.6 : 0.4, 0] });
  }

  impact(x: number, y: number, color: number, kind: ProjectileSnapshot['kind'], empowered: boolean): void {
    if (kind === 'heal') {
      this.flash(x, y, color, 26, 260);
      this.burst(x, y + 14, 'fx_cross', { color: [color, 0xffffff], count: 5, speed: [25, 60], angle: [-110, -70], life: 620, scale: [0.6, 0.2], spread: 12 });
      return;
    }
    if (kind === 'bomb') {
      this.flash(x, y, 0xffb13d, 40, 260);
      this.burst(x, y, 'fx_flame', { color: [0xffe08a, 0xff6a1a], count: 6, speed: [40, 120], life: 380, scale: [0.7, 0.1], spin: true });
      this.burst(x, y, 'fx_smoke', { color: 0x57504a, count: 3, speed: [15, 45], life: 560, scale: [0.3, 0.8], additive: false });
      return;
    }
    this.flash(x, y, color, empowered ? 48 : kind === 'magic' ? 30 : 18, 220);
    this.burst(x, y, 'fx_spark', { color: [color, 0xffffff], count: empowered ? 14 : 5, speed: [50, empowered ? 200 : 120], life: empowered ? 420 : 260, scale: [empowered ? 0.7 : 0.45, 0], spin: true });
    if (empowered) {
      this.groundRing(x, y, color, 40, 340);
      if (kind !== 'axe') this.lightColumn(x, y, color, 26, 110, 380);
    } else if (kind === 'magic') {
      this.burst(x, y, 'fx_glow', { color, count: 6, speed: [30, 90], life: 320, scale: [0.3, 0] });
    }
  }

  death(x: number, y: number, color: number, isBoss: boolean): void {
    this.burst(x, y, 'fx_smoke', { color: 0x2a2433, count: isBoss ? 22 : 6, speed: [15, isBoss ? 120 : 45], life: isBoss ? 1200 : 620, scale: [0.4, isBoss ? 1.8 : 0.9], additive: false });
    this.burst(x, y, 'fx_glow', { color, count: isBoss ? 40 : 9, speed: [40, isBoss ? 260 : 110], life: isBoss ? 1000 : 480, scale: [isBoss ? 0.6 : 0.32, 0] });
    // Alma subindo
    const soul = this.image(x, y - 8, 'fx_glow', isBoss ? 0xffb13d : 0xcfe8ff, 32).setScale(isBoss ? 1.6 : 0.4).setAlpha(0.8);
    this.fade(soul, isBoss ? 1300 : 750, { y: y - (isBoss ? 120 : 52), scaleX: 0.08 });
    if (isBoss) {
      this.scene.cameras.main.shake(500, 0.009);
      this.lightColumn(x, y, 0xffb13d, 130, 320, 1300);
      for (let i = 0; i < 3; i++) this.groundRing(x, y, 0xf97316, 190, 800, i * 180);
    }
  }

  spawnFromMist(x: number, y: number, isBoss: boolean): void {
    this.burst(x, y, 'fx_smoke', { color: 0x4c2a78, count: isBoss ? 18 : 6, speed: [12, isBoss ? 80 : 35], life: 800, scale: [0.4, isBoss ? 1.7 : 1], additive: false });
    this.groundRing(x, y, 0xa855f7, isBoss ? 120 : 34, 520);
    if (isBoss) this.lightColumn(x, y, 0xf97316, 110, 220, 1200);
  }

  /** Partículas dos estados que afetam uma tropa. */
  statusTick(x: number, y: number, kind: 'burn' | 'poison' | 'freeze'): void {
    if (kind === 'burn') this.burst(x, y, 'fx_flame', { color: [0xffe08a, 0xff6a1a], count: 1, speed: [25, 55], angle: [-105, -75], life: 480, scale: [0.6, 0.1], spread: 9 });
    else if (kind === 'poison') this.burst(x, y, 'fx_bubble', { color: 0xa3e635, count: 1, speed: [15, 35], angle: [-105, -75], life: 620, scale: [0.35, 0.6], spread: 10 });
    else this.burst(x, y, 'fx_spark', { color: 0xd9f6ff, count: 1, speed: [5, 20], life: 420, scale: [0.4, 0], spread: 12 });
  }

  /** Chefe entrando na segunda fase. */
  enrage(x: number, y: number, color: number): void {
    this.flash(x, y - 20, color, 120, 500);
    for (let i = 0; i < 3; i++) this.groundRing(x, y, i % 2 ? 0xffffff : color, 130 + i * 30, 620, i * 130);
    this.lightColumn(x, y, color, 100, 260, 900);
    this.burst(x, y, 'fx_glow', { color: [color, 0xff5a1a], count: 26, speed: [60, 230], life: 800, scale: [0.5, 0] });
  }

  deploy(x: number, y: number, color: number): void {
    this.groundRing(x, y, color, 40, 420);
    this.lightColumn(x, y, color, 46, 120, 480);
    this.burst(x, y + 12, 'fx_smoke', { color: 0xb8a888, count: 6, speed: [20, 50], life: 420, scale: [0.25, 0.6], additive: false });
  }

  // ==================== Projéteis ====================

  syncProjectiles(list: ProjectileSnapshot[]): void {
    const seen = new Set<string>();
    for (const p of list) {
      seen.add(p.id);
      let vis = this.projectiles.get(p.id);
      if (!vis) {
        vis = this.createProjectile(p);
        this.projectiles.set(p.id, vis);
      }
      const angle = Math.atan2(p.targetY - p.y, p.targetX - p.x);
      const now = this.scene.time.now;
      vis.body.setPosition(p.x, p.y);
      vis.glow.setPosition(p.x, p.y);
      if (p.kind === 'axe') {
        vis.body.rotation = now * 0.022;
      } else if (vis.body.texture.key === 'fx_bat') {
        vis.body.setScale(0.62, 0.62 * (0.65 + 0.45 * Math.sin(now * 0.035)));
        vis.body.setFlipX(p.targetX < p.x);
      } else {
        vis.body.rotation = angle;
      }
      if (p.kind !== 'arrow' || p.empowered) {
        this.trailColor = p.color;
        this.trail.emitParticleAt(p.x - Math.cos(angle) * 6, p.y - Math.sin(angle) * 6, 1);
      }
    }
    for (const [id, vis] of this.projectiles) {
      if (seen.has(id)) continue;
      vis.body.destroy();
      vis.glow.destroy();
      this.projectiles.delete(id);
    }
  }

  private createProjectile(p: ProjectileSnapshot): {
    body: Phaser.GameObjects.Image;
    glow: Phaser.GameObjects.Image;
  } {
    const glow = this.image(p.x, p.y, 'fx_glow', p.color, 24).setScale(p.empowered ? 0.5 : p.kind === 'arrow' ? 0.18 : 0.36);
    let key = 'fx_glow';
    let scale = 0.17;
    let tint = 0xffffff;
    if (p.kind === 'bomb') {
      key = 'fx_bomb';
      scale = 0.42;
    } else if (p.kind === 'axe') {
      key = 'fx_axe';
      scale = p.empowered ? 0.62 : 0.46;
    } else if (p.empowered && p.race === 'vampires') {
      key = 'fx_bat';
      tint = p.color;
      scale = 0.62;
    } else if (p.empowered) {
      key = 'fx_lance';
      scale = 0.55;
    } else if (p.kind === 'arrow') {
      key = 'fx_arrow';
      tint = Phaser.Display.Color.ValueToColor(p.color).lighten(35).color;
      scale = 0.5;
    }
    if (p.level > 1) {
      glow.setScale(glow.scaleX * 1.6);
      if (key !== 'fx_bat') scale *= 1.35;
    }
    const body = this.scene.add.image(p.x, p.y, key).setDepth(25).setScale(scale).setTint(tint);
    return { body, glow };
  }
}
