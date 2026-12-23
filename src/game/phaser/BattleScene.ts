import Phaser from 'phaser';
import { BALANCE_CONFIG } from '../../data/balance';
import { RACES } from '../../data/races';
import { AbilityEffectType, GridCell, RaceId, UnitLevel } from '../../data/types';
import { getUnitsByRace, UNIT_MAP } from '../../data/units';
import { MAX_LEVEL } from '../../data/upgrades';
import { CombatUnit } from '../core/CombatUnit';
import { FloatingFeedbackEvent } from '../core/EventBus';
import { GameController, RIVAL_OFFSET_X } from '../core/GameController';
import { SoundEngine, SoundName } from '../audio/SoundEngine';
import { getSheetSpec } from './CharacterArt';
import { SpellFx } from './SpellFx';
import { ensureCharacter, ensureGameTextures, releaseUnusedRaces, RENDER_SCALE } from './SpriteFactory';

interface UnitVisual {
  container: Phaser.GameObjects.Container;
  /** deslocamento horizontal do campo a que a unidade pertence */
  ox: number;
  sprite: Phaser.GameObjects.Image;
  spriteScale: number;
  aura: Phaser.GameObjects.Image;
  teamRing: Phaser.GameObjects.Arc;
  bubble: Phaser.GameObjects.Image;
  hpFill: Phaser.GameObjects.Rectangle;
  shieldFill: Phaser.GameObjects.Rectangle;
  manaFill: Phaser.GameObjects.Rectangle;
  barWidth: number;
  lastX: number;
  lastY: number;
  /** velocidade suavizada (px/s) e distância percorrida, para o ciclo de caminhada */
  speed: number;
  stride: number;
  idleOffset: number;
  /** seta de evolução disponível (tropas do jogador abaixo do nível máximo) */
  upgradeHint?: Phaser.GameObjects.Image;
}

type FieldSide = 'player' | 'rival';

interface Citadel {
  sprite: Phaser.GameObjects.Image;
  fire: Phaser.GameObjects.Particles.ParticleEmitter;
}

const VIEW_W = BALANCE_CONFIG.grid.canvasWidth;
const VIEW_H = BALANCE_CONFIG.grid.canvasHeight;
/** Largura total do mundo: campo do jogador + faixa de floresta + campo do rival. */
const WORLD_W = RIVAL_OFFSET_X + VIEW_W;
const HOME_X = VIEW_W / 2;
const RIVAL_X = RIVAL_OFFSET_X + VIEW_W / 2;
/** Zoom (relativo ao normal) em que os dois campos cabem na tela. */
const OVERVIEW_ZOOM = VIEW_W / (WORLD_W + 40);
const PAN_SPEED = 1250;
/** Altura de voo desenhada para criaturas aladas. */
const FLIGHT_HEIGHT = 20;
/** Altura das tropas que pairam (dragão jovem, harpia, morcegos). */
const HOVER_HEIGHT = 12;

const ABILITY_SOUND: Record<AbilityEffectType, SoundName> = {
  shield_taunt: 'shield',
  heavy_cleave: 'slam',
  boss_slam: 'slam',
  aoe_heal: 'heal',
  single_mega_heal: 'heal',
  piercing_volley: 'volley',
  buff_aura: 'buff',
  debuff_hex: 'hex',
  shadow_strike: 'strike',
  nova: 'slam',
  summon: 'deploy',
  raise_dead: 'hex',
  blood_sacrifice: 'strike',
};

export type CameraView = 'home' | 'rival' | 'overview';

const FRAME_IDLE = 0;
const FRAME_WALK = 4;
const FRAME_ATTACK = 8;

export class BattleScene extends Phaser.Scene {
  private controller!: GameController;
  private sfx!: SoundEngine;
  private mode: 'td' | 'pvp' = 'td';

  private fx!: SpellFx;
  private background!: Phaser.GameObjects.Image;
  private gridOverlayLayer!: Phaser.GameObjects.Graphics;
  private hoverLayer!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Container;
  private decor: Phaser.GameObjects.GameObject[] = [];

  private rivalBackground!: Phaser.GameObjects.Image;
  private citadels: Partial<Record<FieldSide, Citadel>> = {};

  // Câmera: posição e zoom atuais e o destino para onde deslizam
  private camX = HOME_X;
  private camTargetX = HOME_X;
  private camZoom = 1;
  private overview = false;
  private reportedView: CameraView = 'home';
  private keys?: Record<'left' | 'right' | 'up' | 'down', Phaser.Input.Keyboard.Key>;
  private unitVisuals = new Map<string, UnitVisual>();
  private spriteQueue: Array<{ id: string; level: UnitLevel }> = [];
  private hoverCell: GridCell | null = null;
  private pointerInside = false;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super('BattleScene');
  }

  setController(controller: GameController, sound: SoundEngine): void {
    this.controller = controller;
    this.sfx = sound;
  }

  create(): void {
    ensureGameTextures(this);

    // Mundo lógico renderizado em resolução maior; cada campo ocupa 1024x640
    this.applyCamera();

    this.add
      .tileSprite(-600, -500, WORLD_W + 1200, VIEW_H + 1000, 'map_forest')
      .setOrigin(0)
      .setTileScale(1 / RENDER_SCALE)
      .setDepth(-1);
    this.rivalBackground = this.add
      .image(RIVAL_OFFSET_X, 0, 'map_td')
      .setOrigin(0)
      .setScale(1 / RENDER_SCALE)
      .setFlipX(true)
      .setDepth(0);
    this.background = this.add.image(0, 0, 'map_td').setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(0);
    this.fx = new SpellFx(this);
    this.gridOverlayLayer = this.add.graphics().setDepth(5);
    this.hoverLayer = this.add.graphics().setDepth(8);
    this.fxLayer = this.add.container(0, 0).setDepth(35);

    this.drawTdMap();
    this.setupInput();
    this.bindEvents();
  }

  /** Gera aos poucos as tropas das raças em jogo e descarta as da partida anterior. */
  private prepareArmies(): void {
    const races = this.racesInPlay();
    this.spriteQueue = ([1, 2, 3] as const).flatMap((level) =>
      races.flatMap((race) => getUnitsByRace(race).map((u) => ({ id: u.id, level })))
    );
    // Espera os corpos da partida anterior sumirem; as raças são relidas porque outra partida pode ter começado
    this.time.delayedCall(1500, () => releaseUnusedRaces(this, this.racesInPlay()));
  }

  private racesInPlay(): RaceId[] {
    return [this.controller.getStateSnapshot().raceId, this.controller.getRival()?.raceId].filter(
      (r): r is RaceId => Boolean(r)
    );
  }

  private bindEvents(): void {
    this.unsubscribers.push(
      this.controller.events.on('sceneReset', ({ mode }) => {
        this.mode = mode;
        this.clearAllUnitVisuals();
        this.hoverLayer.clear();
        this.setView('home', true);
        this.prepareArmies();
        if (mode === 'pvp') {
          this.drawPvpArena();
        } else {
          this.drawTdMap();
        }
      }),
      this.controller.events.on('floatingFeedback', (ev) => {
        if (!this.inView(ev.x)) return;
        this.spawnFloatingText(ev);
        if (ev.kind === 'gold' && ev.text.startsWith('+')) this.sfx.play('coin');
      }),
      this.controller.events.on('abilityFx', (ev) => {
        if (!this.inView(ev.x)) return;
        this.fx.castAbility(ev);
        this.sfx.play(ABILITY_SOUND[ev.effectType]);
      }),
      this.controller.events.on('projectileImpact', (ev) => {
        if (!this.inView(ev.x)) return;
        this.fx.impact(ev.x, ev.y, ev.color, ev.kind, ev.empowered);
        this.sfx.play(ev.kind === 'heal' ? 'heal' : ev.kind === 'magic' ? 'magic' : 'arrow');
      }),
      this.controller.events.on('unitAttacked', ({ attackerId, targetId }) => {
        // Só há golpes visíveis para unidades já desenhadas; o visual guarda o deslocamento do campo
        const vis = this.unitVisuals.get(targetId);
        if (!vis || !this.inView(vis.container.x)) return;
        const units = vis.ox === 0 ? this.controller.getActiveUnits() : this.controller.getRivalFieldUnits();
        const attacker = units.find((u) => u.id === attackerId);
        const target = units.find((u) => u.id === targetId);
        if (!attacker || !target || attacker.attackType === 'ranged' || attacker.attackType === 'magic') return;
        this.fx.meleeHit(target.x + vis.ox, target.y, attacker.accentColor, attacker.x < target.x, attacker.isBoss);
        this.sfx.play('melee');
      }),
      this.controller.events.on('unitUpgraded', (ev) => {
        if (!this.inView(ev.x)) return;
        this.fx.evolve(ev.x, ev.y, ev.color, ev.race);
        this.sfx.play('upgrade');
      }),
      this.controller.events.on('unitDeployed', () => this.sfx.play('deploy')),
      this.controller.events.on('bossPhase', (ev) => {
        if (!this.inView(ev.x)) return;
        this.fx.enrage(ev.x, ev.y, ev.color);
        this.cameras.main.shake(420, 0.007);
        this.sfx.play('roar');
      }),
      this.controller.events.on('waveStarted', ({ isBossWave }) => {
        this.sfx.play('drums');
        if (isBossWave) this.time.delayedCall(900, () => this.sfx.play('roar'));
      }),
      this.controller.events.on('waveCleared', () => this.sfx.play('cleared')),
      this.controller.events.on('battleFinished', ({ outcome }) => this.sfx.play(outcome)),
      this.controller.events.on('unitDied', ({ unitId, x, y, color, isBoss }) => {
        if (!this.inView(x)) return;
        this.dropCorpse(unitId);
        this.fx.death(x, y, color, isBoss);
        this.sfx.play('death');
      }),
      this.controller.events.on('baseDamaged', ({ currentHp, maxHp, side }) => {
        const citadel = this.citadels[side];
        if (!citadel) return;
        // Cidadela em chamas quando perde metade da vida
        if (currentHp < maxHp * 0.5) citadel.fire.start();

        const base = this.controller.map.getBaseWorldPos();
        if (side === 'rival') base.x += RIVAL_OFFSET_X;
        // O jogador sempre ouve a própria cidadela sendo atacada, mesmo olhando para o rival
        if (side === 'player' || this.inView(base.x)) this.sfx.play('baseHit');
        if (!this.inView(base.x)) return;
        this.cameras.main.shake(150, 0.004);
        this.fx.burst(base.x, base.y, 'fx_smoke', {
          color: 0x9a9488, count: 5, speed: [30, 90], life: 520, scale: [0.3, 0.8], additive: false, spread: 40,
        });
        citadel.sprite.setTint(0xff8a7a);
        this.time.delayedCall(110, () => {
          if (citadel.sprite.active) citadel.sprite.clearTint();
        });
      })
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const unsub of this.unsubscribers) unsub();
      this.unsubscribers = [];
    });
  }

  // ==================== Câmera ====================

  /** Desliza a câmera até um dos campos ou se afasta para mostrar os dois. */
  setView(view: CameraView, instant = false): void {
    this.overview = view === 'overview';
    if (!this.overview) this.camTargetX = view === 'rival' ? RIVAL_X : HOME_X;
    if (instant) {
      this.camX = this.overview ? WORLD_W / 2 : this.camTargetX;
      this.camZoom = this.overview ? OVERVIEW_ZOOM : 1;
      if (this.cameras?.main) this.applyCamera();
    }
  }

  private setOverview(on: boolean): void {
    if (this.mode === 'td' && this.controller.getPhase() !== 'race_select') this.overview = on;
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'td' && this.keys && this.controller.getPhase() !== 'race_select') {
      const { left, right } = this.keys;
      const dir = Number(right.isDown) - Number(left.isDown);
      if (dir !== 0) {
        if (this.overview) {
          // Sair da visão geral já indo para o lado escolhido
          this.setView(dir > 0 ? 'rival' : 'home');
        } else if (Math.abs(this.camTargetX - this.camX) < 400) {
          this.camTargetX = Phaser.Math.Clamp(this.camTargetX + dir * PAN_SPEED * dt, HOME_X, RIVAL_X);
        }
      }
    }

    const targetX = this.overview ? WORLD_W / 2 : this.camTargetX;
    const targetZoom = this.overview ? OVERVIEW_ZOOM : 1;
    const ease = 1 - Math.exp(-dt * 9);
    this.camX += (targetX - this.camX) * ease;
    this.camZoom += (targetZoom - this.camZoom) * ease;
    if (Math.abs(targetX - this.camX) < 0.3) this.camX = targetX;
    if (Math.abs(targetZoom - this.camZoom) < 0.001) this.camZoom = targetZoom;
    this.applyCamera();

    const view: CameraView = this.overview ? 'overview' : this.camTargetX > WORLD_W / 2 ? 'rival' : 'home';
    if (view !== this.reportedView) {
      this.reportedView = view;
      this.controller.events.emit('cameraMoved', { view });
    }
  }

  private applyCamera(): void {
    this.cameras.main.setZoom(RENDER_SCALE * this.camZoom).centerOn(this.camX, VIEW_H / 2);
  }

  private inView(x: number): boolean {
    // Com a aba oculta a partida online continua, mas os efeitos só se acumulariam
    if (document.hidden) return false;
    return Math.abs(x - this.camX) < VIEW_W / 2 / this.camZoom + 60;
  }

  /** Converte o ponteiro para o mundo sem usar a matriz da câmera, para o tremor não deslocar o clique. */
  private pointerWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    const zoom = RENDER_SCALE * this.camZoom;
    return {
      x: this.camX + (pointer.x - (VIEW_W * RENDER_SCALE) / 2) / zoom,
      y: VIEW_H / 2 + (pointer.y - (VIEW_H * RENDER_SCALE) / 2) / zoom,
    };
  }

  private setupInput(): void {
    this.input.mouse?.disableContextMenu();
    const codes = Phaser.Input.Keyboard.KeyCodes;
    this.keys = this.input.keyboard?.addKeys({
      left: codes.LEFT,
      right: codes.RIGHT,
      up: codes.UP,
      down: codes.DOWN,
    }) as typeof this.keys;
    // Por evento, e não por quadro, para não perder toques rápidos
    this.keys?.up.on('down', () => this.setOverview(true));
    this.keys?.down.on('down', () => this.setOverview(false));

    this.input.on('gameout', () => {
      this.hoverCell = null;
      this.pointerInside = false;
    });
    this.input.on('pointermove', () => {
      this.pointerInside = true;
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) {
        this.controller.cancelPlacementOrMove();
        return;
      }
      const cell = this.pointerCell(pointer);
      if (!cell) {
        const world = this.pointerWorld(pointer);
        if (this.mode === 'td' && world.x >= RIVAL_OFFSET_X) {
          this.controller.inspectRivalAt(world.x - RIVAL_OFFSET_X, world.y);
        }
        return;
      }
      this.controller.handleCellClick(cell.col, cell.row);
    });
  }

  private pointerCell(pointer: Phaser.Input.Pointer): GridCell | null {
    const world = this.pointerWorld(pointer);
    return this.controller.map.worldToCell(world.x, world.y);
  }

  private clearDecor(): void {
    for (const obj of this.decor) {
      this.tweens.killTweensOf(obj);
      obj.destroy();
    }
    this.decor = [];
    this.citadels = {};
  }

  private drawTdMap(): void {
    this.clearDecor();
    this.background.setTexture('map_td');
    this.rivalBackground.setVisible(true);
    this.drawField('player', 0);
    this.drawField('rival', RIVAL_OFFSET_X);
  }

  /** Decoração animada de um dos campos: névoa ao norte, vaga-lumes e cidadela. */
  private drawField(side: FieldSide, ox: number): void {
    const w = BALANCE_CONFIG.grid.canvasWidth;
    const h = BALANCE_CONFIG.grid.canvasHeight;

    // Névoa corrompida na borda norte, de onde surgem os invasores
    for (let i = 0; i < 16; i++) {
      const front = i % 4 === 0;
      const mist = this.add
        .image(ox + (i + 0.5) * (w / 16), 18 + (i % 3) * 14, 'fx_smoke')
        .setTint(front ? 0x6d4a9e : 0x4a2f78)
        .setAlpha(front ? 0.4 : 0.7)
        .setScale(1.9, 0.9)
        .setDepth(front ? 20 : 4);
      this.tweens.add({
        targets: mist,
        x: mist.x + (i % 2 ? 46 : -46),
        alpha: mist.alpha * 0.55,
        duration: 3600 + i * 170,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.decor.push(mist);
    }
    this.decor.push(
      this.add
        .particles(0, 0, 'fx_glow', {
          x: { min: ox, max: ox + w },
          y: { min: 20, max: 80 },
          lifespan: 2600,
          speedY: { min: -14, max: 10 },
          speedX: { min: -8, max: 8 },
          scale: { start: 0.12, end: 0 },
          alpha: { start: 0.9, end: 0 },
          tint: 0xc084fc,
          blendMode: Phaser.BlendModes.ADD,
          frequency: 130,
        })
        .setDepth(21),
      // Vaga-lumes na campina
      this.add
        .particles(0, 0, 'fx_glow', {
          x: { min: ox, max: ox + w },
          y: { min: 200, max: h },
          lifespan: 3400,
          speed: { min: 4, max: 16 },
          scale: { start: 0.09, end: 0.02 },
          alpha: { start: 0.8, end: 0 },
          tint: 0xfde68a,
          blendMode: Phaser.BlendModes.ADD,
          frequency: 260,
        })
        .setDepth(21)
    );

    // Cidadela ao sul, com tochas
    const base = this.controller.map.getBaseWorldPos();
    const cx = base.x + ox;
    const sprite = this.add
      .image(cx, h + 2, 'citadel')
      .setOrigin(0.5, 1)
      .setScale(0.9 / RENDER_SCALE)
      .setDepth(10 + base.y * 0.01);
    this.decor.push(sprite);
    const flame = (x: number, y: number, size: number, spread: number, emitting: boolean) =>
      this.add
        .particles(x, y, 'fx_glow', {
          x: { min: -spread, max: spread },
          lifespan: { min: 320, max: 620 },
          speedY: { min: -62, max: -28 },
          speedX: { min: -7, max: 7 },
          scale: { start: size, end: 0 },
          alpha: { start: 0.85, end: 0 },
          tint: [0xffd27a, 0xff9a3c, 0xf9621a],
          blendMode: Phaser.BlendModes.ADD,
          frequency: spread > 5 ? 26 : 55,
          emitting,
        })
        .setDepth(17);
    const fire = flame(cx, base.y - 20, 0.42, 44, false);
    this.decor.push(flame(cx - 20, h - 46, 0.16, 2, true), flame(cx + 20, h - 46, 0.16, 2, true), fire);
    this.citadels[side] = { sprite, fire };
    // De volta da Arena, a cidadela danificada continua em chamas
    const hp = side === 'player' ? this.controller.getStateSnapshot().baseHp : this.controller.getRival()?.getBaseHp();
    if (hp !== undefined && hp < BALANCE_CONFIG.base.maxHp * 0.5) fire.start();

    const label = side === 'player' ? 'SEU REINO' : 'REINO RIVAL';
    this.decor.push(
      this.add
        .text(ox + w / 2, -34, label, {
          fontFamily: 'Cinzel, serif',
          fontSize: '30px',
          fontStyle: 'bold',
          color: side === 'player' ? '#fde68a' : '#fda4af',
          stroke: '#0a0d12',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(30)
    );
  }

  private drawPvpArena(): void {
    const w = BALANCE_CONFIG.grid.canvasWidth;
    this.clearDecor();
    this.background.setTexture('map_pvp');
    this.rivalBackground.setVisible(false);

    // Rótulos das duas facções na arena
    const playerRace = this.controller.getRaceId();
    const rivalArmy = this.controller.getRivalArmy();

    const own = {
      text: playerRace ? `SEU EXÉRCITO • ${RACES[playerRace].name.toUpperCase()}` : 'SEU EXÉRCITO',
      color: '#fde68a',
    };
    const foe = {
      text: rivalArmy ? `${rivalArmy.ownerName.toUpperCase()} • ${RACES[rivalArmy.raceId].name.toUpperCase()}` : 'RIVAL',
      color: '#fda4af',
    };
    const [left, right] = this.controller.isArenaRightSide() ? [foe, own] : [own, foe];

    const leftLabel = this.add
      .text(
        w * 0.25,
        26,
        left.text,
        {
          fontFamily: 'Cinzel, serif',
          fontSize: '14px',
          color: left.color,
          fontStyle: 'bold',
        }
      )
      .setOrigin(0.5)
      .setResolution(RENDER_SCALE);

    const rightLabel = this.add
      .text(
        w * 0.75,
        26,
        right.text,
        {
          fontFamily: 'Cinzel, serif',
          fontSize: '14px',
          color: right.color,
          fontStyle: 'bold',
        }
      )
      .setOrigin(0.5)
      .setResolution(RENDER_SCALE);

    this.decor.push(leftLabel, rightLabel);
  }

  update(_time: number, delta: number): void {
    if (!this.controller) return;

    const dt = delta / 1000;
    const next = this.spriteQueue.shift();
    if (next) ensureCharacter(this, next.id, next.level);
    this.updateCamera(dt);
    this.controller.update(dt);
    // Recalculado a cada quadro porque a câmera se move mesmo com o mouse parado
    this.hoverCell = this.pointerInside ? this.pointerCell(this.input.activePointer) : null;

    this.renderPlacementOverlay();
    this.syncUnitVisuals(dt);
    this.fx.syncProjectiles(this.controller.getProjectiles());
  }

  private renderPlacementOverlay(): void {
    this.gridOverlayLayer.clear();
    this.hoverLayer.clear();

    if (this.mode !== 'td') return;

    const phase = this.controller.getPhase();
    const placingUnitId = this.controller.getSelectedShopUnitId();
    const movingUnitId = this.controller.getMovingUnitId();
    const selectedField = this.controller.getSelectedFieldUnit();
    const isTargeting = Boolean(placingUnitId || movingUnitId);

    const map = this.controller.map;
    const ts = map.tileSize;

    // Mostra claramente todas as células posicionáveis válidas ao comprar ou mover
    if (isTargeting && (phase === 'prep' || phase === 'wave_combat')) {
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (!map.isDeployable(col, row)) continue;
          const occupied = this.controller.isCellOccupied(col, row, movingUnitId ?? undefined);
          this.gridOverlayLayer.fillStyle(occupied ? 0xef4444 : 0x22c55e, occupied ? 0.12 : 0.16);
          this.gridOverlayLayer.fillRect(col * ts + 3, row * ts + 3, ts - 6, ts - 6);
          this.gridOverlayLayer.lineStyle(1, occupied ? 0xef4444 : 0x4ade80, 0.45);
          this.gridOverlayLayer.strokeRect(col * ts + 3, row * ts + 3, ts - 6, ts - 6);
        }
      }
    }

    // Círculo de alcance da unidade já selecionada no campo
    if (selectedField && selectedField.alive) {
      this.hoverLayer.lineStyle(2, 0xfacc15, 0.65);
      this.hoverLayer.fillStyle(0xfacc15, 0.08);
      const x = selectedField.x + (this.unitVisuals.get(selectedField.id)?.ox ?? 0);
      this.hoverLayer.fillCircle(x, selectedField.y, selectedField.attackRange);
      this.hoverLayer.strokeCircle(x, selectedField.y, selectedField.attackRange);
    }

    // Highlight do hover atual
    if (this.hoverCell && (phase === 'prep' || phase === 'wave_combat')) {
      const { col, row } = this.hoverCell;
      const x = col * ts;
      const y = row * ts;

      if (isTargeting) {
        const check = this.controller.canPlaceAtCell(col, row);
        const color = check.valid ? 0x4ade80 : 0xef4444;
        this.hoverLayer.fillStyle(color, 0.28);
        this.hoverLayer.fillRect(x + 2, y + 2, ts - 4, ts - 4);
        this.hoverLayer.lineStyle(2.5, color, 0.95);
        this.hoverLayer.strokeRect(x + 2, y + 2, ts - 4, ts - 4);

        // Mostra preview do alcance da unidade a ser posicionada
        let previewRange = 0;
        if (placingUnitId && UNIT_MAP[placingUnitId]) {
          const def = UNIT_MAP[placingUnitId];
          const race = RACES[def.race];
          previewRange = Math.round(def.range * (race.passive.rangeMultiplier ?? 1));
        } else if (movingUnitId && selectedField) {
          previewRange = selectedField.attackRange;
        }
        if (previewRange > 0 && check.valid) {
          this.hoverLayer.lineStyle(1.5, 0x93c5fd, 0.7);
          this.hoverLayer.fillStyle(0x93c5fd, 0.08);
          this.hoverLayer.fillCircle(x + ts / 2, y + ts / 2, previewRange);
          this.hoverLayer.strokeCircle(x + ts / 2, y + ts / 2, previewRange);
        }
      } else if (map.isDeployable(col, row)) {
        this.hoverLayer.lineStyle(1.5, 0xfef08a, 0.45);
        this.hoverLayer.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
      }
    }
  }

  private syncUnitVisuals(dt: number): void {
    const placed = [
      ...this.controller.getActiveUnits().map((unit) => ({ unit, ox: 0 })),
      ...this.controller.getRivalFieldUnits().map((unit) => ({ unit, ox: RIVAL_OFFSET_X })),
    ];
    const selectedId = this.controller.getSelectedFieldUnit()?.id ?? null;
    const aliveIds = new Set<string>();

    for (const { unit, ox } of placed) {
      if (!unit.alive) continue;
      aliveIds.add(unit.id);

      let vis = this.unitVisuals.get(unit.id);
      if (!vis) {
        vis = this.createUnitVisual(unit, ox);
        this.unitVisuals.set(unit.id, vis);
      }

      this.animateUnit(vis, unit, dt);
      const visible = this.inView(vis.container.x);
      vis.container.setVisible(visible);
      if (!visible) continue;

      // Anel de equipe / seleção
      if (unit.id === selectedId) {
        vis.teamRing.setStrokeStyle(3, 0xfacc15, 1);
      } else if (this.controller.isAlly(unit)) {
        vis.teamRing.setStrokeStyle(2, ox === 0 ? 0x38bdf8 : 0xfb923c, 0.8);
      } else {
        vis.teamRing.setStrokeStyle(2, unit.isBoss ? 0xf97316 : 0xf43f5e, 0.85);
      }

      // Barra de HP e escudo
      const barWidth = vis.barWidth;
      const hpPct = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
      vis.hpFill.width = Math.max(0, barWidth * hpPct);
      vis.hpFill.fillColor =
        this.controller.isAlly(unit)
          ? hpPct > 0.45
            ? 0x22c55e
            : 0xf59e0b
          : unit.isBoss
            ? 0xf97316
            : 0xef4444;

      if (unit.shield > 0) {
        const shieldPct = Math.min(1, unit.shield / unit.maxHp);
        vis.shieldFill.setVisible(true);
        vis.shieldFill.width = barWidth * shieldPct;
      } else {
        vis.shieldFill.setVisible(false);
      }

      // Barra de cooldown de habilidade especial
      if (unit.ability) {
        const readyRatio = 1 - Math.min(1, unit.abilityCooldown / unit.ability.cooldown);
        vis.manaFill.setVisible(true);
        vis.manaFill.width = barWidth * readyRatio;
      } else {
        vis.manaFill.setVisible(false);
      }

      if (vis.upgradeHint) {
        const bob = Math.sin(this.time.now * 0.006) * 2;
        vis.upgradeHint
          .setVisible(this.mode === 'td' && this.controller.canUpgradeUnit(unit).ok)
          .setY(vis.upgradeHint.getData('baseY') + bob);
      }

      // Bolha de escudo e aura de buff / debuff ativos
      const pulse = Math.sin(this.time.now * 0.006);
      vis.bubble.setVisible(unit.shield > 0).setAlpha(0.6 + pulse * 0.15);
      const hasBuff = unit.statuses.some((s) => s.kind === 'damage_buff' || s.kind === 'speed_buff');
      const hasDebuff = unit.statuses.some((s) => ['slow', 'vulnerable', 'weaken'].includes(s.kind));
      for (const kind of ['burn', 'poison', 'freeze'] as const) {
        if (unit.hasStatus(kind) && Math.random() < dt * 5) {
          this.fx.statusTick(vis.container.x, vis.container.y - 6 * unit.scale, kind);
        }
      }
      vis.aura.setVisible(hasBuff || hasDebuff);
      if (hasBuff || hasDebuff) {
        vis.aura.setTint(hasBuff ? 0xfacc15 : 0xb45cff).setAlpha(0.8 + pulse * 0.2);
      }
    }

    // Remove visuais de unidades que morreram ou foram vendidas
    for (const [id, vis] of this.unitVisuals.entries()) {
      if (!aliveIds.has(id)) {
        this.destroyVisual(id, vis);
      }
    }
  }

  /** Escolhe o quadro (parado, andando, atacando) conforme o movimento real da unidade. */
  private animateUnit(vis: UnitVisual, unit: CombatUnit, dt: number): void {
    const moved = Math.hypot(unit.x - vis.lastX, unit.y - vis.lastY);
    vis.lastX = unit.x;
    vis.lastY = unit.y;
    // Ignora saltos (teleporte, reposicionamento) no cálculo da velocidade
    const speed = dt > 0 && moved < 24 ? moved / dt : 0;
    vis.speed += (speed - vis.speed) * Math.min(1, dt * 14);

    let frame: number;
    const frozen = unit.hasStatus('freeze');
    if (frozen) {
      frame = FRAME_IDLE;
    } else if (unit.attackAnimTimer > 0) {
      const p = 1 - unit.attackAnimTimer / BALANCE_CONFIG.combat.attackAnimDuration;
      frame = FRAME_ATTACK + Math.max(0, Math.min(3, Math.floor(p * 4)));
    } else if (vis.speed > 14) {
      vis.stride += moved / (9 * unit.scale);
      frame = FRAME_WALK + (Math.floor(vis.stride) % 4);
    } else {
      frame = FRAME_IDLE + (Math.floor(this.time.now / 230 + vis.idleOffset) % 4);
    }

    vis.sprite.setFrame(frame, false, false);
    vis.sprite.setScale(vis.spriteScale * unit.facing, vis.spriteScale);
    if (unit.hitFlashTimer > 0.05) vis.sprite.setTint(0xff8f80);
    else if (frozen) vis.sprite.setTint(0x8fd8ff);
    else if (unit.hasStatus('burn')) vis.sprite.setTint(0xffbd8a);
    else if (unit.hasStatus('poison')) vis.sprite.setTint(0xbdf08a);
    else vis.sprite.clearTint();
    vis.sprite.setAlpha(unit.hasStatus('stealth') ? 0.32 : 1);

    vis.container.setPosition(unit.x + vis.ox, unit.y);
    vis.container.setDepth(unit.flying ? 18 : 10 + unit.y * 0.01);
  }

  private createUnitVisual(unit: CombatUnit, ox: number): UnitVisual {
    const container = this.add.container(unit.x + ox, unit.y);
    const isDragon = unit.defId === 'boss_malakor' || unit.defId === 'gua_dragon';
    const lift = unit.flying ? FLIGHT_HEIGHT : unit.hovers ? HOVER_HEIGHT : 0;
    const spec = getSheetSpec(unit.defId);
    const footY = isDragon ? 24 : 16;
    // No nível 3 a barra sobe para não cobrir a coroa
    const bodyHeight = ((isDragon ? 78 : 52) + (unit.level === 3 ? 22 : 0)) * unit.scale + lift;
    const ringRadius = isDragon ? 46 : 17 * unit.scale;

    const teamRing = this.add.circle(0, footY - 2, ringRadius, 0x000000, 0.34).setScale(1, 0.42);

    // A aura gira dentro de um container achatado, como um círculo no chão
    const auraBox = this.add.container(0, footY - 2).setScale(1, 0.42);
    const aura = this.add
      .image(0, 0, 'fx_rune')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale((ringRadius * 1.5) / 244)
      .setVisible(false);
    this.tweens.add({ targets: aura, angle: 360, duration: 4200, repeat: -1 });
    auraBox.add(aura);

    const spriteScale = unit.scale / spec.res;
    const sprite = this.add
      .image(0, footY - lift, ensureCharacter(this, unit.defId, unit.level), FRAME_IDLE)
      .setOrigin(spec.footX, spec.footY)
      .setScale(spriteScale);

    const bubble = this.add
      .image(0, footY - bodyHeight * 0.48, 'fx_shield')
      .setTint(unit.ability?.effectType === 'shield_taunt' ? unit.ability.color : 0x7dd3fc)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale((bodyHeight * 1.22) / 192)
      .setVisible(false);

    const barWidth = unit.isBoss ? 92 : 36;
    const barY = footY - bodyHeight - (unit.isBoss ? 10 : 8);
    const barBg = this.add.rectangle(0, barY + 1, barWidth + 3, 9, 0x090d16, 0.85);
    const bar = (y: number, h: number, color: number) =>
      this.add.rectangle(-barWidth / 2, y, barWidth, h, color, 1).setOrigin(0, 0.5);
    const hpFill = bar(barY, 4.5, 0x22c55e);
    const shieldFill = bar(barY, 4.5, 0x7dd3fc).setAlpha(0.85).setVisible(false);
    const manaFill = bar(barY + 4, 2, 0xc084fc).setVisible(Boolean(unit.ability));

    container.add([teamRing, auraBox, sprite, bubble, barBg, hpFill, shieldFill, manaFill]);

    if (unit.isBoss || unit.isGuardian) {
      container.add(
        this.add
          .text(0, barY - 15, `${unit.isGuardian ? '✦' : '👑'} ${unit.name}`, {
            fontFamily: 'Cinzel, serif',
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#fbbf24',
            stroke: '#000000',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setResolution(RENDER_SCALE)
      );
    }

    if (unit.level > 1) {
      // Estrelas de nível ao lado da barra de vida
      for (const dx of unit.level === 3 ? [-11, 0, 11] : [-5, 5]) {
        container.add(
          this.add.image(dx, barY - 8, 'fx_spark').setTint(0xffd84a).setScale(unit.level === 3 ? 0.28 : 0.34).setAngle(dx > 0 && unit.level === 2 ? 45 : 0)
        );
      }
    }
    let upgradeHint: Phaser.GameObjects.Image | undefined;
    if (unit.team === 'player' && unit.level < MAX_LEVEL && ox === 0 && UNIT_MAP[unit.defId]) {
      upgradeHint = this.add.image(barWidth / 2 + 8, barY, 'fx_chevron').setTint(0xffd84a).setScale(0.36).setVisible(false);
      upgradeHint.setData('baseY', barY);
      container.add(upgradeHint);
    }

    // Entrada em cena
    if (unit.isWaveEnemy) {
      container.setAlpha(0);
      this.tweens.add({ targets: container, alpha: 1, duration: 520 });
      if (this.inView(unit.x + ox)) this.fx.spawnFromMist(unit.x + ox, unit.y, unit.isBoss);
    } else if (this.mode === 'td' && this.controller.getPhase() !== 'race_select' && this.inView(unit.x + ox)) {
      this.fx.deploy(unit.x + ox, unit.y, unit.accentColor);
    }

    return {
      container,
      ox,
      sprite,
      spriteScale,
      aura,
      teamRing,
      bubble,
      hpFill,
      shieldFill,
      manaFill,
      barWidth,
      lastX: unit.x,
      lastY: unit.y,
      speed: 0,
      stride: 0,
      idleOffset: Math.random() * 4,
      upgradeHint,
    };
  }

  private destroyVisual(id: string, vis: UnitVisual): void {
    this.tweens.killTweensOf([vis.aura, vis.container]);
    vis.container.destroy();
    this.unitVisuals.delete(id);
  }

  /** Deixa o corpo tombar e desaparecer quando a unidade morre. */
  private dropCorpse(unitId: string): void {
    const vis = this.unitVisuals.get(unitId);
    if (!vis) return;
    const src = vis.sprite;
    const corpse = this.add
      .image(vis.container.x, vis.container.y + src.y, src.texture.key, src.frame.name)
      .setOrigin(src.originX, src.originY)
      .setScale(src.scaleX, src.scaleY)
      .setTint(0x8a8296)
      .setDepth(9);
    this.tweens.add({
      targets: corpse,
      angle: src.scaleX > 0 ? -82 : 82,
      duration: 260,
      ease: 'Quad.easeIn',
    });
    this.tweens.add({
      targets: corpse,
      alpha: 0,
      delay: 420,
      duration: 520,
      onComplete: () => corpse.destroy(),
    });
    this.destroyVisual(unitId, vis);
  }

  private spawnFloatingText(ev: FloatingFeedbackEvent): void {
    const colorMap: Record<FloatingFeedbackEvent['kind'], string> = {
      damage: '#f8fafc',
      crit: '#fbbf24',
      heal: '#4ade80',
      shield: '#38bdf8',
      lifesteal: '#fb7185',
      gold: '#fde047',
      ability: '#e879f9',
      debuff: '#c084fc',
    };
    const size = ev.kind === 'crit' ? '17px' : ev.kind === 'ability' ? '14px' : '13px';

    const txt = this.add
      .text(ev.x, ev.y, ev.text, {
        fontFamily: 'Inter, sans-serif',
        fontSize: size,
        fontStyle: 'bold',
        color: colorMap[ev.kind],
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setResolution(RENDER_SCALE);

    this.fxLayer.add(txt);

    this.tweens.add({
      targets: txt,
      y: ev.y - (ev.kind === 'crit' ? 38 : 28),
      alpha: 0,
      duration: ev.kind === 'ability' ? 950 : 750,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private clearAllUnitVisuals(): void {
    for (const [id, vis] of this.unitVisuals) this.destroyVisual(id, vis);
  }
}
