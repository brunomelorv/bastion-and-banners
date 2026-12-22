import { BALANCE_CONFIG } from '../../data/balance';
import { DIFFICULTIES, DifficultyDef, DifficultyId, getEnemyModifiers } from '../../data/difficulty';
import { ENEMIES } from '../../data/enemies';
import { RACES } from '../../data/races';
import {
  ArmySnapshot,
  BattleSummary,
  GamePhase,
  RaceId,
  WaveDef,
} from '../../data/types';
import { UNIT_MAP } from '../../data/units';
import { getUpgradeCost } from '../../data/upgrades';
import { BattleSimulator } from './BattleSimulator';
import { CombatUnit } from './CombatUnit';
import { EconomyManager } from './EconomyManager';
import { EventBus, ProjectileSnapshot, StateChangedPayload } from './EventBus';
import { MapLayout } from './MapLayout';
import { RivalKingdom } from './RivalKingdom';
import { WaveManager } from './WaveManager';

/** Deslocamento horizontal do campo do rival em relação ao do jogador. */
export const RIVAL_OFFSET_X = BALANCE_CONFIG.grid.canvasWidth + BALANCE_CONFIG.world.rivalGap;

export class GameController {
  readonly events = new EventBus();
  readonly map = new MapLayout();
  readonly economy = new EconomyManager();
  readonly waves = new WaveManager();
  readonly simulator: BattleSimulator;

  private phase: GamePhase = 'race_select';
  private raceId: RaceId | null = null;
  private difficulty: DifficultyDef = DIFFICULTIES.normal;
  private rival: RivalKingdom | null = null;
  private baseHp: number = BALANCE_CONFIG.base.maxHp;
  private readonly baseMaxHp: number = BALANCE_CONFIG.base.maxHp;
  private gameSpeed: 1 | 2 = 1;

  private playerUnits: CombatUnit[] = [];
  private enemyUnits: CombatUnit[] = [];
  private pvpPlayerUnits: CombatUnit[] = [];
  private pvpRivalUnits: CombatUnit[] = [];
  private pvpRivalArmy: ArmySnapshot | null = null;
  private pvpElapsed: number = 0;

  private selectedShopUnitId: string | null = null;
  private selectedFieldUnitId: string | null = null;
  private movingUnitId: string | null = null;

  private totalEnemiesSlain: number = 0;
  private wavesCompleted: number = 0;

  constructor() {
    this.simulator = new BattleSimulator(this.map, this.events);
  }

  getPhase(): GamePhase {
    return this.phase;
  }

  getRaceId(): RaceId | null {
    return this.raceId;
  }

  getGameSpeed(): 1 | 2 {
    return this.gameSpeed;
  }

  getActiveUnits(): CombatUnit[] {
    if (this.pvpRivalArmy) {
      return [...this.pvpPlayerUnits, ...this.pvpRivalUnits];
    }
    return [...this.playerUnits, ...this.enemyUnits];
  }

  getRival(): RivalKingdom | null {
    return this.rival;
  }

  /** Tropas e invasores no campo do rival (em coordenadas locais), fora da Arena. */
  getRivalFieldUnits(): CombatUnit[] {
    return this.rival && !this.pvpRivalArmy ? this.rival.getUnits() : [];
  }

  isOwnUnit(unit: CombatUnit): boolean {
    return this.playerUnits.includes(unit);
  }

  getPlayerUnits(): CombatUnit[] {
    return this.playerUnits;
  }

  getProjectiles(): ProjectileSnapshot[] {
    const own = this.simulator.getProjectiles();
    return this.rival && !this.pvpRivalArmy ? [...own, ...this.rival.getProjectiles()] : own;
  }

  getSelectedShopUnitId(): string | null {
    return this.selectedShopUnitId;
  }

  getSelectedFieldUnit(): CombatUnit | null {
    if (!this.selectedFieldUnitId) return null;
    const units = [...this.getActiveUnits(), ...this.getRivalFieldUnits()];
    return units.find((u) => u.id === this.selectedFieldUnitId) ?? null;
  }

  getMovingUnitId(): string | null {
    return this.movingUnitId;
  }

  getNextWavePreview(): WaveDef | null {
    return this.waves.getCurrentWaveDef();
  }

  getRivalArmy(): ArmySnapshot | null {
    return this.pvpRivalArmy;
  }

  selectRaceAndStart(raceId: RaceId, difficultyId: DifficultyId = 'normal'): void {
    this.resetInternal();
    this.raceId = raceId;
    this.difficulty = DIFFICULTIES[difficultyId];
    this.rival = new RivalKingdom(raceId, this.difficulty, this.events, RIVAL_OFFSET_X);
    this.phase = 'prep';
    this.simulator.setMode('td');
    this.events.emit('sceneReset', { mode: 'td' });
    this.events.emit('bannerMessage', {
      text: `${RACES[raceId].name} prontos! Seu rival é ${this.rival.name}. Posicione as tropas e inicie a Wave 1.`,
      tone: 'info',
    });
    this.events.emit('rivalChanged', this.rival.getStatus());
    this.emitState();
  }

  restartToRaceSelect(): void {
    this.resetInternal();
    this.phase = 'race_select';
    this.events.emit('sceneReset', { mode: 'td' });
    this.emitState();
  }

  private resetInternal(): void {
    this.economy.reset();
    this.waves.reset();
    this.simulator.resetRound();
    this.simulator.setMode('td');
    this.baseHp = this.baseMaxHp;
    this.gameSpeed = 1;
    this.rival = null;
    this.playerUnits = [];
    this.enemyUnits = [];
    this.pvpPlayerUnits = [];
    this.pvpRivalUnits = [];
    this.pvpRivalArmy = null;
    this.pvpElapsed = 0;
    this.selectedShopUnitId = null;
    this.selectedFieldUnitId = null;
    this.movingUnitId = null;
    this.totalEnemiesSlain = 0;
    this.wavesCompleted = 0;
  }

  toggleGameSpeed(): 1 | 2 {
    this.gameSpeed = this.gameSpeed === 1 ? 2 : 1;
    this.emitState();
    return this.gameSpeed;
  }

  selectShopUnit(unitDefId: string | null): void {
    if (this.phase !== 'prep' && this.phase !== 'wave_combat') return;
    this.movingUnitId = null;
    this.selectedFieldUnitId = null;
    this.selectedShopUnitId = this.selectedShopUnitId === unitDefId ? null : unitDefId;
    this.emitState();
  }

  selectFieldUnit(unitId: string | null): void {
    this.selectedShopUnitId = null;
    this.movingUnitId = null;
    this.selectedFieldUnitId = unitId;
    this.emitState();
  }

  startMovingSelectedUnit(): boolean {
    if (this.phase !== 'prep' || !this.selectedFieldUnitId) return false;
    const unit = this.playerUnits.find((u) => u.id === this.selectedFieldUnitId);
    if (!unit) return false;
    this.movingUnitId = unit.id;
    this.selectedShopUnitId = null;
    this.emitState();
    return true;
  }

  cancelPlacementOrMove(): void {
    this.selectedShopUnitId = null;
    this.movingUnitId = null;
    this.emitState();
  }

  isCellOccupied(col: number, row: number, ignoreUnitId?: string): boolean {
    return this.playerUnits.some(
      (u) => u.id !== ignoreUnitId && u.anchorCell.col === col && u.anchorCell.row === row
    );
  }

  canPlaceAtCell(col: number, row: number): { valid: boolean; reason?: string } {
    if (this.phase !== 'prep' && this.phase !== 'wave_combat') {
      return { valid: false, reason: 'Posicionamento indisponível nesta fase.' };
    }
    if (!this.map.isDeployable(col, row)) {
      return { valid: false, reason: 'Só a borda norte e a cidadela não aceitam tropas.' };
    }
    if (this.isCellOccupied(col, row, this.movingUnitId ?? undefined)) {
      return { valid: false, reason: 'Já existe uma tropa nesta posição.' };
    }
    return { valid: true };
  }

  handleCellClick(col: number, row: number): { ok: boolean; message?: string } {
    if (this.phase !== 'prep' && this.phase !== 'wave_combat') {
      return { ok: false };
    }

    // 1. Movendo uma unidade existente (apenas durante preparação)
    if (this.movingUnitId && this.phase === 'prep') {
      const check = this.canPlaceAtCell(col, row);
      if (!check.valid) return { ok: false, message: check.reason };

      const unit = this.playerUnits.find((u) => u.id === this.movingUnitId);
      if (!unit) {
        this.movingUnitId = null;
        this.emitState();
        return { ok: false };
      }
      const pos = this.map.cellToWorld(col, row);
      unit.setAnchor({ col, row }, pos.x, pos.y);
      this.movingUnitId = null;
      this.selectedFieldUnitId = unit.id;
      this.emitState();
      return { ok: true };
    }

    // Clicar numa tropa existente a seleciona, mesmo com uma compra em andamento
    const occupant = this.playerUnits.find((u) => u.anchorCell.col === col && u.anchorCell.row === row);
    if (this.selectedShopUnitId && occupant) {
      this.selectFieldUnit(occupant.id);
      return { ok: true };
    }

    // 2. Comprando e posicionando unidade selecionada na loja
    if (this.selectedShopUnitId) {
      const def = UNIT_MAP[this.selectedShopUnitId];
      if (!def) return { ok: false };

      const econCheck = this.economy.canDeployUnit(def, this.playerUnits.length);
      if (!econCheck.ok) {
        this.events.emit('bannerMessage', { text: econCheck.reason!, tone: 'warning' });
        return { ok: false, message: econCheck.reason };
      }

      const cellCheck = this.canPlaceAtCell(col, row);
      if (!cellCheck.valid) {
        return { ok: false, message: cellCheck.reason };
      }

      this.economy.spendGold(def.cost);
      const world = this.map.cellToWorld(col, row);
      const unit = CombatUnit.fromPlayerUnit(def, 'player', world.x, world.y, { col, row });
      this.playerUnits.push(unit);
      this.events.emit('unitDeployed', { x: world.x, y: world.y });

      this.events.emit('floatingFeedback', {
        x: world.x,
        y: world.y - 24,
        text: `-${def.cost}g`,
        kind: 'gold',
      });

      // Se não tiver mais ouro ou atingir limite, desmarca compra automaticamente
      if (!this.economy.canDeployUnit(def, this.playerUnits.length).ok) {
        this.selectedShopUnitId = null;
      }

      this.selectedFieldUnitId = unit.id;
      this.emitState();
      return { ok: true };
    }

    // 3. Selecionando unidade posicionada na célula clicada
    if (occupant) {
      this.selectedFieldUnitId = occupant.id;
      this.emitState();
      return { ok: true };
    }

    this.selectedFieldUnitId = null;
    this.emitState();
    return { ok: false };
  }

  /** Clique no campo do rival: apenas inspeciona a tropa, sem comandá-la. */
  inspectRivalAt(localX: number, localY: number): void {
    const unit = this.getRivalFieldUnits()
      .filter((u) => u.alive && Math.hypot(u.x - localX, u.y - localY) < 40)
      .sort((a, b) => Math.hypot(a.x - localX, a.y - localY) - Math.hypot(b.x - localX, b.y - localY))[0];
    this.selectFieldUnit(unit?.id ?? null);
  }

  sellSelectedUnit(): number {
    if (this.phase !== 'prep' || !this.selectedFieldUnitId) return 0;
    const idx = this.playerUnits.findIndex((u) => u.id === this.selectedFieldUnitId);
    if (idx === -1) return 0;

    const unit = this.playerUnits[idx];
    const refund = this.economy.sellUnit(unit.cost);
    this.playerUnits.splice(idx, 1);

    this.events.emit('floatingFeedback', {
      x: unit.x,
      y: unit.y - 20,
      text: `+${refund}g`,
      kind: 'gold',
    });

    this.selectedFieldUnitId = null;
    this.movingUnitId = null;
    this.emitState();
    return refund;
  }

  canUpgradeUnit(unit: CombatUnit): { ok: boolean; reason?: string } {
    if (this.phase !== 'prep') return { ok: false, reason: 'Evolua suas tropas entre as waves.' };
    return this.economy.canUpgradeUnit(UNIT_MAP[unit.defId], unit.level);
  }

  /** Evolui a tropa selecionada para o nível 2, pagando em ouro. */
  upgradeSelectedUnit(): boolean {
    const idx = this.playerUnits.findIndex((u) => u.id === this.selectedFieldUnitId);
    if (idx === -1) return false;
    const old = this.playerUnits[idx];
    const check = this.canUpgradeUnit(old);
    if (!check.ok) {
      this.events.emit('bannerMessage', { text: check.reason!, tone: 'warning' });
      return false;
    }

    const def = UNIT_MAP[old.defId];
    const cost = getUpgradeCost(def);
    this.economy.spendGold(cost);
    const unit = CombatUnit.fromPlayerUnit(def, 'player', old.anchorX, old.anchorY, old.anchorCell, 2);
    unit.inheritStats(old);
    unit.facing = old.facing;
    this.playerUnits[idx] = unit;
    this.selectedFieldUnitId = unit.id;
    this.movingUnitId = null;

    this.events.emit('unitUpgraded', { x: unit.x, y: unit.y, color: unit.accentColor, race: unit.race });
    this.events.emit('floatingFeedback', { x: unit.x, y: unit.y - 44, text: `NÍVEL 2!  -${cost}g`, kind: 'gold' });
    this.emitState();
    return true;
  }

  startNextWave(): boolean {
    if (this.phase !== 'prep') return false;
    if (this.playerUnits.length === 0) {
      this.events.emit('bannerMessage', {
        text: 'Posicione pelo menos 1 unidade antes de iniciar a wave!',
        tone: 'warning',
      });
      return false;
    }

    this.rival?.startWave();
    if (this.checkRivalFallen()) return false;

    const wave = this.waves.startCurrentWave();
    if (!wave) return false;

    this.movingUnitId = null;
    this.enemyUnits = [];
    this.simulator.resetRound();
    for (const u of this.playerUnits) {
      u.restoreForNewRound();
    }

    this.phase = 'wave_combat';
    this.events.emit('bannerMessage', {
      text: wave.isBossWave
        ? `⚠️ WAVE ${wave.waveNumber} — CHEFE: ${wave.name}!`
        : `Wave ${wave.waveNumber}: ${wave.name}`,
      tone: wave.isBossWave ? 'boss' : 'info',
    });
    this.events.emit('waveStarted', { isBossWave: Boolean(wave.isBossWave) });
    this.emitState();
    return true;
  }

  beginPvpCombat(): void {
    if (this.phase !== 'pvp_intro') return;
    this.phase = 'pvp_combat';
    this.pvpElapsed = 0;
    this.events.emit('bannerMessage', {
      text: '⚔️ Arena PvP iniciada — Combate automático em andamento!',
      tone: 'boss',
    });
    this.emitState();
  }

  update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05) * this.gameSpeed;

    if (this.phase === 'prep' || this.phase === 'wave_combat') {
      this.rival?.update(dt);
      if (this.checkRivalFallen()) return;
    }

    if (this.phase === 'wave_combat') {
      this.updateWaveCombat(dt);
    } else if (this.phase === 'pvp_combat') {
      this.updatePvpCombat(dt);
    }
  }

  /** A queda da cidadela rival encerra a partida com vitória. */
  private checkRivalFallen(): boolean {
    if (!this.rival?.isDefeated()) return false;
    this.finishMatch('victory', 'rival_destroyed');
    return true;
  }

  private spawnEnemy(enemyId: string, x: number, y: number): void {
    const mods = getEnemyModifiers(this.difficulty, this.waves.getCurrentWaveNumber());
    this.enemyUnits.push(CombatUnit.fromWaveEnemy(ENEMIES[enemyId], x, y, mods));
  }

  private updateWaveCombat(dt: number): void {
    // 1. Spawna inimigos agendados da wave
    const toSpawn = this.waves.update(dt);

    for (const enemyId of toSpawn) {
      const def = ENEMIES[enemyId];
      if (!def) continue;
      const spawnPos = this.map.nextSpawnPos(def.isBoss);
      this.spawnEnemy(enemyId, spawnPos.x, spawnPos.y);
    }

    // 2. Simula combate
    const allUnits = [...this.playerUnits, ...this.enemyUnits];
    this.simulator.update(dt, allUnits, {
      onEnemyKilled: (enemy) => {
        this.totalEnemiesSlain += 1;
        this.economy.addGold(enemy.goldReward);
        this.events.emit('floatingFeedback', {
          x: enemy.x,
          y: enemy.y - 28,
          text: `+${enemy.goldReward}g`,
          kind: 'gold',
        });
        this.emitState();
      },
      onBaseHit: (dmg) => {
        this.baseHp = Math.max(0, this.baseHp - dmg);
        const basePos = this.map.getBaseWorldPos();
        this.events.emit('baseDamaged', {
          amount: dmg,
          currentHp: this.baseHp,
          maxHp: this.baseMaxHp,
          side: 'player',
        });
        this.events.emit('floatingFeedback', {
          x: basePos.x,
          y: basePos.y - 36,
          text: `-${dmg} Base`,
          kind: 'crit',
        });
        this.emitState();
      },
      onSummon: (enemyId, x, y) => this.spawnEnemy(enemyId, x, y),
      onBossPhase: (text) => this.events.emit('bannerMessage', { text: `🔥 ${text}`, tone: 'boss' }),
    });

    // Remove inimigos mortos da lista ativa
    this.enemyUnits = this.enemyUnits.filter((e) => e.alive);

    // 3. Checa derrota (base destruída)
    if (this.baseHp <= 0) {
      this.finishMatch('defeat', 'base_destroyed');
      return;
    }

    // 4. Checa fim da wave
    if (this.waves.getPendingSpawnCount() === 0 && this.enemyUnits.length === 0) {
      const completed = this.waves.completeCurrentWave();
      this.wavesCompleted += 1;
      this.simulator.resetRound();

      if (completed) {
        this.economy.addGold(completed.completionReward);
        this.events.emit('bannerMessage', {
          text: `Wave ${completed.waveNumber} concluída! +${completed.completionReward} ouro.`,
          tone: 'victory',
        });
        this.events.emit('waveCleared', { waveNumber: completed.waveNumber });
      }

      // Restaura exército para próxima preparação ou Arena PvP
      for (const u of this.playerUnits) {
        u.restoreForNewRound();
      }

      if (!this.waves.hasMoreWaves()) {
        // Wave 10 concluída -> inicia fase PvP automaticamente!
        this.preparePvpArena();
      } else {
        this.phase = 'prep';
        this.emitState();
      }
    }
  }

  private preparePvpArena(): void {
    const rival = this.rival;
    if (!this.raceId || !rival) return;

    // O rival termina a própria wave final antes do confronto
    rival.resolveCurrentWave();
    if (this.checkRivalFallen()) return;
    rival.finishPreparation();

    this.selectedShopUnitId = null;
    this.selectedFieldUnitId = null;
    this.movingUnitId = null;
    this.enemyUnits = [];
    this.simulator.setMode('pvp');

    // Serializa exército do jogador para o formato ArmySnapshot (pronto para multiplayer)
    const playerArenaCells = this.map.mapPlayerUnitsToPvpArena(
      this.playerUnits.map((u) => u.anchorCell)
    );
    const totalPlayerGoldValue = this.playerUnits.reduce((sum, u) => sum + u.cost, 0);

    const playerArmy: ArmySnapshot = {
      ownerId: 'local_player',
      ownerName: 'Seu Exército',
      raceId: this.raceId,
      totalGoldValue: totalPlayerGoldValue,
      units: this.playerUnits.map((u, idx) => ({
        unitDefId: u.defId,
        level: u.level,
        col: playerArenaCells[idx].col,
        row: playerArenaCells[idx].row,
      })),
    };

    const rivalArmy = rival.getArenaArmy();
    this.pvpRivalArmy = rivalArmy;

    // Instancia tropas do jogador na Arena (preservando estatísticas acumuladas!)
    this.pvpPlayerUnits = playerArmy.units.map((placed, idx) => {
      const def = UNIT_MAP[placed.unitDefId];
      const world = this.map.cellToWorld(placed.col, placed.row);
      const cell = { col: placed.col, row: placed.row };
      const unit = CombatUnit.fromPlayerUnit(def, 'player', world.x, world.y, cell, placed.level);
      // Preserva histórico de dano/cura/abates da campanha
      const original = this.playerUnits[idx];
      if (original) unit.inheritStats(original);
      return unit;
    });

    // Instancia tropas do rival no lado oposto da Arena
    this.pvpRivalUnits = rivalArmy.units.map((placed) => {
      const def = UNIT_MAP[placed.unitDefId];
      const world = this.map.cellToWorld(placed.col, placed.row);
      const cell = { col: placed.col, row: placed.row };
      return CombatUnit.fromPlayerUnit(def, 'enemy', world.x, world.y, cell, placed.level);
    });

    this.phase = 'pvp_intro';
    this.events.emit('sceneReset', { mode: 'pvp' });
    this.events.emit('pvpIntroReady', { playerArmy, rivalArmy });
    this.emitState();
  }

  private updatePvpCombat(dt: number): void {
    this.pvpElapsed += dt;

    const allArenaUnits = [...this.pvpPlayerUnits, ...this.pvpRivalUnits];
    this.simulator.update(dt, allArenaUnits, {
      onEnemyKilled: () => {},
      onBaseHit: () => {},
      onSummon: () => {},
    });

    const playerAlive = this.pvpPlayerUnits.filter((u) => u.alive);
    const rivalAlive = this.pvpRivalUnits.filter((u) => u.alive);

    if (rivalAlive.length === 0 && playerAlive.length > 0) {
      this.finishMatch('victory', 'pvp_victory');
      return;
    }

    if (playerAlive.length === 0) {
      this.finishMatch('defeat', 'pvp_defeat');
      return;
    }

    // Desempate de segurança caso o combate exceda duração máxima (90s)
    if (this.pvpElapsed >= BALANCE_CONFIG.combat.pvpMaxDurationSeconds) {
      const playerTotalHp = playerAlive.reduce((s, u) => s + u.hp, 0);
      const rivalTotalHp = rivalAlive.reduce((s, u) => s + u.hp, 0);
      if (playerAlive.length > rivalAlive.length || (playerAlive.length === rivalAlive.length && playerTotalHp >= rivalTotalHp)) {
        this.finishMatch('victory', 'pvp_victory');
      } else {
        this.finishMatch('defeat', 'pvp_defeat');
      }
      return;
    }

    this.emitState();
  }

  private finishMatch(
    outcome: 'victory' | 'defeat',
    reason: BattleSummary['reason']
  ): void {
    this.phase = outcome;
    this.simulator.resetRound();

    const statsPool =
      this.pvpPlayerUnits.length > 0 ? this.pvpPlayerUnits : this.playerUnits;
    let mvp: CombatUnit | undefined;
    for (const u of statsPool) {
      const score = u.damageDealt + u.healingDone * 1.15;
      const mvpScore = mvp ? mvp.damageDealt + mvp.healingDone * 1.15 : -1;
      if (score > mvpScore) mvp = u;
    }

    const summary: BattleSummary = {
      outcome,
      reason,
      wavesCompleted: this.wavesCompleted,
      playerRace: this.raceId ?? 'orcs',
      difficultyName: this.difficulty.name,
      rivalRace: this.rival?.raceId,
      rivalName: this.rival?.name,
      baseHpRemaining: this.baseHp,
      baseMaxHp: this.baseMaxHp,
      totalEnemiesSlain: this.totalEnemiesSlain,
      totalGoldEarned: this.economy.getTotalGoldEarned(),
      playerSurvivors:
        this.pvpPlayerUnits.length > 0
          ? this.pvpPlayerUnits.filter((u) => u.alive).length
          : undefined,
      rivalSurvivors:
        this.pvpRivalUnits.length > 0
          ? this.pvpRivalUnits.filter((u) => u.alive).length
          : undefined,
      playerArmySize: this.playerUnits.length,
      rivalArmySize: this.pvpRivalUnits.length > 0 ? this.pvpRivalUnits.length : undefined,
      mvpUnit: mvp
        ? {
            name: mvp.name,
            unitClass: mvp.unitClass,
            damageDealt: Math.round(mvp.damageDealt),
            healingDone: Math.round(mvp.healingDone),
            kills: mvp.kills,
          }
        : undefined,
    };

    this.emitState();
    this.events.emit('battleFinished', summary);
  }

  getStateSnapshot(): StateChangedPayload {
    return {
      phase: this.phase,
      raceId: this.raceId,
      gold: this.economy.getGold(),
      baseHp: this.baseHp,
      baseMaxHp: this.baseMaxHp,
      currentWave: this.waves.getCurrentWaveNumber(),
      totalWaves: this.waves.getTotalWaves(),
      unitCount: this.playerUnits.length,
      maxUnits: this.economy.getMaxUnits(),
      gameSpeed: this.gameSpeed,
      selectedShopUnitId: this.selectedShopUnitId,
      selectedFieldUnitId: this.selectedFieldUnitId,
      movingUnitId: this.movingUnitId,
      enemiesRemaining: this.enemyUnits.length + this.waves.getPendingSpawnCount(),
      pvpPlayerAlive:
        this.pvpPlayerUnits.length > 0
          ? this.pvpPlayerUnits.filter((u) => u.alive).length
          : undefined,
      pvpRivalAlive:
        this.pvpRivalUnits.length > 0
          ? this.pvpRivalUnits.filter((u) => u.alive).length
          : undefined,
    };
  }

  emitState(): void {
    this.events.emit('stateChanged', this.getStateSnapshot());
  }
}
