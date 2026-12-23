/**
 * Calendário da partida: a cada 10 waves há uma Arena, e vence quem ganhar duas.
 * O servidor (server/lobby.mjs) segue o mesmo calendário.
 */
export const WAVES_PER_ARENA = 10;
export const ARENAS_TO_WIN = 2;
export const TOTAL_ARENAS = 3;

/** Etapa seguinte da partida, contando waves e Arenas a partir de 1. */
export function nextStep(wavesDone: number, arenasDone: number): number {
  return wavesDone + arenasDone + 1;
}

export function isArenaNext(wavesDone: number, arenasDone: number): boolean {
  return Math.floor(wavesDone / WAVES_PER_ARENA) > arenasDone;
}
