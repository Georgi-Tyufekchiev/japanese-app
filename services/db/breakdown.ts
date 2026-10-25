import type { LeitnerStatus, Word, WordRow } from '@/types/kanji';
import { isLeitnerBox } from '@/types/kanji';
import { katakanaToHiragana } from '@/utils/kana';
import { breakDownSentence, breakdownTerms, type Piece } from '@/utils/sentence';

import { getDatabase } from './database';
import { recordDeletion } from './tombstones';
import { toWord } from './queries';

export interface BreakdownKanji {
  literal: string;
  meaning: string;
  /** The learner's writing progress (null = New). */
  box: LeitnerStatus;
}

export interface SentenceBreakdown {
  text: string;
  pieces: Piece[];
  /** Every dictionary kanji in the sentence, for progress dots and links. */
  kanji: Record<string, BreakdownKanji>;
}

export interface HistoryEntry {
  id: number;
  text: string;
  viewedAt: string;
}

const HISTORY_LIMIT = 100;

function firstString(json: string): string | null {
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) && typeof value[0] === 'string' ? value[0] : null;
  } catch {
    return null;
  }
}

/** A likely reading for a kanji outside any known word: its first kun'yomi stem, else its first on'yomi. */
function guessFrom(kunyomi: string, onyomi: string): string | null {
  const kun = firstString(kunyomi);
  if (kun) return kun.replace(/-/g, '').split('.')[0] || null;
  const on = firstString(onyomi);
  return on ? katakanaToHiragana(on.replace(/-/g, '')) : null;
}

/** Breaks a sentence into words (with furigana and undone conjugations), grammar pieces and unknown parts. */
export async function breakDownText(text: string): Promise<SentenceBreakdown> {
  const [breakdown] = await breakDownTexts([text]);
  return breakdown;
}

/** Several sentences at once, with one dictionary query for all of them. */
export async function breakDownTexts(texts: readonly string[]): Promise<SentenceBreakdown[]> {
  const db = getDatabase();
  const cleaned = texts.map((t) => t.normalize('NFC').trim());
  const terms = JSON.stringify([...new Set(cleaned.flatMap(breakdownTerms))]);
  const literals = JSON.stringify([...new Set(cleaned.flatMap((t) => Array.from(t)))]);
  const [rows, kanjiRows] = await Promise.all([
    db.getAllAsync<WordRow>(
      `SELECT * FROM words
        WHERE (word IN (SELECT value FROM json_each(?)) OR reading IN (SELECT value FROM json_each(?)))
          -- Less common words include compounds and set phrases (読み終わる, お腹が空く) that would swallow
          -- the split into words a learner knows.
          AND common = 1`,
      terms,
      terms,
    ),
    db.getAllAsync<{ literal: string; meanings: string; onyomi: string; kunyomi: string; box: number | null }>(
      `SELECT k.literal, k.meanings, k.onyomi, k.kunyomi, wp.box
         FROM kanji k LEFT JOIN writing_progress wp ON wp.kanji_id = k.id
        WHERE k.literal IN (SELECT value FROM json_each(?))`,
      literals,
    ),
  ]);

  const byTerm = new Map<string, Word[]>();
  for (const word of rows.map(toWord)) {
    for (const key of new Set([word.word, word.reading])) byTerm.set(key, [...(byTerm.get(key) ?? []), word]);
  }
  const guesses = new Map(kanjiRows.map((k) => [k.literal, guessFrom(k.kunyomi, k.onyomi)]));
  const allKanji = new Map(
    kanjiRows.map((k) => [
      k.literal,
      { literal: k.literal, meaning: firstString(k.meanings) ?? '', box: isLeitnerBox(k.box) ? k.box : null },
    ]),
  );
  return cleaned.map((text) => {
    const pieces = breakDownSentence(text, (term) => byTerm.get(term) ?? [], (kanji) => guesses.get(kanji) ?? null);
    const kanji: Record<string, BreakdownKanji> = {};
    for (const ch of Array.from(text)) {
      const found = allKanji.get(ch);
      if (found) kanji[ch] = found;
    }
    return { text, pieces, kanji };
  });
}

/** Remembers a broken-down sentence (moving it to the top if it is already there). */
export async function addToBreakdownHistory(text: string, at = new Date()): Promise<void> {
  const clean = text.normalize('NFC').trim();
  if (!clean) return;
  const db = getDatabase();
  const now = at.toISOString();
  await db.runAsync(
    `INSERT INTO breakdown_history (text, created_at, viewed_at) VALUES (?, ?, ?)
     ON CONFLICT (text) DO UPDATE SET viewed_at = excluded.viewed_at`,
    clean,
    now,
    now,
  );
  // Keep the history short; the oldest entries go first.
  await db.runAsync(
    `DELETE FROM breakdown_history
      WHERE id NOT IN (SELECT id FROM breakdown_history ORDER BY viewed_at DESC, id DESC LIMIT ?)`,
    HISTORY_LIMIT,
  );
}

export async function getBreakdownHistory(): Promise<HistoryEntry[]> {
  const rows = await getDatabase().getAllAsync<{ id: number; text: string; viewed_at: string }>(
    'SELECT id, text, viewed_at FROM breakdown_history ORDER BY viewed_at DESC, id DESC',
  );
  return rows.map((r) => ({ id: r.id, text: r.text, viewedAt: r.viewed_at }));
}

export async function deleteFromBreakdownHistory(id: number): Promise<void> {
  const db = getDatabase();
  const row = await db.getFirstAsync<{ text: string }>('SELECT text FROM breakdown_history WHERE id = ?', id);
  await db.runAsync('DELETE FROM breakdown_history WHERE id = ?', id);
  if (row) await recordDeletion(db, 'history', row.text);
}
