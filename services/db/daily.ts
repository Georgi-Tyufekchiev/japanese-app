import type { DailyGame, DailyLevel, DailyResult } from '@/types/daily';

import { getDatabase } from './connection';
import { runInTransactionAsync } from './transaction';

/**
 * Results of the daily games (docs/daily-games.md 7). KanjiApp has no game screens; Onigi Reader writes these and the
 * rows travel in backups and syncs. A game never writes a review or changes a box.
 */
interface DailyResultRow {
  game: DailyGame;
  day: string;
  level: DailyLevel;
  solved: number;
  score: number | null;
  result: string;
  finished_at: string | null;
  updated_at: string;
}

const COLUMNS = 'game, day, level, solved, score, result, finished_at, updated_at';

const toDailyResult = (r: DailyResultRow): DailyResult => ({
  game: r.game,
  day: r.day,
  level: r.level,
  solved: r.solved === 1,
  score: r.score,
  result: r.result,
  finishedAt: r.finished_at,
  updatedAt: r.updated_at,
});

/** Results for local days `from` to `to` inclusive (YYYY-MM-DD); every day when both are left out. */
export async function getDailyResults(from = '0000-00-00', to = '9999-99-99'): Promise<DailyResult[]> {
  const rows = await getDatabase().getAllAsync<DailyResultRow>(
    `SELECT ${COLUMNS} FROM daily_results WHERE day >= ? AND day <= ? ORDER BY day, game, level`,
    from,
    to,
  );
  return rows.map(toDailyResult);
}

export type NewDailyResult = Pick<DailyResult, 'game' | 'day' | 'level' | 'solved' | 'score' | 'result'> & {
  /** The game is over (won or lost): `finishedAt` is set, and nothing replaces the result afterwards. */
  finished: boolean;
};

/**
 * Saves a game's state for a day and level. While it is unfinished each save replaces the last; once it is finished it
 * stays as it is (the first try counts, as the sync merge decides it too). Returns what is stored.
 */
export async function saveDailyResult(input: NewDailyResult, now: Date = new Date()): Promise<DailyResult> {
  const at = now.toISOString();
  const db = getDatabase();
  // Queued, so a sync's transaction can't take it down or write over it.
  await runInTransactionAsync(db, (txn) =>
    txn.runAsync(
      `INSERT INTO daily_results (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (game, day, level) DO UPDATE SET solved = excluded.solved, score = excluded.score,
         result = excluded.result, finished_at = excluded.finished_at, updated_at = excluded.updated_at
       WHERE daily_results.finished_at IS NULL`,
      input.game,
      input.day,
      input.level,
      input.solved ? 1 : 0,
      input.score === null ? null : Math.round(input.score),
      input.result,
      input.finished ? at : null,
      at,
    ),
  );
  const row = await db.getFirstAsync<DailyResultRow>(
    `SELECT ${COLUMNS} FROM daily_results WHERE game = ? AND day = ? AND level = ?`,
    input.game,
    input.day,
    input.level,
  );
  return toDailyResult(row!);
}
