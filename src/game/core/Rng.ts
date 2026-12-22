export type Rng = () => number;

/** Gerador com semente (mulberry32): a mesma semente produz a mesma sequência nos dois computadores. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semente própria de cada wave de cada reino. */
export function roundSeed(matchSeed: number, side: number, round: number): number {
  return (matchSeed ^ Math.imul(side + 1, 0x9e3779b1) ^ Math.imul(round, 0x85ebca6b)) >>> 0;
}
