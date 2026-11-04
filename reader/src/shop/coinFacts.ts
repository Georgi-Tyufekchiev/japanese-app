import { getDatabase } from '@/services/db/connection';
import type { Database } from '@/services/db/dbTypes';
import { localDateString } from '@/services/srs/dates';

import { balance, earnedByDay, type CoinFacts, type DayCoins, type LocalDay, type Purchase } from './coins';

/**
 * The facts coins are made of, read from the learner's data (docs/pc-shop.md 2.5): plain columns, with the days
 * bucketed in JS (`localDay`), because SQLite WebAssembly's 'localtime' has no reliable time zone.
 */

/** An ISO timestamp's local day in this PC's time zone. */
export const localDayOf: LocalDay = (iso) => localDateString(new Date(iso));

export async function loadCoinFacts(db: Database = getDatabase()): Promise<CoinFacts> {
  const [reviews, marks, lines, dailies] = await Promise.all([
    db.getAllAsync<{ reviewed_at: string; practice: number; mode: 'writing' | 'flashcard'; word_id: number | null; grade: number }>(
      // English -> Japanese reviews earn nothing yet (a word's known-word credit reads its reading reviews only).
      "SELECT reviewed_at, practice, mode, word_id, grade FROM review_log WHERE mode IN ('writing', 'flashcard')",
    ),
    db.getAllAsync<{ word_id: number; updated_at: string }>("SELECT word_id, updated_at FROM word_states WHERE state = 'known'"),
    db.getAllAsync<{ created_at: string }>('SELECT created_at FROM mined_sentences'),
    loadDailies(db),
  ]);
  return {
    reviews: reviews.map((r) => ({ at: r.reviewed_at, practice: r.practice === 1, mode: r.mode, wordId: r.word_id, grade: r.grade })),
    wordMarks: marks.map((m) => ({ wordId: m.word_id, at: m.updated_at })),
    savedLines: lines.map((l) => ({ at: l.created_at })),
    dailies,
  };
}

/**
 * One entry per game and puzzle day (`daily_results` has a row per level too, so a game solved at five levels counts
 * once; docs/daily-games.md 7), on the local day it was played: a puzzle that waited pays when it is solved, under that
 * day's cap, never into the past. Where the table doesn't exist (an older database) this source earns nothing.
 */
async function loadDailies(db: Database): Promise<CoinFacts['dailies']> {
  try {
    const table = await db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'daily_results'",
    );
    if (!table) return [];
    const rows = await db.getAllAsync<{ game: string; day: string; solved: number; at: string }>(
      'SELECT game, day, solved, COALESCE(finished_at, updated_at) AS at FROM daily_results ORDER BY game, day, level',
    );
    // Per game and puzzle day: solved at any level, played when first solved (else first played).
    const puzzles = new Map<string, { solved: boolean; at: string }>();
    for (const r of rows) {
      const key = `${r.game}|${r.day}`;
      const solved = r.solved === 1;
      const seen = puzzles.get(key);
      if (!seen || (solved && !seen.solved) || (solved === seen.solved && r.at < seen.at)) puzzles.set(key, { solved, at: r.at });
    }
    return [...puzzles.values()]
      .map((p) => ({ day: localDayOf(p.at), solved: p.solved }))
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  } catch {
    return [];
  }
}

export interface CoinStatus {
  /** What can be spent. */
  balance: number;
  /** Lifetime coins earned. */
  earned: number;
  /** Today's coins, if anything counted today. */
  today: DayCoins | null;
}

/** Everything the badge and the shop need, from the facts and what was bought. */
export function coinStatus(facts: CoinFacts, purchases: readonly Purchase[], now: Date = new Date()): CoinStatus {
  const days = earnedByDay(facts, localDayOf);
  let total = 0;
  for (const day of days.values()) total += day.total;
  return { balance: balance(total, purchases), earned: total, today: days.get(localDateString(now)) ?? null };
}
