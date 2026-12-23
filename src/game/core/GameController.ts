import { BALANCE_CONFIG } from '../../data/balance';
import { DIFFICULTIES, DifficultyDef, DifficultyId, getEnemyModifiers } from '../../data/difficulty';
import { ENEMIES } from '../../data/enemies';
import { RACES } from '../../data/races';
import {
  ArmySnapshot,
  BattleSummary,
  GamePhase,
  RaceId,
  UnitLevel,
  WaveDef,
} from '../../data/types';
import { UNIT_MAP } from '../../data/units';
import { getGuardianPower, GuardianId, GUARDIANS } from '../../data/guardians';
import { getSabotageCost, MAX_SABOTAGES_PER_WAVE, SabotageId, SABOTAGES, toSpawnGroups } from '../../data/sabotage';
import { ARENAS_TO_WIN, isArenaNext, nextStep, WAVES_PER_ARENA } from '../../data/schedule';
import { getUpgradeCost } from '../../data/upgrades';
import { BattleSimulator } from './BattleSimulator';
import { CombatUnit } from './CombatUnit';
import { EconomyManager } from './EconomyManager';
import { EventBus, ProjectileSnapshot, StateChangedPayload } from './EventBus';
import { MapLayout } from './MapLayout';
import { Kingdom } from './Kingdom';
import { MatchEndReason, ONLINE_STEP, OnlineMatch, parsePeerMessage, PeerMessage, toWireArmy, WireArmy } from './OnlineMatch';
import { RemoteKingdom } from './RemoteKingdom';
import { RivalKingdom } from './RivalKingdom';
import { roundSeed, seededRng } from './Rng';
import { WaveManager } from './WaveManager';

/** Deslocamento horizontal do campo do rival em relação ao do jogador. */
export const RIVAL_OFFSET_X = BALANCE_CONFIG.grid.canvasWidth + BALANCE_CONFIG.world.rivalGap;

/** A cada quantos passos o progresso da wave é informado ao outro jogador. */
const TICK_REPORT = 12;
/** Espera máxima pelo fim da animação da Arena depois que o resultado oficial chega. */
const ARENA_RESULT_GRACE_MS = 25_000;
/** Pausa para ver quem ficou de pé antes de voltar da Arena ao reino. */
const ARENA_EXIT_SECONDS = 3;

/** Situação da partida online para a interface. */
export interface OnlineStatus {
  opponentName: string;
  /** etapa em preparação, contando waves e Arenas (ver data/schedule) */
  step: number;
  /** relógio local (ms) em que a etapa começa; null enquanto o rival termina a anterior */
  deadline: number | null;
  ready: boolean;
  opponentReady: boolean;
  opponentOnline: boolean;
  connected: boolean;
}

interface OnlineState extends OnlineStatus {
  match: OnlineMatch;
  remote: RemoteKingdom;
  tick: number;
  backlog: number;
  lastTime: number;
  /** cidadela caída: aguarda o servidor encerrar */
  halted: boolean;
  arenaDecided: boolean;
  /** resultado da Arena já anunciado pelo servidor, à espera desta tela terminar o combate */
  pendingRound: { winner: 0 | 1; wins: [number, number]; applyAt: number } | null;
  pendingEnd: { winner: 0 | 1; reason: MatchEndReason; applyAt: number } | null;
}

export class GameController {
  readonly events = new EventBus();
  readonly map = new MapLayout();
  readonly economy = new EconomyManager();
  readonly waves = new WaveManager();
  readonly simulator: BattleSimulator;

  private phase: GamePhase = 'race_select';
  private raceId: RaceId | null = null;
  private difficulty: DifficultyDef = DIFFICULTIES.normal;
  private rival: Kingdom | null = null;
  /** o rival, quando é o computador */
  private ai: RivalKingdom | null = null;
  private online: OnlineState | null = null;
  private guardian: CombatUnit | null = null;
  /** relógio real em ms; substituível em testes */
  clock: () => number = () => performance.now();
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

  /** Arenas vencidas: jogador e rival */
  private score: [number, number] = [0, 0];
  /** segundos até sair da Arena decidida; null fora dessa pausa */
  private arenaExit: number | null = null;
  private incomingSabotage: SabotageId[] = [];
  private sentSabotage: SabotageId[] = [];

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
      return [...this.pvpPlayerUnits, ...this.pvpRivalUnits, ...this.simulator.getSummons()];
    }
    return [...this.getDefenders(), ...this.enemyUnits, ...this.simulator.getSummons()];
  }

  getRival(): Kingdom | null {
    return this.rival;
  }

  /** Tropas e invasores no campo do rival (em coordenadas locais), fora da Arena. */
  getRivalFieldUnits(): CombatUnit[] {
    return this.rival && !this.pvpRivalArmy ? this.rival.getUnits() : [];
  }

  isOnline(): boolean {
    return this.online !== null;
  }

  /** Quem entrou na sala por convite luta no lado direito da Arena, igual nas duas telas. */
  isArenaRightSide(): boolean {
    return this.online?.match.side === 1;
  }

  /** Aliado do jogador local, seja qual for o lado em que ele luta na Arena. */
  isAlly(unit: CombatUnit): boolean {
    const own = this.pvpRivalArmy && this.isArenaRightSide() ? 'enemy' : 'player';
    return unit.team === own;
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

  /** Próxima wave, ou null quando a próxima etapa é uma Arena. */
  getNextWavePreview(): WaveDef | null {
    return this.isArenaNext() ? null : this.waves.getCurrentWaveDef();
  }

  private arenasDone(): number {
    return this.score[0] + this.score[1];
  }

  private isArenaNext(): boolean {
    return isArenaNext(this.wavesCompleted, this.arenasDone());
  }

  getRivalArmy(): ArmySnapshot | null {
    return this.pvpRivalArmy;
  }

  selectRaceAndStart(raceId: RaceId, difficultyId: DifficultyId = 'normal'): void {
    this.resetInternal();
    this.raceId = raceId;
    this.difficulty = DIFFICULTIES[difficultyId];
    this.ai = new RivalKingdom(raceId, this.difficulty, this.events, RIVAL_OFFSET_X);
    this.ai.onSabotage = (id) => this.receiveSabotage(id);
    this.rival = this.ai;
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
    this.ai = null;
    this.online = null;
    this.guardian = null;
    this.map.setRng(Math.random);
    this.simulator.setRng(Math.random);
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
    this.score = [0, 0];
    this.arenaExit = null;
    this.incomingSabotage = [];
    this.sentSabotage = [];
  }

  toggleGameSpeed(): 1 | 2 {
    // Online, o ritmo é o da sala
    if (this.online) return this.gameSpeed;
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
      this.syncArmy();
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
      if (this.phase === 'wave_combat') {
        const { tick } = this.online ?? { tick: 0 };
        this.sendPeer({ k: 'recruit', tick, unit: [def.id, 1, col, row] });
      } else {
        this.syncArmy();
      }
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
    this.syncArmy();
    this.emitState();
    return refund;
  }

  canUpgradeUnit(unit: CombatUnit): { ok: boolean; reason?: string } {
    if (this.phase !== 'prep') return { ok: false, reason: 'Evolua suas tropas entre as waves.' };
    return this.economy.canUpgradeUnit(UNIT_MAP[unit.defId], unit.level);
  }

  /** Evolui a tropa selecionada para o nível seguinte, pagando em ouro. */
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
    const cost = getUpgradeCost(def, old.level);
    const level = (old.level + 1) as UnitLevel;
    this.economy.spendGold(cost);
    const unit = CombatUnit.fromPlayerUnit(def, 'player', old.anchorX, old.anchorY, old.anchorCell, level);
    unit.inheritStats(old);
    unit.facing = old.facing;
    this.playerUnits[idx] = unit;
    this.syncArmy();
    this.selectedFieldUnitId = unit.id;
    this.movingUnitId = null;

    this.events.emit('unitUpgraded', { x: unit.x, y: unit.y, color: unit.accentColor, race: unit.race });
    this.events.emit('floatingFeedback', { x: unit.x, y: unit.y - 44, text: `NÍVEL ${level}!  -${cost}g`, kind: 'gold' });
    this.emitState();
    return true;
  }

  getGuardianId(): GuardianId | null {
    return (this.guardian?.defId as GuardianId) ?? null;
  }

  canSummonGuardian(id: GuardianId): { ok: boolean; reason?: string } {
    if (this.phase !== 'prep') return { ok: false, reason: 'Invoque guardiões entre as waves.' };
    // Trocar de guardião devolve o ouro do anterior
    const gold = this.economy.getGold() + (this.guardian?.cost ?? 0);
    const { cost } = GUARDIANS[id];
    return gold >= cost ? { ok: true } : { ok: false, reason: `Ouro insuficiente (custa ${cost}g).` };
  }

  /** Invoca um guardião para a próxima batalha. Escolher o mesmo de novo cancela e devolve o ouro. */
  toggleGuardian(id: GuardianId): boolean {
    const check = this.canSummonGuardian(id);
    const cancel = this.getGuardianId() === id;
    if (!check.ok && !cancel) {
      this.events.emit('bannerMessage', { text: check.reason!, tone: 'warning' });
      return false;
    }
    if (this.phase !== 'prep') return false;
    if (this.guardian) {
      this.economy.refund(this.guardian.cost);
      if (this.selectedFieldUnitId === this.guardian.id) this.selectedFieldUnitId = null;
      this.guardian = null;
    }
    if (!cancel) {
      const def = GUARDIANS[id];
      this.economy.spendGold(def.cost);
      const pos = this.map.getGuardianPos();
      this.guardian = CombatUnit.fromGuardian(def, 'player', pos.x, pos.y, getGuardianPower(this.wavesCompleted + 1));
      this.events.emit('unitUpgraded', { x: pos.x, y: pos.y, color: def.accentColor });
      this.events.emit('floatingFeedback', { x: pos.x, y: pos.y - 70, text: `-${def.cost}g`, kind: 'gold' });
    }
    this.syncArmy();
    this.emitState();
    return true;
  }

  canSabotage(id: SabotageId): { ok: boolean; reason?: string } {
    if (this.phase !== 'prep') return { ok: false, reason: 'Sabote o rival entre as waves.' };
    if (this.isArenaNext()) return { ok: false, reason: 'A próxima etapa é a Arena: não há wave para sabotar.' };
    const wave = this.wavesCompleted + 1;
    if (wave < SABOTAGES[id].minWave) return { ok: false, reason: `Disponível a partir da Wave ${SABOTAGES[id].minWave}.` };
    if (this.sentSabotage.length >= MAX_SABOTAGES_PER_WAVE) {
      return { ok: false, reason: `Limite de ${MAX_SABOTAGES_PER_WAVE} sabotagens por wave.` };
    }
    const cost = getSabotageCost(id, wave);
    return this.economy.canAfford(cost) ? { ok: true } : { ok: false, reason: `Ouro insuficiente (custa ${cost}g).` };
  }

  /** Paga para reforçar a próxima wave do rival. Não tem volta. */
  sabotage(id: SabotageId): boolean {
    const check = this.canSabotage(id);
    if (!check.ok) {
      this.events.emit('bannerMessage', { text: check.reason!, tone: 'warning' });
      return false;
    }
    this.economy.spendGold(getSabotageCost(id, this.wavesCompleted + 1));
    this.sentSabotage.push(id);
    this.ai?.receiveSabotage(id);
    this.sendPeer({ k: 'sabotage', id });
    this.events.emit('bannerMessage', { text: `😈 ${SABOTAGES[id].name} a caminho do rival!`, tone: 'info' });
    this.emitState();
    return true;
  }

  private receiveSabotage(id: SabotageId): void {
    if (this.incomingSabotage.length >= MAX_SABOTAGES_PER_WAVE) return;
    this.incomingSabotage.push(id);
    this.events.emit('bannerMessage', { text: `😈 Sabotagem! O rival mandou: ${SABOTAGES[id].name}.`, tone: 'warning' });
    this.emitState();
  }

  /** As sabotagens enviadas entraram em campo no reino rival. */
  private sabotageLanded(ids: SabotageId[]): void {
    for (const id of ids) {
      const i = this.sentSabotage.indexOf(id);
      if (i !== -1) this.sentSabotage.splice(i, 1);
    }
    this.emitState();
  }

  private getDefenders(): CombatUnit[] {
    return this.guardian ? [...this.playerUnits, this.guardian] : this.playerUnits;
  }

  startNextWave(): boolean {
    if (this.phase !== 'prep') return false;
    if (this.online) return this.markReady(this.online);
    if (this.playerUnits.length === 0) {
      this.events.emit('bannerMessage', {
        text: 'Posicione pelo menos 1 unidade antes de iniciar a wave!',
        tone: 'warning',
      });
      return false;
    }

    if (this.isArenaNext()) {
      this.preparePvpArena();
      return true;
    }
    this.ai?.startWave();
    this.sentSabotage = [];
    if (this.checkRivalFallen()) return false;
    return this.beginWave();
  }

  private beginWave(): boolean {
    const wave = this.waves.startCurrentWave(toSpawnGroups(this.incomingSabotage, this.waves.getCurrentWaveNumber()));
    if (!wave) return false;
    this.incomingSabotage = [];

    this.movingUnitId = null;
    this.enemyUnits = [];
    this.simulator.resetRound();
    for (const u of this.getDefenders()) {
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
    if (this.phase !== 'pvp_intro' || !this.pvpRivalArmy) return;
    this.phase = 'pvp_combat';
    this.pvpElapsed = 0;
    this.events.emit('bannerMessage', {
      text: '⚔️ Arena PvP iniciada — Combate automático em andamento!',
      tone: 'boss',
    });
    this.emitState();
  }

  update(rawDt: number): void {
    if (this.online) {
      this.updateOnline(this.online);
      return;
    }
    const dt = Math.min(rawDt, 0.05) * this.gameSpeed;

    if (this.phase === 'prep' || this.phase === 'wave_combat') {
      this.ai?.update(dt);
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
    if (this.online || !this.rival?.isDefeated()) return false;
    this.finishMatch('victory', 'rival_destroyed');
    return true;
  }

  private spawnEnemy(enemyId: string, x: number, y: number, sabotage = false): void {
    const mods = getEnemyModifiers(this.difficulty, this.waves.getCurrentWaveNumber());
    this.enemyUnits.push(CombatUnit.fromWaveEnemy(ENEMIES[enemyId], x, y, mods, sabotage));
  }

  private updateWaveCombat(dt: number): void {
    // 1. Spawna inimigos agendados da wave
    const toSpawn = this.waves.update(dt);

    for (const { enemyId, sabotage } of toSpawn) {
      const def = ENEMIES[enemyId];
      if (!def) continue;
      const spawnPos = this.map.nextSpawnPos(def.isBoss);
      this.spawnEnemy(enemyId, spawnPos.x, spawnPos.y, sabotage);
    }

    // 2. Simula combate
    const allUnits = [...this.getDefenders(), ...this.enemyUnits];
    this.simulator.update(dt, allUnits, {
      onEnemyKilled: (enemy) => {
        this.totalEnemiesSlain += 1;
        if (enemy.goldReward > 0) {
          this.economy.addGold(enemy.goldReward);
          this.events.emit('floatingFeedback', {
            x: enemy.x,
            y: enemy.y - 28,
            text: `+${enemy.goldReward}g`,
            kind: 'gold',
          });
        }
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
      if (this.online) {
        this.online.halted = true;
        this.online.match.citadelFell();
      } else {
        this.finishMatch('defeat', 'base_destroyed');
      }
      return;
    }

    // 4. Checa fim da wave
    if (this.waves.getPendingSpawnCount() === 0 && this.enemyUnits.length === 0) {
      const completed = this.waves.completeCurrentWave();
      this.wavesCompleted += 1;
      this.guardian = null;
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

      if (this.online) {
        this.phase = 'prep';
        this.finishOnlineWave(this.online);
      } else {
        // Antes de cada Arena também há uma preparação, para gastar o ouro
        this.phase = 'prep';
        this.emitState();
      }
    }
  }

  private preparePvpArena(): void {
    const ai = this.ai;
    if (!ai) return;
    // O rival termina a própria wave antes do confronto
    ai.resolveCurrentWave();
    if (this.checkRivalFallen()) return;
    ai.finishPreparation(true);
    this.enterArena(ai.getArmy());
  }

  private enterArena(rivalArmy: WireArmy): void {
    const rival = this.rival;
    if (!this.raceId || !rival) return;
    this.selectedShopUnitId = null;
    this.selectedFieldUnitId = null;
    this.movingUnitId = null;
    this.enemyUnits = [];
    this.simulator.resetRound();
    this.simulator.setMode('pvp');

    const right = this.isArenaRightSide();
    const ownArmy = toWireArmy(this.playerUnits, this.guardian);
    this.pvpPlayerUnits = this.deployInArena(ownArmy, right ? 'enemy' : 'player');
    this.pvpRivalUnits = this.deployInArena(rivalArmy, right ? 'player' : 'enemy');
    // Preserva histórico de dano/cura/abates da campanha
    this.playerUnits.forEach((u, i) => this.pvpPlayerUnits[i].inheritStats(u));

    const describe = (army: WireArmy, units: CombatUnit[], ownerName: string, raceId: RaceId): ArmySnapshot => ({
      ownerId: ownerName,
      ownerName,
      raceId,
      totalGoldValue: units.reduce((sum, u) => sum + u.cost, 0),
      guardian: army.guardian,
      units: units.filter((u) => !u.isGuardian).map((u) => ({ unitDefId: u.defId, level: u.level, ...u.anchorCell })),
    });
    const playerArmy = describe(ownArmy, this.pvpPlayerUnits, 'Seu Exército', this.raceId);
    this.pvpRivalArmy = describe(rivalArmy, this.pvpRivalUnits, rival.name, rival.raceId);

    this.phase = 'pvp_intro';
    this.events.emit('sceneReset', { mode: 'pvp' });
    this.events.emit('pvpIntroReady', { playerArmy, rivalArmy: this.pvpRivalArmy });
    this.emitState();
  }

  /** Posiciona um exército no seu lado da Arena: 'player' à esquerda, 'enemy' espelhado à direita. */
  private deployInArena(army: WireArmy, team: 'player' | 'enemy'): CombatUnit[] {
    const cells = this.map.mapPlayerUnitsToPvpArena(army.units.map(([, , col, row]) => ({ col, row })));
    const units = army.units.map(([id, level], i) => {
      const cell = { col: team === 'enemy' ? this.map.cols - 1 - cells[i].col : cells[i].col, row: cells[i].row };
      const pos = this.map.cellToWorld(cell.col, cell.row);
      return CombatUnit.fromPlayerUnit(UNIT_MAP[id], team, pos.x, pos.y, cell, level);
    });
    if (army.guardian) {
      const pos = this.map.getGuardianPos(team);
      const power = getGuardianPower(this.wavesCompleted + 1);
      units.push(CombatUnit.fromGuardian(GUARDIANS[army.guardian], team, pos.x, pos.y, power));
    }
    return units;
  }

  private updatePvpCombat(dt: number): void {
    if (this.arenaExit !== null) {
      this.arenaExit -= dt / this.gameSpeed;
      if (this.arenaExit <= 0) this.leaveArena();
      return;
    }
    this.pvpElapsed += dt;

    // Sempre esquerda e depois direita, para o combate ser idêntico nos dois computadores
    const right = this.isArenaRightSide();
    const leftUnits = right ? this.pvpRivalUnits : this.pvpPlayerUnits;
    const rightUnits = right ? this.pvpPlayerUnits : this.pvpRivalUnits;
    this.simulator.update(dt, [...leftUnits, ...rightUnits], {
      onEnemyKilled: () => {},
      onBaseHit: () => {},
      onSummon: () => {},
    });

    const l = leftUnits.filter((u) => u.alive);
    const r = rightUnits.filter((u) => u.alive);
    const timeUp = this.pvpElapsed >= BALANCE_CONFIG.combat.pvpMaxDurationSeconds;
    if (l.length > 0 && r.length > 0 && !timeUp) {
      this.emitState();
      return;
    }
    // No limite de tempo vence quem tem mais tropas de pé e, no empate, mais vida somada
    const hp = (units: CombatUnit[]) => units.reduce((sum, u) => sum + u.hp, 0);
    const leftWins = l.length !== r.length ? l.length > r.length : l.length > 0 && hp(l) >= hp(r);

    if (this.online) {
      this.online.arenaDecided = true;
      this.online.match.arenaResult(leftWins ? 0 : 1);
      this.emitState();
      return;
    }
    const score: [number, number] = [...this.score];
    score[leftWins ? 0 : 1] += 1;
    this.finishArenaRound(leftWins, score);
    if (score[0] >= ARENAS_TO_WIN) this.finishMatch('victory', 'pvp_victory');
    else if (score[1] >= ARENAS_TO_WIN) this.finishMatch('defeat', 'pvp_defeat');
  }

  /** Marca o ponto da Arena e, se a partida continua, prepara a volta ao reino. */
  private finishArenaRound(won: boolean, score: [number, number]): void {
    this.score = score;
    if (Math.max(...score) < ARENAS_TO_WIN) {
      this.arenaExit = ARENA_EXIT_SECONDS;
      this.events.emit('bannerMessage', {
        text: `${won ? '🏆 Você venceu' : '💀 Você perdeu'} a Arena ${this.arenasDone()}! Placar: ${score[0]} x ${score[1]}`,
        tone: won ? 'victory' : 'warning',
      });
    }
    this.emitState();
  }

  private leaveArena(): void {
    this.arenaExit = null;
    // Leva de volta o histórico de dano, cura e abates; o guardião lutou a batalha dele
    if (this.pvpRivalArmy) this.playerUnits.forEach((u, i) => u.inheritStats(this.pvpPlayerUnits[i]));
    this.pvpPlayerUnits = [];
    this.pvpRivalUnits = [];
    this.pvpRivalArmy = null;
    this.guardian = null;
    this.rival?.leaveArena();
    this.selectedFieldUnitId = null;
    this.simulator.resetRound();
    this.simulator.setMode('td');
    this.phase = 'prep';
    this.events.emit('sceneReset', { mode: 'td' });
    this.emitState();
  }

  // ==================== Partida online ====================

  startOnline(match: OnlineMatch): void {
    this.resetInternal();
    this.raceId = match.raceId;
    this.difficulty = DIFFICULTIES[match.difficulty];
    this.gameSpeed = match.speed;
    const remote = new RemoteKingdom(match, this.events, RIVAL_OFFSET_X);
    this.rival = remote;
    remote.onSabotaged = (ids) => this.sabotageLanded(ids);
    this.online = {
      match,
      remote,
      opponentName: match.opponent.name,
      step: 1,
      deadline: null,
      ready: false,
      opponentReady: false,
      opponentOnline: true,
      connected: true,
      tick: 0,
      backlog: 0,
      lastTime: this.clock(),
      halted: false,
      arenaDecided: false,
      pendingRound: null,
      pendingEnd: null,
    };
    this.phase = 'prep';
    this.simulator.setMode('td');
    this.events.emit('sceneReset', { mode: 'td' });
    this.events.emit('bannerMessage', {
      text: `Partida contra ${match.opponent.name} (${RACES[match.opponent.raceId].name}). Monte sua defesa!`,
      tone: 'info',
    });
    this.events.emit('rivalChanged', remote.getStatus());
    this.emitState();
  }

  /** O servidor abriu a preparação de uma etapa, que começa em `msLeft`. */
  onlinePrep(step: number, msLeft: number): void {
    if (!this.online) return;
    this.online.step = step;
    this.online.deadline = this.clock() + msLeft;
    this.emitState();
  }

  /** O servidor liberou a etapa para os dois jogadores ao mesmo tempo. */
  onlineGo(step: number): void {
    const o = this.online;
    if (!o) return;
    // Esta tela ainda mostrava a Arena anterior: volta já para o reino
    if (o.pendingRound) this.applyRound(o);
    if (this.arenaExit !== null) this.leaveArena();
    if (this.phase !== 'prep') return;
    o.ready = false;
    o.opponentReady = false;
    o.deadline = null;
    o.step = step + 1;
    const army = toWireArmy(this.playerUnits, this.guardian);

    if (this.isArenaNext()) {
      this.sendPeer({ k: 'arena', army });
      this.selectedShopUnitId = null;
      this.movingUnitId = null;
      const rng = seededRng(roundSeed(o.match.seed, 2, step));
      this.simulator.setRng(rng);
      o.arenaDecided = false;
      // A Arena abre assim que o exército do rival chegar
      this.phase = 'pvp_intro';
      this.emitState();
      return;
    }

    const wave = this.wavesCompleted + 1;
    const rng = seededRng(roundSeed(o.match.seed, o.match.side, wave));
    this.map.setRng(rng);
    this.simulator.setRng(rng);
    o.tick = 0;
    this.sendPeer({ k: 'wave', wave, baseHp: this.baseHp, army, sabotage: [...this.incomingSabotage] });
    this.beginWave();
  }

  onlinePeerMessage(raw: unknown): void {
    const o = this.online;
    if (!o) return;
    const msg = parsePeerMessage(raw, o.match.opponent.raceId);
    if (msg?.k === 'sabotage') this.receiveSabotage(msg.id);
    else if (msg) o.remote.receive(msg);
  }

  setOnlineFlags(flags: Partial<Pick<OnlineStatus, 'opponentReady' | 'opponentOnline' | 'connected'>>): void {
    if (!this.online) return;
    Object.assign(this.online, flags);
    this.emitState();
  }

  /** Placar oficial de uma Arena; espera esta tela terminar de mostrar o combate. */
  onlineRound(winner: 0 | 1, wins: [number, number]): void {
    const o = this.online;
    if (!o) return;
    o.pendingRound = { winner, wins, applyAt: this.clock() + ARENA_RESULT_GRACE_MS };
    if (o.arenaDecided) this.applyRound(o);
  }

  private applyRound(o: OnlineState): void {
    const round = o.pendingRound;
    if (!round) return;
    o.pendingRound = null;
    o.arenaDecided = true;
    const { side } = o.match;
    this.finishArenaRound(round.winner === side, [round.wins[side], round.wins[1 - side]]);
  }

  /** Resultado oficial, decidido pelo servidor. */
  onlineFinish(winner: 0 | 1, reason: MatchEndReason): void {
    const o = this.online;
    if (!o || this.phase === 'victory' || this.phase === 'defeat') return;
    if (reason === 'arena' && !o.arenaDecided) {
      // Deixa esta tela terminar de mostrar o combate
      o.pendingEnd = { winner, reason, applyAt: this.clock() + ARENA_RESULT_GRACE_MS };
      return;
    }
    const won = winner === o.match.side;
    const reasons: Record<MatchEndReason, BattleSummary['reason']> = {
      citadel: won ? 'rival_destroyed' : 'base_destroyed',
      arena: won ? 'pvp_victory' : 'pvp_defeat',
      left: 'opponent_left',
    };
    this.finishMatch(won ? 'victory' : 'defeat', reasons[reason]);
  }

  private markReady(o: OnlineState): boolean {
    if (o.ready) return false;
    if (this.playerUnits.length === 0) {
      this.events.emit('bannerMessage', { text: 'Posicione pelo menos 1 unidade antes de ficar pronto!', tone: 'warning' });
      return false;
    }
    o.ready = true;
    o.match.ready(o.step);
    this.emitState();
    return true;
  }

  private sendPeer(msg: PeerMessage): void {
    this.online?.match.send(msg);
  }

  /** Mostra ao rival a formação atual, para ele poder espiar durante a preparação. */
  private syncArmy(): void {
    if (this.online) this.sendPeer({ k: 'army', army: toWireArmy(this.playerUnits, this.guardian) });
  }

  private finishOnlineWave(o: OnlineState): void {
    this.sendPeer({ k: 'end', tick: o.tick, baseHp: this.baseHp });
    o.match.waveDone(nextStep(this.wavesCompleted, this.arenasDone()) - 1);
    this.emitState();
  }

  /**
   * Usa o relógio real, e não o do Phaser, para a partida continuar quando a aba
   * fica em segundo plano. O atraso acumulado é recuperado em passos fixos.
   */
  private updateOnline(o: OnlineState): void {
    const now = this.clock();
    o.backlog += (Math.min(120_000, now - o.lastTime) / 1000) * this.gameSpeed;
    o.lastTime = now;

    const startedAt = performance.now();
    while (o.backlog >= ONLINE_STEP && this.online === o) {
      o.backlog -= ONLINE_STEP;
      this.stepOnline(o);
      // Não trava a tela: o que sobrar fica para a próxima chamada
      if (performance.now() - startedAt > 24) break;
    }

    if (o.pendingRound && now >= o.pendingRound.applyAt) this.applyRound(o);
    if (o.pendingEnd && (o.arenaDecided || now >= o.pendingEnd.applyAt)) {
      const { winner, reason } = o.pendingEnd;
      o.pendingEnd = null;
      o.arenaDecided = true;
      this.onlineFinish(winner, reason);
    }
  }

  private stepOnline(o: OnlineState): void {
    if (this.phase === 'prep' || this.phase === 'wave_combat' || (this.phase === 'pvp_intro' && !this.pvpRivalArmy)) {
      o.remote.step();
    }
    if (this.phase === 'wave_combat' && !o.halted) {
      o.tick += 1;
      this.updateWaveCombat(ONLINE_STEP);
      if (this.phase === 'wave_combat' && o.tick % TICK_REPORT === 0) this.sendPeer({ k: 'tick', tick: o.tick });
    } else if (this.phase === 'pvp_intro' && !this.pvpRivalArmy) {
      const army = o.remote.takeArenaArmy();
      if (army) this.enterArena(army);
    } else if (this.arenaExit !== null || (this.phase === 'pvp_combat' && !o.arenaDecided)) {
      this.updatePvpCombat(ONLINE_STEP);
    }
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
      online: this.online !== null,
      score: [...this.score],
      totalWaves: this.waves.getTotalWaves(),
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
      playerArmySize: this.pvpPlayerUnits.length || this.playerUnits.length,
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
      guardian: this.getGuardianId(),
      arenaNext: this.raceId !== null && this.isArenaNext(),
      arenaNumber: Math.max(1, Math.ceil(this.wavesCompleted / WAVES_PER_ARENA)),
      score: [...this.score],
      incomingSabotage: [...this.incomingSabotage],
      sentSabotage: [...this.sentSabotage],
      online: this.online,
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
