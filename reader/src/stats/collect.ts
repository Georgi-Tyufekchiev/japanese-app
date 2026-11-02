import { getDatabase } from '@/services/db/connection';
import { countKnownWords } from '@/services/db/wordStates';
import { localDateString } from '@/services/srs/dates';

import type { DaySnapshot } from './statsFile';

/** Today's snapshot: words known, and the words met (as the Words table's "Met"): cards, My words, lists, known. */
export async function takeSnapshot(): Promise<DaySnapshot> {
  const known = await countKnownWords();
  const row = await getDatabase().getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM (
       SELECT ref_id AS id FROM srs_cards WHERE kind = 'word'
       UNION SELECT word_id FROM my_words
       UNION SELECT word_id FROM word_list_items
       UNION SELECT word_id FROM word_states WHERE state = 'known')`,
  );
  return { known, words: Math.max(known, row?.n ?? 0) };
}

/** Counts per local day since `from`: saved lines (their own date) and reviews (practice included, like the streak). */
export async function getDailyCounts(from: Date): Promise<{ lines: Map<string, number>; reviews: Map<string, number> }> {
  const db = getDatabase();
  const since = from.toISOString();
  const [lines, reviews] = await Promise.all([
    db.getAllAsync<{ day: string; n: number }>(
      `SELECT date(created_at, 'localtime') AS day, COUNT(*) AS n FROM mined_sentences
        WHERE created_at >= ? GROUP BY day`,
      [since],
    ),
    db.getAllAsync<{ day: string; n: number }>(
      `SELECT date(reviewed_at, 'localtime') AS day, COUNT(*) AS n FROM review_log WHERE reviewed_at >= ? GROUP BY day`,
      [since],
    ),
  ]);
  return {
    lines: new Map(lines.map((r) => [r.day, r.n])),
    reviews: new Map(reviews.map((r) => [r.day, r.n])),
  };
}

export const todayKey = (now: Date = new Date()): string => localDateString(now);
