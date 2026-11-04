import type { DailyGame, DailyLevel } from '@/types/daily';

/**
 * Seeds for the daily games (docs/daily-games.md 2): a puzzle depends only on the date, the game and the level, so
 * everyone at a level gets the same one. FNV-1a (as `dayIndex` in utils/today.ts) spreads the key; mulberry32 gives the
 * stream. Never `Math.random`.
 */

/** FNV-1a hash of a string, as an unsigned 32-bit number. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** The seed of one game on one day at one level; `attempt` moves on when a checker rejects the puzzle. */
export function dailySeed(day: string, game: DailyGame, level: DailyLevel, attempt = 0, slot = 0): number {
  return hashString(`${day}|${game}|${level}|${slot}|${attempt}`);
}

export interface Random {
  /** A float in [0, 1). */
  next(): number;
  /** An integer in [0, n). */
  int(n: number): number;
  pick<T>(items: readonly T[]): T;
  /** A shuffled copy (Fisher–Yates). */
  shuffle<T>(items: readonly T[]): T[];
}

/** A seeded generator (mulberry32): the same seed gives the same stream on the phone, the PC and in tests. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);
  return {
    next,
    int,
    pick: (items) => items[int(items.length)],
    shuffle: (items) => {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = int(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

/** How many seeds a generator tries before it gives up (the integration test makes sure no day gets there). */
export const MAX_ATTEMPTS = 60;

/** Thrown when no seed gives a puzzle the checker accepts. */
export class NoPuzzleError extends Error {
  constructor(game: DailyGame, day: string, level: DailyLevel) {
    super(`No ${game} puzzle for ${day} at N${level}`);
    this.name = 'NoPuzzleError';
  }
}
