import reviewedLinks from '../../scripts/auditN5/reviewed.json';
import {
  isJlptLevel,
  isLeitnerBox,
  literalFromKanjiId,
  JLPT_LEVELS,
  LEITNER_BOXES,
  NO_FILTERS,
  TROUBLE_MAX_BOX,
  TROUBLE_MIN_MISSES,
  type ComponentNode,
  type CustomList,
  type CustomSentence,
  type DashboardStats,
  type ExampleSentence,
  type FuriganaSegment,
  type JlptLevel,
  type Kanji,
  type KanjiDetails,
  type KanjiFilters,
  type KanjiRow,
  type KanjiSummary,
  type KanjiSummaryRow,
  type KanjiWord,
  type KanjiWordRow,
  type LeitnerStatus,
  type ReadingType,
  type RelatedWord,
  type Sense,
  type SentenceRow,
  type TroubleKanji,
  type Word,
  type WordDetails,
  type WordMeaning,
  type WordRelationSummary,
  type WordRow,
} from '@/types/kanji';

import { extractKanji } from '@/utils/drills';
import { everydayFirst } from '@/utils/everydaySense';
import { EXAMPLE_BAND, notAiSql } from '@/utils/exampleRanking';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { renameListInSettings } from './listSettings';
import { addMyWordsIn, timedWordsJson } from './myWords';
import { recordDeletion, tombstoneKey, writingResetAtSql } from './tombstones';
import { runInTransactionAsync } from './transaction';
import { countKnownWords, knowledgeSql } from './wordStates';
import { ftsLiteralMatch, ftsPrefixMatch, parseSearchQuery } from './search';

// Dictionary tables (kanji, words, ...) live in the attached `dict` database, user tables
// (writing_progress, ...) in `main`; unqualified names resolve across both.
export const KANJI_WITH_PROGRESS = 'kanji k LEFT JOIN writing_progress wp ON wp.kanji_id = k.id';
export const PROGRESS_JOIN = 'LEFT JOIN writing_progress wp ON wp.kanji_id = k.id';
export const SUMMARY_COLUMNS =
  'k.id, k.literal, k.stroke_count, k.jlpt, k.onyomi, k.kunyomi, k.meanings, wp.box AS leitner_box';
const BY_FREQUENCY = 'k.frequency IS NULL, k.frequency, k.id';
/** Default browse order: N5 -> N1, then kanji outside the JLPT lists; most frequent first within each. */
export const BROWSE_ORDER = `k.jlpt IS NULL, k.jlpt DESC, ${BY_FREQUENCY}`;
const DEFAULT_SEARCH_LIMIT = 50;
/** Example words kept per reading of a kanji (the pages show 3 or 4; the cue and card back read the top of the list). */
const DEFAULT_WORDS_PER_READING = 5;
/** The ETL keeps up to 12 sentences per N5-N4 word (docs/example-sentences.md 4.1): all of them are the candidates. */
const DEFAULT_SENTENCES_PER_WORD = 12;

type SqlParam = string | number | null;

/** `JOIN kanji k ON <condition>` plus the learner's writing progress for it. */
function joinKanjiOn(condition: string): string {
  return `JOIN kanji k ON ${condition} ${PROGRESS_JOIN}`;
}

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

function asComponents(value: unknown): ComponentNode[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const { element, position, radical, phonetic, children } = item as Record<string, unknown>;
    if (typeof element !== 'string') return [];
    const node: ComponentNode = { element, children: asComponents(children) };
    if (typeof position === 'string') node.position = position;
    if (radical === true) node.radical = true;
    if (phonetic === true) node.phonetic = true;
    return [node];
  });
}

function collectElements(nodes: ComponentNode[]): string[] {
  return nodes.flatMap((node) => [node.element, ...collectElements(node.children)]);
}

function toJlpt(value: number | null): JlptLevel | null {
  return isJlptLevel(value) ? value : null;
}

function toLeitnerStatus(value: number | null): LeitnerStatus {
  return isLeitnerBox(value) ? value : null;
}

export function toKanjiSummary(row: KanjiSummaryRow): KanjiSummary {
  return {
    id: row.id,
    literal: row.literal,
    strokeCount: row.stroke_count,
    jlpt: toJlpt(row.jlpt),
    onyomi: asStringArray(parseJson(row.onyomi)),
    kunyomi: asStringArray(parseJson(row.kunyomi)),
    meanings: asStringArray(parseJson(row.meanings)),
    leitnerBox: toLeitnerStatus(row.leitner_box),
  };
}

export function toKanji(row: KanjiRow): Kanji {
  return {
    ...toKanjiSummary(row),
    grade: row.grade,
    strokePaths: asStringArray(parseJson(row.stroke_paths)),
    strokeTypes: asStringArray(parseJson(row.stroke_types)),
    strokeStarts: asPoints(parseJson(row.stroke_starts)),
    radical: row.radical,
    radicalNumber: row.radical_number,
    radicalName: row.radical_name,
    components: asComponents(parseJson(row.components)),
    lookalikeIds: asNumberArray(parseJson(row.lookalike_ids)),
    frequency: row.frequency,
  };
}

export function toWord(row: WordRow): Word {
  const senses = everydayFirst(row, asSenses(parseJson(row.senses)));
  return {
    id: row.id,
    word: row.word,
    reading: row.reading,
    furigana: asFurigana(parseJson(row.furigana)),
    senses,
    meaning: senses[0]?.glosses.join('; ') ?? '',
    jlpt: toJlpt(row.jlpt),
    vocabJlpt: toJlpt(row.vocab_jlpt ?? null),
    ...(typeof row.core_rank === 'number' ? { coreRank: row.core_rank } : {}),
    rank: row.rank,
    conjugation: row.conjugation ?? null,
    usage: row.usage ?? 0,
    ...(row.kana_usage ? { kanaUsage: row.kana_usage } : {}),
    pitch: row.pitch ? asNumberArray(parseJson(row.pitch)) : [],
    common: row.common !== 0,
    ...(row.knowledge === 'new' || row.knowledge === 'learning' || row.knowledge === 'known'
      ? { knowledge: row.knowledge }
      : {}),
  };
}

function toKanjiWord(row: KanjiWordRow): KanjiWord {
  return {
    ...toWord(row),
    kanjiReading: row.kanji_reading,
    readingType: row.reading_type,
    hasRelations: row.has_relations === 1,
    inList: row.in_list === 1,
  };
}

function toSentence(row: SentenceRow): ExampleSentence {
  const sentence: ExampleSentence = { id: row.id, japanese: row.japanese, english: row.english, surface: row.surface };
  if (row.quality !== undefined) sentence.quality = row.quality;
  if (row.flags !== undefined) sentence.flags = row.flags;
  return sentence;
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

/** SQL conditions (ANDed) for the browser filters. Expects aliases k (kanji) and wp (writing_progress). */
function filterClause(filters: KanjiFilters): { sql: string; params: SqlParam[] } {
  const conditions: string[] = [];
  const params: SqlParam[] = [];
  if (filters.jlpt === 'none') conditions.push('k.jlpt IS NULL');
  else if (filters.jlpt !== 'all') {
    conditions.push('k.jlpt = ?');
    params.push(filters.jlpt);
  }
  if (filters.grade !== 'all') {
    conditions.push('k.grade = ?');
    params.push(filters.grade);
  }
  if (typeof filters.list === 'number') {
    conditions.push('k.id IN (SELECT kanji_id FROM kanji_list_items WHERE list_id = ?)');
    params.push(filters.list);
  }
  if (filters.box === 'new') conditions.push('wp.box IS NULL');
  else if (filters.box !== 'all') {
    conditions.push('wp.box = ?');
    params.push(filters.box);
  }
  return { sql: conditions.length > 0 ? conditions.join(' AND ') : '1', params };
}

// ---------------------------------------------------------------------------
// Kanji
// ---------------------------------------------------------------------------

async function kanjiFtsQuery(
  match: string | null,
  order: string,
  filters: KanjiFilters,
  limit: number,
): Promise<KanjiSummary[]> {
  if (!match) return [];
  const where = filterClause(filters);
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM kanji_fts
       ${joinKanjiOn('k.id = kanji_fts.rowid')}
      WHERE kanji_fts MATCH ? AND ${where.sql}
      ORDER BY ${order}
      LIMIT ?`,
    match,
    ...where.params,
    limit,
  );
  return rows.map(toKanjiSummary);
}

/**
 * Searches kanji by character, English meaning, or reading (kana or romaji: "sei", "せい", "セイ"),
 * restricted to the given filters. Meaning hits come first, ranked by relevance; reading and character
 * hits are ranked by frequency.
 */
export async function searchKanji(
  query: string,
  limit = DEFAULT_SEARCH_LIMIT,
  filters: KanjiFilters = NO_FILTERS,
): Promise<KanjiSummary[]> {
  const { kanji, meaningTokens, readingTokens } = parseSearchQuery(query);
  const results = await Promise.all([
    kanjiFtsQuery(ftsLiteralMatch(kanji), BY_FREQUENCY, filters, limit),
    // bm25 column weights: literal, onyomi, kunyomi, meanings.
    kanjiFtsQuery(
      ftsPrefixMatch(['meanings'], meaningTokens),
      `bm25(kanji_fts, 10.0, 4.0, 4.0, 2.0), ${BY_FREQUENCY}`,
      filters,
      limit,
    ),
    kanjiFtsQuery(ftsPrefixMatch(['onyomi', 'kunyomi'], readingTokens), BY_FREQUENCY, filters, limit),
  ]);
  return mergeUnique(results, limit);
}

/** Pages through kanji matching the filters, N5 -> N1 then non-JLPT, most frequent first. */
export async function browseKanji(filters: KanjiFilters, limit: number, offset: number): Promise<KanjiSummary[]> {
  const where = filterClause(filters);
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM ${KANJI_WITH_PROGRESS}
      WHERE ${where.sql}
      ORDER BY ${BROWSE_ORDER}
      LIMIT ? OFFSET ?`,
    ...where.params,
    limit,
    offset,
  );
  return rows.map(toKanjiSummary);
}

/** Kanji of one JLPT level (5 = N5), most frequent first. */
export async function getKanjiByJlpt(level: number, limit: number, offset: number): Promise<KanjiSummary[]> {
  if (!isJlptLevel(level)) throw new RangeError(`Invalid JLPT level: ${level}`);
  return browseKanji({ ...NO_FILTERS, jlpt: level }, limit, offset);
}

export async function getKanjiSummaries(literals: string[]): Promise<KanjiSummary[]> {
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM json_each(?) AS j
       ${joinKanjiOn('k.literal = j.value')}
      ORDER BY j.key`,
    JSON.stringify(literals.map((l) => l.normalize('NFC'))),
  );
  return rows.map(toKanjiSummary);
}

/**
 * Words containing a kanji, each with the reading the kanji takes in it, most useful first (`learn_rank`, the word
 * score of `scripts/etl/wordScore.js`, tiers applied). At most `perReading` for each reading (the window runs before
 * any cut, so a kanji's basic kun'yomi verbs are never crowded out by its many compounds), and one spelling per
 * JMdict entry (天の川 or 天の河, the better ranked). Knowledge of the word is computed only for the words kept. The
 * kanji page keeps this order; the writing cue and the card back lead with the learner's own words
 * (`utils/exampleWords.ts`).
 */
export async function getWordsForKanji(kanjiId: number, perReading = DEFAULT_WORDS_PER_READING): Promise<KanjiWord[]> {
  const rows = await getDatabase().getAllAsync<KanjiWordRow>(
    `WITH cand AS (
       SELECT w.id, w.id / 100 AS entry, w.learn_rank, wk.kanji_reading, wk.reading_type
         FROM word_kanji wk
         JOIN words w ON w.id = wk.word_id
        WHERE wk.kanji_id = ? AND w.common = 1
     ),
     best AS (
       SELECT *, ROW_NUMBER() OVER (PARTITION BY entry ORDER BY learn_rank) AS entry_pos FROM cand
     ),
     ranked AS (
       SELECT *, ROW_NUMBER() OVER (PARTITION BY reading_type, kanji_reading ORDER BY learn_rank) AS reading_pos
         FROM best WHERE entry_pos = 1
     )
     SELECT w.*, r.kanji_reading, r.reading_type, ${knowledgeSql('w.id')} AS knowledge,
            EXISTS (SELECT 1 FROM word_meanings m WHERE m.word_id = w.id) AS has_relations,
            (EXISTS (SELECT 1 FROM word_list_items i WHERE i.word_id = w.id)
              OR EXISTS (SELECT 1 FROM my_words y WHERE y.word_id = w.id)) AS in_list
       FROM ranked r
       JOIN words w ON w.id = r.id
      WHERE r.reading_pos <= ?
      ORDER BY r.learn_rank`,
    kanjiId,
    perReading,
  );
  return rows.map(toKanjiWord);
}

/** Full record with example words, lookalikes (most confusable first) and component kanji. */
export async function getKanjiDetails(literal: string): Promise<KanjiDetails | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<KanjiRow>(
    `SELECT k.*, wp.box AS leitner_box FROM ${KANJI_WITH_PROGRESS} WHERE k.literal = ?`,
    literal.normalize('NFC'),
  );
  if (!row) return null;
  const kanji = toKanji(row);

  const [words, lookalikeRows, componentKanji, note, misses, wordRelations] = await Promise.all([
    getWordsForKanji(row.id),
    db.getAllAsync<KanjiSummaryRow>(
      `SELECT ${SUMMARY_COLUMNS}
         FROM json_each(?) AS j
         ${joinKanjiOn('k.id = j.value')}
        ORDER BY j.key`,
      row.lookalike_ids,
    ),
    getKanjiSummaries([...new Set(collectElements(kanji.components))]),
    db.getFirstAsync<{ note: string }>('SELECT note FROM kanji_notes WHERE kanji_id = ?', row.id),
    db.getFirstAsync<{ misses: number }>(`SELECT COUNT(*) AS misses FROM review_log WHERE kanji_id = ? AND ${MISSED_REVIEW_SQL}`, row.id),
    getWordRelationsForKanji(row.id),
  ]);
  const missCount = misses?.misses ?? 0;
  return {
    ...kanji,
    words,
    lookalikes: lookalikeRows.map(toKanjiSummary),
    componentKanji,
    note: note?.note ?? null,
    misses: missCount,
    isTrouble: isTrouble(missCount, kanji.leitnerBox),
    wordRelations,
  };
}

/**
 * review_log condition for a missed review of a kanji: a failed writing review or a flashcard lapse ("Again"),
 * since the kanji was last sent back to New (it starts again then).
 */
export const MISSED_REVIEW_SQL = `((mode = 'writing' AND grade = 0) OR (mode = 'flashcard' AND grade < 3))
  AND reviewed_at > ${writingResetAtSql('kanji_id')}`;

function isTrouble(misses: number, box: LeitnerStatus): boolean {
  return misses >= TROUBLE_MIN_MISSES && box !== null && box <= TROUBLE_MAX_BOX;
}

/** Kanji missed often and still in box 1-2, most missed first. */
export async function getTroubleKanji(): Promise<TroubleKanji[]> {
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow & { misses: number }>(
    `SELECT ${SUMMARY_COLUMNS}, m.misses
       FROM (SELECT kanji_id, COUNT(*) AS misses FROM review_log
              WHERE kanji_id IS NOT NULL AND ${MISSED_REVIEW_SQL}
              GROUP BY kanji_id HAVING COUNT(*) >= ?) m
       ${joinKanjiOn('k.id = m.kanji_id')}
      WHERE wp.box <= ?
      ORDER BY m.misses DESC, k.id`,
    TROUBLE_MIN_MISSES,
    TROUBLE_MAX_BOX,
  );
  return rows.map((row) => ({ ...toKanjiSummary(row), misses: row.misses }));
}

/** How many kanji `getTroubleKanji` would return, without building them (Today's row, the Kanji tab's). */
export async function countTroubleKanji(): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count
       FROM (SELECT kanji_id FROM review_log
              WHERE kanji_id IS NOT NULL AND ${MISSED_REVIEW_SQL}
              GROUP BY kanji_id HAVING COUNT(*) >= ?) m
       JOIN kanji k ON k.id = m.kanji_id
       JOIN writing_progress wp ON wp.kanji_id = k.id
      WHERE wp.box <= ?`,
    TROUBLE_MIN_MISSES,
    TROUBLE_MAX_BOX,
  );
  return row?.count ?? 0;
}

/** Saves a kanji's note; an empty note deletes it. */
export async function saveKanjiNote(kanjiId: number, note: string): Promise<void> {
  await assertKanjiExists(kanjiId);
  const text = note.trim();
  const db = getDatabase();
  if (!text) {
    await runInTransactionAsync(db, async (txn) => {
      const { changes } = await txn.runAsync('DELETE FROM kanji_notes WHERE kanji_id = ?', kanjiId);
      if (changes > 0) await recordDeletion(txn, 'kanjiNote', literalFromKanjiId(kanjiId));
    });
    return;
  }
  await runInTransactionAsync(db, (txn) =>
    txn.runAsync(
      `INSERT INTO kanji_notes (kanji_id, note, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (kanji_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
      kanjiId,
      text,
      new Date().toISOString(),
    ),
  );
}

// ---------------------------------------------------------------------------
// Words & sentences
// ---------------------------------------------------------------------------

// A review can land before the next dictionary rebuild. Exclude the rejected
// (word, sentence) pair before LIMIT, leaving other words in the same line alone.
const rejectedExamples = new Map<number, number[]>();
for (const { verdict, wordId, sentenceId } of reviewedLinks) {
  if (verdict !== 'wrong') continue;
  const ids = rejectedExamples.get(wordId) ?? [];
  ids.push(sentenceId);
  rejectedExamples.set(wordId, ids);
}

/**
 * A word's stored sentences by `quality` (docs/example-sentences.md 5): the ones in the 8-30 character band first (a
 * line outside it only when the band has too few), then the higher quality, then closest to 16 characters, then id.
 * Learner-independent, so the order is the same everywhere; `getWordExamples` (examples.ts) ranks them for the learner.
 * `humanOnly` leaves out the AI-written lines (flag 256): they are only a word's example, marked ✦, never a drill's.
 */
export async function getSentencesForWord(
  wordId: number,
  limit = DEFAULT_SENTENCES_PER_WORD,
  { humanOnly = false }: { humanOnly?: boolean } = {},
): Promise<ExampleSentence[]> {
  const rejected = rejectedExamples.get(wordId) ?? [];
  const exclude = rejected.length ? ` AND sw.sentence_id NOT IN (${rejected.map(() => '?').join(',')})` : '';
  const rows = await getDatabase().getAllAsync<SentenceRow>(
    `SELECT s.id, s.japanese, s.english, s.quality, s.flags, sw.surface
       FROM sentence_words sw
       JOIN sentences s ON s.id = sw.sentence_id
      WHERE sw.word_id = ?${exclude}${humanOnly ? ` AND ${notAiSql('s')}` : ''}
      ORDER BY (length(s.japanese) BETWEEN ? AND ?) DESC, s.quality DESC, abs(length(s.japanese) - ?), s.id
      LIMIT ?`,
    wordId,
    ...rejected,
    EXAMPLE_BAND.min,
    EXAMPLE_BAND.max,
    EXAMPLE_BAND.target,
    limit,
  );
  return rows.map(toSentence);
}

export async function getWordDetails(wordId: number): Promise<WordDetails | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<WordRow>('SELECT * FROM words WHERE id = ?', wordId);
  if (!row) return null;
  const [kanjiRows, sentences, meanings, spellings, pairRows, note, lists] = await Promise.all([
    db.getAllAsync<KanjiSummaryRow & { kanji_reading: string | null; reading_type: ReadingType | null }>(
      `SELECT ${SUMMARY_COLUMNS}, wk.kanji_reading, wk.reading_type
         FROM word_kanji wk
         ${joinKanjiOn('k.id = wk.kanji_id')}
        WHERE wk.word_id = ?
        ORDER BY wk.position`,
      wordId,
    ),
    getSentencesForWord(wordId),
    getWordMeanings(wordId),
    // Spellings of one JMdict entry share its ent_seq (id / 100).
    db.getAllAsync<{ word: string }>(
      'SELECT word FROM words WHERE id / 100 = ? / 100 AND id <> ? AND word <> ? ORDER BY rank, id',
      wordId,
      wordId,
      row.word,
    ),
    db.getAllAsync<RelatedWordRow & { kind: 'transitive' | 'intransitive' }>(
      `SELECT 'transitive' AS kind, w.id, w.word, w.reading, w.senses, w.conjugation
         FROM verb_pairs p JOIN words w ON w.id = p.transitive_id
        WHERE p.intransitive_id = ?
       UNION ALL
       SELECT 'intransitive', w.id, w.word, w.reading, w.senses, w.conjugation
         FROM verb_pairs p JOIN words w ON w.id = p.intransitive_id
        WHERE p.transitive_id = ?`,
      wordId,
      wordId,
    ),
    db.getFirstAsync<{ note: string }>('SELECT note FROM word_notes WHERE word_id = ?', wordId),
    getListsForWord(wordId),
  ]);
  return {
    ...toWord(row),
    kanji: kanjiRows.map((row) => ({
      ...toKanjiSummary(row),
      kanjiReading: row.kanji_reading,
      readingType: row.reading_type,
    })),
    sentences,
    meanings,
    spellings: spellings.map((s) => s.word),
    transitive: pairRows.filter((p) => p.kind === 'transitive').map(toRelatedWord),
    intransitive: pairRows.filter((p) => p.kind === 'intransitive').map(toRelatedWord),
    note: note?.note ?? null,
    lists,
  };
}

/** Saves a word's note; an empty note deletes it. */
export async function saveWordNote(wordId: number, note: string): Promise<void> {
  const db = getDatabase();
  const exists = await db.getFirstAsync<{ id: number }>('SELECT id FROM words WHERE id = ?', wordId);
  if (!exists) throw new Error(`Unknown word ${wordId}`);
  const text = note.trim();
  if (!text) {
    await runInTransactionAsync(db, async (txn) => {
      const { changes } = await txn.runAsync('DELETE FROM word_notes WHERE word_id = ?', wordId);
      if (changes > 0) await recordDeletion(txn, 'wordNote', String(wordId));
    });
    return;
  }
  await runInTransactionAsync(db, (txn) =>
    txn.runAsync(
      `INSERT INTO word_notes (word_id, note, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (word_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
      wordId,
      text,
      new Date().toISOString(),
    ),
  );
}

/** Synonyms and antonyms of a word, grouped by meaning (Japanese WordNet). */
async function getWordMeanings(wordId: number): Promise<WordMeaning[]> {
  const db = getDatabase();
  const [meaningRows, relationRows] = await Promise.all([
    db.getAllAsync<{ meaning: number; gloss: string }>(
      'SELECT meaning, gloss FROM word_meanings WHERE word_id = ? ORDER BY meaning',
      wordId,
    ),
    db.getAllAsync<RelatedWordRow & { meaning: number; kind: 'synonym' | 'antonym' }>(
      `SELECT r.meaning, r.kind, w.id, w.word, w.reading, w.senses, w.conjugation
         FROM word_relations r JOIN words w ON w.id = r.related_id
        WHERE r.word_id = ?
        ORDER BY r.meaning, r.kind, r.position`,
      wordId,
    ),
  ]);
  return meaningRows.map(({ meaning, gloss }) => {
    const related = (kind: 'synonym' | 'antonym'): RelatedWord[] =>
      relationRows
        .filter((r) => r.meaning === meaning && r.kind === kind)
        .map(toRelatedWord);
    return { gloss, synonyms: related('synonym'), antonyms: related('antonym') };
  });
}

interface RelatedWordRow {
  id: number;
  word: string;
  reading: string;
  senses: string;
  conjugation: string | null;
}

function toRelatedWord(row: RelatedWordRow): RelatedWord {
  return {
    id: row.id,
    word: row.word,
    reading: row.reading,
    meaning: asSenses(parseJson(row.senses))[0]?.glosses[0] ?? '',
    conjugation: row.conjugation ?? null,
  };
}

const RELATION_WORDS_PER_KANJI = 8;
const SYNONYMS_PER_WORD = 4;
const ANTONYMS_PER_WORD = 3;

/** The kanji's words that have synonyms or antonyms (all meanings merged), most common first. */
async function getWordRelationsForKanji(kanjiId: number): Promise<WordRelationSummary[]> {
  const db = getDatabase();
  const words = await db.getAllAsync<RelatedWordRow>(
    `SELECT w.id, w.word, w.reading, w.senses, w.conjugation
       FROM word_kanji wk
       JOIN words w ON w.id = wk.word_id
      WHERE wk.kanji_id = ? AND EXISTS (SELECT 1 FROM word_meanings m WHERE m.word_id = w.id)
      ORDER BY w.rank, w.jlpt DESC, length(w.word), w.id
      LIMIT ?`,
    kanjiId,
    RELATION_WORDS_PER_KANJI,
  );
  if (words.length === 0) return [];
  const relations = await db.getAllAsync<RelatedWordRow & { word_id: number; kind: 'synonym' | 'antonym' }>(
    `SELECT r.word_id, r.kind, w.id, w.word, w.reading, w.senses, w.conjugation
       FROM word_relations r JOIN words w ON w.id = r.related_id
      WHERE r.word_id IN (SELECT value FROM json_each(?))
      ORDER BY r.meaning, r.position`,
    JSON.stringify(words.map((w) => w.id)),
  );
  return words.map((word) => {
    // The same word can be related through several meanings; list it once.
    const related = (kind: 'synonym' | 'antonym', limit: number) => {
      const unique = new Map<number, RelatedWordRow>();
      for (const r of relations) if (r.word_id === word.id && r.kind === kind && !unique.has(r.id)) unique.set(r.id, r);
      return [...unique.values()].slice(0, limit).map(toRelatedWord);
    };
    return {
      word: toRelatedWord(word),
      synonyms: related('synonym', SYNONYMS_PER_WORD),
      antonyms: related('antonym', ANTONYMS_PER_WORD),
    };
  });
}

// ---------------------------------------------------------------------------
// Writing progress
// ---------------------------------------------------------------------------

async function assertKanjiExists(kanjiId: number): Promise<void> {
  const exists = await getDatabase().getFirstAsync<{ id: number }>('SELECT id FROM kanji WHERE id = ?', kanjiId);
  if (!exists) throw new Error(`No kanji with id ${kanjiId}`);
}

// ---------------------------------------------------------------------------
// Custom lists (shown as tags on the detail screen)
// ---------------------------------------------------------------------------

interface CustomListRow {
  id: number;
  name: string;
  created_at: string;
  kanji_count: number;
  word_count: number;
}

function toCustomList(row: CustomListRow): CustomList {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    kanjiCount: row.kanji_count,
    wordCount: row.word_count,
  };
}

const LIST_COLUMNS = `l.id, l.name, l.created_at,
  (SELECT COUNT(*) FROM kanji_list_items i WHERE i.list_id = l.id) AS kanji_count,
  (SELECT COUNT(*) FROM word_list_items w WHERE w.list_id = l.id) AS word_count`;

export async function getCustomLists(): Promise<CustomList[]> {
  const rows = await getDatabase().getAllAsync<CustomListRow>(
    `SELECT ${LIST_COLUMNS} FROM custom_lists l ORDER BY l.name COLLATE NOCASE, l.id`,
  );
  return rows.map(toCustomList);
}

/** The lists each listed word is in (list ids, oldest first), for a table of words with a lists column. */
export async function getWordListIds(): Promise<Map<number, number[]>> {
  const rows = await getDatabase().getAllAsync<{ word_id: number; list_id: number }>(
    'SELECT word_id, list_id FROM word_list_items ORDER BY added_at, rowid',
  );
  const lists = new Map<number, number[]>();
  for (const row of rows) lists.set(row.word_id, [...(lists.get(row.word_id) ?? []), row.list_id]);
  return lists;
}

export async function getListsForKanji(kanjiId: number): Promise<CustomList[]> {
  const rows = await getDatabase().getAllAsync<CustomListRow>(
    `SELECT ${LIST_COLUMNS}
       FROM custom_lists l
       JOIN kanji_list_items m ON m.list_id = l.id
      WHERE m.kanji_id = ?
      ORDER BY l.name COLLATE NOCASE, l.id`,
    kanjiId,
  );
  return rows.map(toCustomList);
}

/** Creates a list, or returns the existing one with the same name (case-insensitive). */
export async function createCustomList(name: string): Promise<number> {
  return runInTransactionAsync(getDatabase(), (txn) => createCustomListIn(txn, name));
}

/** `createCustomList` inside a transaction the caller runs. */
export async function createCustomListIn(db: Database, name: string): Promise<number> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('List name cannot be empty.');
  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM custom_lists WHERE name = ? COLLATE NOCASE',
    trimmed,
  );
  if (existing) return existing.id;
  const result = await db.runAsync(
    'INSERT INTO custom_lists (name, created_at) VALUES (?, ?)',
    trimmed,
    new Date().toISOString(),
  );
  return result.lastInsertRowId;
}

export async function getCustomList(listId: number): Promise<CustomList | null> {
  const row = await getDatabase().getFirstAsync<CustomListRow>(
    `SELECT ${LIST_COLUMNS} FROM custom_lists l WHERE l.id = ?`,
    listId,
  );
  return row ? toCustomList(row) : null;
}

/** Renames a list; names stay unique (case-insensitive), as createCustomList relies on. */
export async function renameCustomList(listId: number, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('List name cannot be empty.');
  // One transaction: the new name, what a sync needs to follow it and the settings that name it land together or not at all.
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const clash = await txn.getFirstAsync<{ id: number }>(
      'SELECT id FROM custom_lists WHERE name = ? COLLATE NOCASE AND id <> ?',
      trimmed,
      listId,
    );
    if (clash) throw new Error(`A list named "${trimmed}" already exists.`);
    const old = await txn.getFirstAsync<{ name: string; created_at: string }>(
      'SELECT name, created_at FROM custom_lists WHERE id = ?',
      listId,
    );
    // When it got the name: a sync keeps it over a tombstone of that name from before (deleted, or renamed away).
    const now = new Date().toISOString();
    await txn.runAsync('UPDATE custom_lists SET name = ?, named_at = ? WHERE id = ?', trimmed, now, listId);
    // The other device knows it by its old name: that one is gone, and is this list (lists match in any case, so not
    // after a change of case).
    if (old && old.name.toLowerCase() !== trimmed.toLowerCase()) {
      await recordDeletion(txn, 'list', old.name, now);
      await recordDeletion(txn, 'listRename', tombstoneKey(old.name, trimmed, old.created_at, now), now);
    }
    // Settings point at lists by name: they follow it (renameListInSettings writes inside this transaction).
    if (old) await renameListInSettings(txn, old.name, trimmed);
  });
}

/** Deletes a list and its memberships; the kanji and words themselves and their progress are untouched. */
export async function deleteCustomList(listId: number): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (tx) => {
    const list = await tx.getFirstAsync<{ name: string; created_at: string }>('SELECT name, created_at FROM custom_lists WHERE id = ?', listId);
    await tx.runAsync('DELETE FROM kanji_list_items WHERE list_id = ?', listId);
    await tx.runAsync('DELETE FROM word_list_items WHERE list_id = ?', listId);
    await tx.runAsync('DELETE FROM custom_lists WHERE id = ?', listId);
    if (list) {
      const at = new Date().toISOString();
      await recordDeletion(tx, 'list', list.name, at);
      await recordDeletion(tx, 'listGone', tombstoneKey(list.name, at, list.created_at), at);
    }
  });
}

/** Kanji in a list with their writing progress, in the order they were added. */
export async function getKanjiInList(listId: number): Promise<KanjiSummary[]> {
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM kanji_list_items i
       ${joinKanjiOn('k.id = i.kanji_id')}
      WHERE i.list_id = ?
      ORDER BY i.added_at, i.rowid`,
    listId,
  );
  return rows.map(toKanjiSummary);
}

/** Adds kanji to a list (ignoring ones already in it). Returns how many were newly added. */
export async function addKanjiToList(listId: number, kanjiIds: number[]): Promise<number> {
  let added = 0;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const list = await txn.getFirstAsync<{ id: number }>('SELECT id FROM custom_lists WHERE id = ?', listId);
    if (!list) throw new Error('This list no longer exists.');
    const now = new Date().toISOString();
    for (const kanjiId of kanjiIds) {
      const result = await txn.runAsync(
        `INSERT OR IGNORE INTO kanji_list_items (list_id, kanji_id, added_at)
         SELECT ?, id, ? FROM kanji WHERE id = ?`,
        listId,
        now,
        kanjiId,
      );
      added += result.changes;
    }
  });
  return added;
}

export interface TextImportResult {
  /** Kanji newly added to the list. */
  added: number;
  /** Kanji in the text that were already in the list. */
  alreadyInList: number;
  /** Kanji in the text that are not in the dictionary. */
  unknown: string[];
}

/** Adds every dictionary kanji found in `text` (e.g. a pasted textbook chapter) to a list, in text order. */
export async function addKanjiFromText(listId: number, text: string): Promise<TextImportResult> {
  const literals = extractKanji(text);
  const rows = await getDatabase().getAllAsync<{ id: number; literal: string }>(
    `SELECT k.id, k.literal FROM json_each(?) AS j JOIN kanji k ON k.literal = j.value ORDER BY j.key`,
    JSON.stringify(literals),
  );
  const found = new Set(rows.map((r) => r.literal));
  const added = await addKanjiToList(listId, rows.map((r) => r.id));
  return { added, alreadyInList: rows.length - added, unknown: literals.filter((l) => !found.has(l)) };
}

export async function setKanjiInList(listId: number, kanjiId: number, member: boolean): Promise<void> {
  const db = getDatabase();
  if (member) {
    await assertKanjiExists(kanjiId);
    await runInTransactionAsync(db, (txn) =>
      txn.runAsync(
        'INSERT OR IGNORE INTO kanji_list_items (list_id, kanji_id, added_at) VALUES (?, ?, ?)',
        listId,
        kanjiId,
        new Date().toISOString(),
      ),
    );
  } else {
    await runInTransactionAsync(db, async (txn) => {
      const { changes } = await txn.runAsync(
        'DELETE FROM kanji_list_items WHERE list_id = ? AND kanji_id = ?',
        listId,
        kanjiId,
      );
      const list = await txn.getFirstAsync<{ name: string }>('SELECT name FROM custom_lists WHERE id = ?', listId);
      if (changes > 0 && list) await recordDeletion(txn, 'listKanji', tombstoneKey(list.name, literalFromKanjiId(kanjiId)));
    });
  }
}

export async function getListsForWord(wordId: number): Promise<CustomList[]> {
  const rows = await getDatabase().getAllAsync<CustomListRow>(
    `SELECT ${LIST_COLUMNS}
       FROM custom_lists l
       JOIN word_list_items m ON m.list_id = l.id
      WHERE m.word_id = ?
      ORDER BY l.name COLLATE NOCASE, l.id`,
    wordId,
  );
  return rows.map(toCustomList);
}

/**
 * Adds or removes a word; returns whether the list changed. A word new to the list also joins My words (removing it
 * from the list leaves My words alone).
 */
export async function setWordInList(listId: number, wordId: number, member: boolean): Promise<boolean> {
  const db = getDatabase();
  if (member) {
    const exists = await db.getFirstAsync<{ id: number }>('SELECT id FROM words WHERE id = ?', wordId);
    if (!exists) throw new Error(`Unknown word ${wordId}`);
    return runInTransactionAsync(db, async (txn) => {
      const now = new Date();
      const { changes } = await txn.runAsync(
        'INSERT OR IGNORE INTO word_list_items (list_id, word_id, added_at) VALUES (?, ?, ?)',
        listId,
        wordId,
        now.toISOString(),
      );
      if (changes > 0) await addMyWordsIn(txn, [wordId], now);
      return changes > 0;
    });
  }
  return runInTransactionAsync(db, async (txn) => {
    const { changes } = await txn.runAsync('DELETE FROM word_list_items WHERE list_id = ? AND word_id = ?', listId, wordId);
    const list = await txn.getFirstAsync<{ name: string }>('SELECT name FROM custom_lists WHERE id = ?', listId);
    if (changes > 0 && list) await recordDeletion(txn, 'listWord', tombstoneKey(list.name, wordId));
    return changes > 0;
  });
}

/** Adds words to a list (ignoring ones already in it), in the given order. Returns how many were added. */
export async function addWordsToList(listId: number, wordIds: readonly number[], now: Date = new Date()): Promise<number> {
  return runInTransactionAsync(getDatabase(), (txn) => addWordsToListIn(txn, listId, wordIds, now));
}

/**
 * `addWordsToList` inside a transaction the caller runs (Onigi Reader's Save does several things at once). The words
 * new to the list also join My words, in the same order. Two statements whatever the number of words (in Onigi Reader
 * each is a message to the database worker); a list that doesn't exist fails on its foreign key.
 */
export async function addWordsToListIn(
  txn: Database,
  listId: number,
  wordIds: readonly number[],
  now: Date = new Date(),
): Promise<number> {
  if (wordIds.length === 0) return 0;
  const timed = timedWordsJson(wordIds, now);
  // My words first, while the list still says which words are new to it.
  await txn.runAsync(
    `INSERT OR IGNORE INTO my_words (word_id, added_at)
     SELECT w.id, json_extract(j.value, '$[1]')
       FROM json_each(?) j
       JOIN words w ON w.id = json_extract(j.value, '$[0]')
      WHERE NOT EXISTS (SELECT 1 FROM word_list_items i WHERE i.list_id = ? AND i.word_id = w.id)
      ORDER BY j.key`,
    timed,
    listId,
  );
  const { changes } = await txn.runAsync(
    `INSERT OR IGNORE INTO word_list_items (list_id, word_id, added_at)
     SELECT ?, w.id, json_extract(j.value, '$[1]')
       FROM json_each(?) j
       JOIN words w ON w.id = json_extract(j.value, '$[0]')
      ORDER BY j.key`,
    listId,
    timed,
  );
  return changes;
}

/**
 * Where the words all are, in one statement: whether every one is in My words, and the lists that hold every one
 * (by id), for Onigi Reader's "Save to…".
 */
export async function getWordsPlaces(wordIds: readonly number[]): Promise<{ myWords: boolean; inLists: number[] }> {
  const ids = [...new Set(wordIds)];
  if (ids.length === 0) return { myWords: false, inLists: [] };
  const row = await getDatabase().getFirstAsync<{ mine: number; lists: string | null }>(
    `WITH ids AS (SELECT DISTINCT value AS id FROM json_each(?))
     SELECT (SELECT COUNT(*) FROM my_words m JOIN ids ON ids.id = m.word_id) AS mine,
            (SELECT json_group_array(list_id) FROM (
               SELECT i.list_id FROM word_list_items i JOIN ids ON ids.id = i.word_id
                GROUP BY i.list_id HAVING COUNT(*) = ? ORDER BY i.list_id)) AS lists`,
    JSON.stringify(ids),
    ids.length,
  );
  return { myWords: (row?.mine ?? 0) === ids.length, inLists: row?.lists ? (JSON.parse(row.lists) as number[]) : [] };
}

/** Words in a list, in the order they were added, with how well each is known. */
export async function getWordsInList(listId: number): Promise<Word[]> {
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge
       FROM word_list_items i
       JOIN words w ON w.id = i.word_id
      WHERE i.list_id = ?
      ORDER BY i.added_at, i.rowid`,
    listId,
  );
  return rows.map(toWord);
}

// ---------------------------------------------------------------------------
// Custom sentences
// ---------------------------------------------------------------------------

interface CustomSentenceRow {
  id: number;
  kanji_id: number;
  sentence_ja: string;
  sentence_en: string;
  created_at: string;
  updated_at: string;
}

function toCustomSentence(row: CustomSentenceRow): CustomSentence {
  return {
    id: row.id,
    kanjiId: row.kanji_id,
    text: row.sentence_ja,
    translation: row.sentence_en,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getCustomSentences(kanjiId: number): Promise<CustomSentence[]> {
  const rows = await getDatabase().getAllAsync<CustomSentenceRow>(
    'SELECT * FROM custom_sentences WHERE kanji_id = ? ORDER BY created_at, id',
    kanjiId,
  );
  return rows.map(toCustomSentence);
}

export async function getCustomSentence(id: number): Promise<CustomSentence | null> {
  const row = await getDatabase().getFirstAsync<CustomSentenceRow>('SELECT * FROM custom_sentences WHERE id = ?', id);
  return row ? toCustomSentence(row) : null;
}

/** Creates (no `id`) or updates a sentence. `text` is stored in ruby bracket syntax. Returns the id. */
export async function saveCustomSentence(input: {
  id?: number;
  kanjiId: number;
  text: string;
  translation: string;
}): Promise<number> {
  const text = input.text.trim();
  if (!text) throw new Error('The sentence cannot be empty.');
  const db = getDatabase();
  const now = new Date().toISOString();
  if (input.id === undefined) {
    await assertKanjiExists(input.kanjiId);
    const result = await runInTransactionAsync(db, (txn) =>
      txn.runAsync(
        'INSERT INTO custom_sentences (kanji_id, sentence_ja, sentence_en, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        input.kanjiId,
        text,
        input.translation.trim(),
        now,
        now,
      ),
    );
    return result.lastInsertRowId;
  }
  const result = await runInTransactionAsync(db, (txn) =>
    txn.runAsync(
      'UPDATE custom_sentences SET sentence_ja = ?, sentence_en = ?, updated_at = ? WHERE id = ?',
      text,
      input.translation.trim(),
      now,
      input.id!,
    ),
  );
  if (result.changes !== 1) throw new Error(`No sentence with id ${input.id}`);
  return input.id;
}

export async function deleteCustomSentence(id: number): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const row = await txn.getFirstAsync<{ kanji_id: number; created_at: string }>(
      'SELECT kanji_id, created_at FROM custom_sentences WHERE id = ?',
      id,
    );
    await txn.runAsync('DELETE FROM custom_sentences WHERE id = ?', id);
    if (row) await recordDeletion(txn, 'sentence', tombstoneKey(literalFromKanjiId(row.kanji_id), row.created_at));
  });
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/** Build metadata written by scripts/seed-kanji.js (schema version, build date, source versions). */
export async function getDatabaseInfo(): Promise<Record<string, string>> {
  const rows = await getDatabase().getAllAsync<{ key: string; value: string }>('SELECT key, value FROM dict.meta');
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export interface DataCounts {
  kanji: number;
  words: number;
  sentences: number;
  customSentences: number;
  customLists: number;
  flashcards: number;
  reviews: number;
  myWords: number;
  /** Known-word tracking (services/db/wordStates.ts). */
  knownWords: number;
}

/** Sizes of the dictionary and of the learner's data, for the Settings screen. */
export async function getDataCounts(): Promise<DataCounts> {
  const row = await getDatabase().getFirstAsync<Omit<DataCounts, 'knownWords'>>(
    `SELECT (SELECT COUNT(*) FROM kanji) AS kanji,
            (SELECT COUNT(*) FROM words) AS words,
            (SELECT COUNT(*) FROM sentences) AS sentences,
            (SELECT COUNT(*) FROM custom_sentences) AS customSentences,
            (SELECT COUNT(*) FROM custom_lists) AS customLists,
            (SELECT COUNT(*) FROM srs_cards WHERE kind != 'wordprod') AS flashcards,
            (SELECT COUNT(*) FROM review_log) AS reviews,
            (SELECT COUNT(*) FROM my_words) AS myWords`,
  );
  if (!row) throw new Error('Could not count database rows.');
  return { ...row, knownWords: await countKnownWords() };
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const db = getDatabase();
  const [totals, jlptRows, startedRows, boxRows] = await Promise.all([
    db.getFirstAsync<{ total: number; joyo: number }>(
      'SELECT COUNT(*) AS total, COALESCE(SUM(grade <> 9), 0) AS joyo FROM kanji',
    ),
    db.getAllAsync<{ jlpt: number | null; count: number }>('SELECT jlpt, COUNT(*) AS count FROM kanji GROUP BY jlpt'),
    db.getAllAsync<{ jlpt: number | null; count: number }>(
      'SELECT k.jlpt, COUNT(*) AS count FROM writing_progress wp JOIN kanji k ON k.id = wp.kanji_id GROUP BY k.jlpt',
    ),
    db.getAllAsync<{ box: number; count: number }>(
      // Only progress rows for kanji still in the dictionary.
      'SELECT wp.box, COUNT(*) AS count FROM writing_progress wp JOIN kanji k ON k.id = wp.kanji_id GROUP BY wp.box',
    ),
  ]);

  const total = totals?.total ?? 0;
  const joyo = totals?.joyo ?? 0;
  const countForLevel = (level: JlptLevel | null) => jlptRows.find((r) => r.jlpt === level)?.count ?? 0;
  const startedForLevel = (level: JlptLevel | null) => startedRows.find((r) => r.jlpt === level)?.count ?? 0;
  const byLeitnerBox = LEITNER_BOXES.map((box) => ({ box, count: boxRows.find((r) => r.box === box)?.count ?? 0 }));

  return {
    totalKanji: total,
    joyoCount: joyo,
    jinmeiyoCount: total - joyo,
    byJlpt: [
      ...JLPT_LEVELS.map((level) => ({ level, count: countForLevel(level), started: startedForLevel(level) })),
      { level: null, count: countForLevel(null), started: startedForLevel(null) },
    ],
    newCount: total - byLeitnerBox.reduce((sum, b) => sum + b.count, 0),
    byLeitnerBox,
  };
}
