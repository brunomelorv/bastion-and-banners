import { BALANCE_CONFIG } from '../../data/balance';
import { DifficultyId } from '../../data/difficulty';
import { RACES } from '../../data/races';
import { GuardianId, GUARDIANS } from '../../data/guardians';
import { MAX_SABOTAGES_PER_WAVE, SabotageId, SABOTAGES } from '../../data/sabotage';
import { RaceId, UnitLevel } from '../../data/types';
import { UNIT_MAP } from '../../data/units';
import { MAX_LEVEL } from '../../data/upgrades';
import type { CombatUnit } from './CombatUnit';

/** Passo fixo da simulação online. */
export const ONLINE_STEP = 1 / 60;

/** Tropa em formato compacto: id, nível, coluna e linha no campo TD. */
export type WireUnit = [string, UnitLevel, number, number];

export interface WireArmy {
  units: WireUnit[];
  guardian: GuardianId | null;
}

export function toWireArmy(units: CombatUnit[], guardian: CombatUnit | null): WireArmy {
  return {
    units: units.map((u) => [u.defId, u.level, u.anchorCell.col, u.anchorCell.row]),
    guardian: (guardian?.defId as GuardianId) ?? null,
  };
}

/**
 * O que um jogador conta ao outro. Cada computador simula o próprio reino e
 * repete o do rival a partir destas mensagens; `tick` conta passos desde o início da wave.
 */
export type PeerMessage =
  | { k: 'army'; army: WireArmy }
  | { k: 'wave'; wave: number; baseHp: number; army: WireArmy; sabotage: SabotageId[] }
  | { k: 'sabotage'; id: SabotageId }
  | { k: 'tick'; tick: number }
  | { k: 'recruit'; tick: number; unit: WireUnit }
  | { k: 'end'; tick: number; baseHp: number }
  | { k: 'arena'; army: WireArmy };

export type MatchEndReason = 'citadel' | 'arena' | 'left';

/** Conexão da partida, vista pelas regras do jogo. */
export interface OnlineMatch {
  seed: number;
  side: 0 | 1;
  difficulty: DifficultyId;
  speed: 1 | 2;
  raceId: RaceId;
  opponent: { name: string; raceId: RaceId };
  send(msg: PeerMessage): void;
  ready(step: number): void;
  waveDone(step: number): void;
  citadelFell(): void;
  arenaResult(winner: 0 | 1): void;
}

const has = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);
const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function parseUnit(raw: unknown, raceId: RaceId): WireUnit | null {
  if (!Array.isArray(raw)) return null;
  const [id, level, col, row] = raw;
  const { cols, rows } = BALANCE_CONFIG.grid;
  if (typeof id !== 'string' || !has(UNIT_MAP, id) || UNIT_MAP[id].race !== raceId) return null;
  if (!isInt(level, 1, MAX_LEVEL) || !isInt(col, 0, cols - 1) || !isInt(row, 1, rows - 1)) return null;
  return [id, level as UnitLevel, col, row];
}

function parseArmy(raw: unknown, raceId: RaceId): WireArmy | null {
  const a = raw as { units?: unknown; guardian?: unknown } | null;
  if (!a || !Array.isArray(a.units) || a.units.length > BALANCE_CONFIG.economy.maxUnitsOnField) return null;
  const units = a.units.map((u) => parseUnit(u, raceId));
  const guardian = a.guardian ?? null;
  if (units.some((u) => !u)) return null;
  if (guardian !== null && !(typeof guardian === 'string' && has(GUARDIANS, guardian))) return null;
  return { units: units as WireUnit[], guardian: guardian as GuardianId | null };
}

const isSabotageId = (v: unknown): v is SabotageId => typeof v === 'string' && has(SABOTAGES, v);

function parseSabotages(raw: unknown): SabotageId[] | null {
  return Array.isArray(raw) && raw.length <= MAX_SABOTAGES_PER_WAVE && raw.every(isSabotageId) ? raw : null;
}

/** Confere o que chegou da rede; mensagens inválidas são descartadas. */
export function parsePeerMessage(raw: unknown, raceId: RaceId): PeerMessage | null {
  const m = raw as Record<string, unknown> | null;
  if (!m || typeof m !== 'object') return null;
  const tickOk = isInt(m.tick, 0, 1e6);
  const hpOk = isInt(m.baseHp, 0, BALANCE_CONFIG.base.maxHp);
  switch (m.k) {
    case 'army':
    case 'arena': {
      const army = parseArmy(m.army, raceId);
      return army && { k: m.k, army };
    }
    case 'wave': {
      const army = parseArmy(m.army, raceId);
      const sabotage = parseSabotages(m.sabotage);
      return army && sabotage && hpOk && isInt(m.wave, 1, 99)
        ? { k: 'wave', wave: m.wave, baseHp: m.baseHp as number, army, sabotage }
        : null;
    }
    case 'sabotage':
      return isSabotageId(m.id) ? { k: 'sabotage', id: m.id } : null;
    case 'tick':
      return tickOk ? { k: 'tick', tick: m.tick as number } : null;
    case 'end':
      return tickOk && hpOk ? { k: 'end', tick: m.tick as number, baseHp: m.baseHp as number } : null;
    case 'recruit': {
      const unit = parseUnit(m.unit, raceId);
      return unit && tickOk ? { k: 'recruit', tick: m.tick as number, unit } : null;
    }
    default:
      return null;
  }
}

export function isRaceId(v: unknown): v is RaceId {
  return typeof v === 'string' && has(RACES, v);
}
