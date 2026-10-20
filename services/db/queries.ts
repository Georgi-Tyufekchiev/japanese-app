import {
  isJlptLevel,
  isLeitnerBox,
  JLPT_LEVELS,
  LEITNER_BOXES,
  type DashboardStats,
  type ExampleSentence,
  type FuriganaSegment,
  type JlptLevel,
  type Kanji,
  type KanjiDetails,
  type KanjiRow,
  type KanjiSummary,
  type KanjiSummaryRow,
  type KanjiWord,
  type KanjiWordRow,
  type Sense,
  type SentenceRow,
  type Word,
  type WordDetails,
  type WordRow,
} from '@/types/kanji';

import { getDatabase } from './database';
import { escapeLike, ftsLiteralMatch, ftsPrefixMatch, parseSearchQuery } from './search';

// Dictionary tables (kanji, words, ...) live in the attached `dict` database, user tables
// (writing_progress, ...) in `main`; unqualified names resolve across both.
const KANJI_WITH_PROGRESS = 'kanji k LEFT JOIN writing_progress wp ON wp.kanji_id = k.id';
const PROGRESS_JOIN = 'LEFT JOIN writing_progress wp ON wp.kanji_id = k.id';

/** `JOIN kanji k ON <condition>` plus the learner's writing progress for it. */
function joinKanjiOn(condition: string): string {
  return `JOIN kanji k ON ${condition} ${PROGRESS_JOIN}`;
}
const SUMMARY_COLUMNS =
  'k.id, k.literal, k.stroke_count, k.jlpt, k.onyomi, k.kunyomi, k.meanings, COALESCE(wp.box, 1) AS leitner_box';
const BY_FREQUENCY = 'k.frequency IS NULL, k.frequency, k.id';
const DEFAULT_SEARCH_LIMIT = 50;
const DEFAULT_WORDS_PER_KANJI = 60;
const DEFAULT_SENTENCES_PER_WORD = 10;

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function asNumberArray(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : [];
}

function asPoints(value: unknown): ([number, number] | null)[] {
  if (!Array.isArray(value)) return [];
  return value.map((p: unknown) =>
    Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && typeof p[1] === 'number'
      ? [p[0], p[1]]
      : null,
  );
}

function asFurigana(value: unknown): FuriganaSegment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const { text, reading } = item as Record<string, unknown>;
    if (typeof text !== 'string') return [];
    return [typeof reading === 'string' ? { text, reading } : { text }];
  });
}

function asSenses(value: unknown): Sense[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const { pos, glosses, misc } = item as Record<string, unknown>;
    return [{ pos: asStringArray(pos), glosses: asStringArray(glosses), misc: asStringArray(misc) }];
  });
}

function toJlpt(value: number | null): JlptLevel | null {
  return isJlptLevel(value) ? value : null;
}

function toKanjiSummary(row: KanjiSummaryRow): KanjiSummary {
  return {
    id: row.id,
    literal: row.literal,
    strokeCount: row.stroke_count,
    jlpt: toJlpt(row.jlpt),
    onyomi: asStringArray(parseJson(row.onyomi)),
    kunyomi: asStringArray(parseJson(row.kunyomi)),
    meanings: asStringArray(parseJson(row.meanings)),
    leitnerBox: isLeitnerBox(row.leitner_box) ? row.leitner_box : 1,
  };
}

function toKanji(row: KanjiRow): Kanji {
  return {
    ...toKanjiSummary(row),
    grade: row.grade,
    strokePaths: asStringArray(parseJson(row.stroke_paths)),
    strokeTypes: asStringArray(parseJson(row.stroke_types)),
    strokeStarts: asPoints(parseJson(row.stroke_starts)),
    radical: row.radical,
    lookalikeIds: asNumberArray(parseJson(row.lookalike_ids)),
    frequency: row.frequency,
  };
}

function toWord(row: WordRow): Word {
  const senses = asSenses(parseJson(row.senses));
  return {
    id: row.id,
    word: row.word,
    reading: row.reading,
    furigana: asFurigana(parseJson(row.furigana)),
    senses,
    meaning: senses[0]?.glosses.join('; ') ?? '',
    jlpt: toJlpt(row.jlpt),
    rank: row.rank,
  };
}

function toKanjiWord(row: KanjiWordRow): KanjiWord {
  return { ...toWord(row), kanjiReading: row.kanji_reading, readingType: row.reading_type };
}

function toSentence(row: SentenceRow): ExampleSentence {
  return { id: row.id, japanese: row.japanese, english: row.english, surface: row.surface };
}

/** Concatenates result lists, dropping duplicates by id and stopping at `limit`. */
function mergeUnique<T extends { id: number }>(lists: T[][], limit: number): T[] {
  const seen = new Set<number>();
  const merged: T[] = [];
  for (const item of lists.flat()) {
    if (merged.length >= limit) break;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Kanji
// ---------------------------------------------------------------------------

async function kanjiFtsQuery(match: string | null, order: string, limit: number): Promise<KanjiSummary[]> {
  if (!match) return [];
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM kanji_fts
       ${joinKanjiOn('k.id = kanji_fts.rowid')}
      WHERE kanji_fts MATCH ?
      ORDER BY ${order}
      LIMIT ?`,
    match,
    limit,
  );
  return rows.map(toKanjiSummary);
}

/**
 * Searches kanji by character, English meaning, or reading (kana or romaji: "sei", "せい", "セイ").
 * Meaning hits come first, ranked by relevance; reading and character hits are ranked by frequency.
 */
export async function searchKanji(query: string, limit = DEFAULT_SEARCH_LIMIT): Promise<KanjiSummary[]> {
  const { kanji, meaningTokens, readingTokens } = parseSearchQuery(query);
  const results = await Promise.all([
    kanjiFtsQuery(ftsLiteralMatch(kanji), BY_FREQUENCY, limit),
    // bm25 column weights: literal, onyomi, kunyomi, meanings.
    kanjiFtsQuery(
      ftsPrefixMatch(['meanings'], meaningTokens),
      'bm25(kanji_fts, 10.0, 4.0, 4.0, 2.0), k.frequency IS NULL, k.frequency',
      limit,
    ),
    kanjiFtsQuery(ftsPrefixMatch(['onyomi', 'kunyomi'], readingTokens), BY_FREQUENCY, limit),
  ]);
  return mergeUnique(results, limit);
}

/** Kanji of one JLPT level (5 = N5), most frequent first. */
export async function getKanjiByJlpt(level: number, limit: number, offset: number): Promise<KanjiSummary[]> {
  if (!isJlptLevel(level)) throw new RangeError(`Invalid JLPT level: ${level}`);
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM ${KANJI_WITH_PROGRESS}
      WHERE k.jlpt = ?
      ORDER BY ${BY_FREQUENCY}
      LIMIT ? OFFSET ?`,
    level,
    limit,
    offset,
  );
  return rows.map(toKanjiSummary);
}

/** Words containing a kanji, each with the reading the kanji takes in it; most common first. */
export async function getWordsForKanji(kanjiId: number, limit = DEFAULT_WORDS_PER_KANJI): Promise<KanjiWord[]> {
  const rows = await getDatabase().getAllAsync<KanjiWordRow>(
    `SELECT w.*, wk.kanji_reading, wk.reading_type
       FROM word_kanji wk
       JOIN words w ON w.id = wk.word_id
      WHERE wk.kanji_id = ?
      ORDER BY w.rank, w.jlpt DESC, length(w.word), w.id
      LIMIT ?`,
    kanjiId,
    limit,
  );
  return rows.map(toKanjiWord);
}

/** Full record with example words (most common first) and lookalikes (most confusable first). */
export async function getKanjiDetails(literal: string): Promise<KanjiDetails | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<KanjiRow>(
    `SELECT k.*, COALESCE(wp.box, 1) AS leitner_box FROM ${KANJI_WITH_PROGRESS} WHERE k.literal = ?`,
    literal.normalize('NFC'),
  );
  if (!row) return null;

  const [words, lookalikeRows] = await Promise.all([
    getWordsForKanji(row.id),
    db.getAllAsync<KanjiSummaryRow>(
      `SELECT ${SUMMARY_COLUMNS}
         FROM json_each(?) AS j
         ${joinKanjiOn('k.id = j.value')}
        ORDER BY j.key`,
      row.lookalike_ids,
    ),
  ]);
  return { ...toKanji(row), words, lookalikes: lookalikeRows.map(toKanjiSummary) };
}

// ---------------------------------------------------------------------------
// Words & sentences
// ---------------------------------------------------------------------------

async function wordFtsQuery(match: string | null, order: string, limit: number): Promise<Word[]> {
  if (!match) return [];
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*
       FROM words_fts
       JOIN words w ON w.id = words_fts.rowid
      WHERE words_fts MATCH ?
      ORDER BY ${order}
      LIMIT ?`,
    match,
    limit,
  );
  return rows.map(toWord);
}

/**
 * Searches vocabulary. Input with kanji matches words containing that text (晴れ -> 晴れ, 晴れる, 秋晴れ);
 * otherwise English meanings (by relevance) and readings in kana or romaji (by frequency).
 */
export async function searchWords(query: string, limit = DEFAULT_SEARCH_LIMIT): Promise<Word[]> {
  const text = query.normalize('NFC').trim();
  const { kanji, meaningTokens, readingTokens } = parseSearchQuery(text);

  if (kanji.length > 0) {
    const rows = await getDatabase().getAllAsync<WordRow>(
      `SELECT * FROM words
        WHERE word LIKE ? ESCAPE '\\'
        ORDER BY word = ? DESC, word LIKE ? ESCAPE '\\' DESC, rank, length(word)
        LIMIT ?`,
      `%${escapeLike(text)}%`,
      text,
      `${escapeLike(text)}%`,
      limit,
    );
    return rows.map(toWord);
  }

  const results = await Promise.all([
    wordFtsQuery(ftsPrefixMatch(['meanings'], meaningTokens), 'bm25(words_fts, 1.0, 1.0, 2.0), w.rank', limit),
    wordFtsQuery(ftsPrefixMatch(['reading'], readingTokens), 'w.rank, length(w.reading), w.id', limit),
  ]);
  return mergeUnique(results, limit);
}

export async function getSentencesForWord(
  wordId: number,
  limit = DEFAULT_SENTENCES_PER_WORD,
): Promise<ExampleSentence[]> {
  const rows = await getDatabase().getAllAsync<SentenceRow>(
    `SELECT s.id, s.japanese, s.english, sw.surface
       FROM sentence_words sw
       JOIN sentences s ON s.id = sw.sentence_id
      WHERE sw.word_id = ?
      ORDER BY length(s.japanese), s.id
      LIMIT ?`,
    wordId,
    limit,
  );
  return rows.map(toSentence);
}

export async function getWordDetails(wordId: number): Promise<WordDetails | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<WordRow>('SELECT * FROM words WHERE id = ?', wordId);
  if (!row) return null;
  const [kanjiRows, sentences] = await Promise.all([
    db.getAllAsync<KanjiSummaryRow>(
      `SELECT ${SUMMARY_COLUMNS}
         FROM word_kanji wk
         ${joinKanjiOn('k.id = wk.kanji_id')}
        WHERE wk.word_id = ?
        ORDER BY wk.position`,
      wordId,
    ),
    getSentencesForWord(wordId),
  ]);
  return { ...toWord(row), kanji: kanjiRows.map(toKanjiSummary), sentences };
}

// ---------------------------------------------------------------------------
// Progress & stats
// ---------------------------------------------------------------------------

export async function updateLeitnerBox(kanjiId: number, box: number): Promise<void> {
  if (!isLeitnerBox(box)) throw new RangeError(`Invalid Leitner box: ${box}`);
  const db = getDatabase();
  const exists = await db.getFirstAsync<{ id: number }>('SELECT id FROM kanji WHERE id = ?', kanjiId);
  if (!exists) throw new Error(`No kanji with id ${kanjiId}`);
  await db.runAsync(
    `INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (kanji_id) DO UPDATE SET box = excluded.box, updated_at = excluded.updated_at`,
    kanjiId,
    box,
    new Date().toISOString(),
  );
}

/** Build metadata written by scripts/seed-kanji.js (schema version, build date, source versions). */
export async function getDatabaseInfo(): Promise<Record<string, string>> {
  const rows = await getDatabase().getAllAsync<{ key: string; value: string }>('SELECT key, value FROM dict.meta');
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const db = getDatabase();
  const [totals, jlptRows, boxRows, due] = await Promise.all([
    db.getFirstAsync<{ total: number; joyo: number }>(
      'SELECT COUNT(*) AS total, COALESCE(SUM(grade <> 9), 0) AS joyo FROM kanji',
    ),
    db.getAllAsync<{ jlpt: number | null; count: number }>('SELECT jlpt, COUNT(*) AS count FROM kanji GROUP BY jlpt'),
    db.getAllAsync<{ box: number; count: number }>(
      `SELECT COALESCE(wp.box, 1) AS box, COUNT(*) AS count FROM ${KANJI_WITH_PROGRESS} GROUP BY 1`,
    ),
    db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM srs_items WHERE due_date <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
    ),
  ]);

  const total = totals?.total ?? 0;
  const joyo = totals?.joyo ?? 0;
  const countForLevel = (level: JlptLevel | null) => jlptRows.find((r) => r.jlpt === level)?.count ?? 0;

  return {
    totalKanji: total,
    joyoCount: joyo,
    jinmeiyoCount: total - joyo,
    byJlpt: [
      ...JLPT_LEVELS.map((level) => ({ level, count: countForLevel(level) })),
      { level: null, count: countForLevel(null) },
    ],
    byLeitnerBox: LEITNER_BOXES.map((box) => ({ box, count: boxRows.find((r) => r.box === box)?.count ?? 0 })),
    srsDueCount: due?.count ?? 0,
  };
}
