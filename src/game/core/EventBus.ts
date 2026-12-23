import {
  AbilityEffectType,
  ArmySnapshot,
  BattleSummary,
  GamePhase,
  RaceId,
  SpellVisual,
  TeamSide,
  UnitLevel,
} from '../../data/types';

import type { GuardianId } from '../../data/guardians';
import type { SabotageId } from '../../data/sabotage';
import type { OnlineStatus } from './GameController';

export interface FloatingFeedbackEvent {
  x: number;
  y: number;
  text: string;
  kind: 'damage' | 'crit' | 'heal' | 'shield' | 'lifesteal' | 'gold' | 'ability' | 'debuff';
}

export interface AbilityFxEvent {
  x: number;
  y: number;
  targetX?: number;
  targetY?: number;
  radius: number;
  color: number;
  effectType: AbilityEffectType;
  race?: RaceId;
  empowered?: boolean; // magia de nível 2 ou 3
  vfx?: SpellVisual;
  label: string;
}

/** Situação do reino rival, exibida no painel sobre o campo. */
export interface RivalStatus {
  name: string;
  raceId: RaceId;
  baseHp: number;
  baseMaxHp: number;
  unitCount: number;
  maxUnits: number;
  enemiesRemaining: number;
  fighting: boolean;
  guardian: GuardianId | null;
}

export type ProjectileKind = 'arrow' | 'magic' | 'axe' | 'heal' | 'bomb';

export interface ProjectileSnapshot {
  id: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  color: number;
  kind: ProjectileKind;
  race?: RaceId;
  empowered: boolean; // disparado por habilidade especial
  level: UnitLevel;
}

export interface StateChangedPayload {
  phase: GamePhase;
  raceId: RaceId | null;
  gold: number;
  baseHp: number;
  baseMaxHp: number;
  currentWave: number;
  totalWaves: number;
  unitCount: number;
  maxUnits: number;
  gameSpeed: 1 | 2;
  selectedShopUnitId: string | null;
  selectedFieldUnitId: string | null;
  movingUnitId: string | null;
  enemiesRemaining: number;
  guardian: GuardianId | null;
  /** a próxima etapa é uma Arena, e não uma wave */
  arenaNext: boolean;
  /** Arena atual ou seguinte, a partir de 1 */
  arenaNumber: number;
  /** Arenas vencidas: jogador e rival */
  score: [number, number];
  /** monstros que o rival mandou para a próxima wave do jogador */
  incomingSabotage: SabotageId[];
  /** monstros que o jogador mandou e ainda não chegaram ao rival */
  sentSabotage: SabotageId[];
  online: OnlineStatus | null;
  pvpPlayerAlive?: number;
  pvpRivalAlive?: number;
}

export interface GameEventMap {
  stateChanged: StateChangedPayload;
  floatingFeedback: FloatingFeedbackEvent;
  abilityFx: AbilityFxEvent;
  unitAttacked: { attackerId: string; targetId: string };
  projectileImpact: { x: number; y: number; color: number; kind: ProjectileKind; empowered: boolean };
  unitUpgraded: { x: number; y: number; color: number; race?: RaceId };
  unitDied: { unitId: string; x: number; y: number; color: number; isBoss: boolean };
  baseDamaged: { amount: number; currentHp: number; maxHp: number; side: 'player' | 'rival' };
  rivalChanged: RivalStatus;
  bossPhase: { x: number; y: number; color: number };
  cameraMoved: { view: 'home' | 'rival' | 'overview' };
  waveStarted: { isBossWave: boolean };
  waveCleared: { waveNumber: number };
  unitDeployed: { x: number; y: number };
  bannerMessage: { text: string; tone: 'info' | 'warning' | 'boss' | 'victory' };
  pvpIntroReady: { playerArmy: ArmySnapshot; rivalArmy: ArmySnapshot };
  battleFinished: BattleSummary;
  sceneReset: { mode: 'td' | 'pvp' };
}

type Listener<T> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<keyof GameEventMap, Set<Listener<unknown>>>();

  on<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const set = this.listeners.get(event)!;
    set.add(listener as Listener<unknown>);
    return () => {
      set.delete(listener as Listener<unknown>);
    };
  }

  emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      listener(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

export type SideLookup = TeamSide;
