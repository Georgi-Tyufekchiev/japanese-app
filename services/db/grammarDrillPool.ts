import { COURSE_PRESETS } from '@/utils/coursePresets';
import { drillPoints, particleBlanks, particleDistractorCandidates, particleSlot, UNFIT_SENTENCES } from '@/utils/grammarDrill';
import { usuallyKana } from '@/utils/grammarNotes';
import { patternsInLine } from '@/utils/grammarPatterns';
import { pieceKey, type Piece } from '@/utils/sentence';

import { breakDownTexts } from './breakdown';
import { getDatabase } from './connection';
import { getLessonWordsForList } from './lesson';

/**
 * The grammar drill's sentence pool, made offline (docs/grammar-drill.md, Sentence pool): `npm run grammar:drill-pool`
 * writes `assets/grammar-drill-pool.json` from here. Not in the barrel and never imported by the app: the drill reads
 * the JSON. The vocabulary can't be filtered in SQL and breaking every sentence down on the phone is too slow, so this
 * keeps the sentences that could ever be drilled, with what the session needs to pick them without the corpus.
 */

export const GRAMMAR_DRILL_POOL_FORMAT = 1;
/** Sentence length in characters. */
export const GRAMMAR_DRILL_POOL_LENGTH: readonly [number, number] = [8, 30];
/** Proverb, insult, plain command, fragment, two sentences or dialogue, doubtful English, Latin letters, AI-written. */
export const GRAMMAR_DRILL_POOL_UNFIT = 1 | 2 | 4 | 8 | 16 | 32 | 128 | 256;
/** Past every lesson: every pattern and form counts when the pool is made; the session narrows it by lesson. */
const ALL_LESSONS = 50;

/**
 * One sentence (short keys: the file holds thousands).
 * - `id`: the `sentences` row;
 * - `m`: the latest lesson among its patterns (maxMnn): the session takes it from lesson `m` on;
 * - `w`: its words' ids (every word piece), each a JLPT 4–5, core or course-preset word: the session keeps it when
 *   they are all in the learner's vocabulary;
 * - `p`: its pattern ids, all taught in a lesson (mnn set), in course order;
 * - `e`: the evidence, one `[index, answer, ...attested]` per particle blank (in sentence order): the particles the
 *   corpus attests in that slot instead of the answer (they could be right too, so they are never offered), of those
 *   that could be offered against it. The session checks the blank's piece index and answer against its own breakdown
 *   and drops the item when they differ (a stale pool only loses items).
 */
export interface GrammarDrillPoolEntry {
  id: number;
  m: number;
  w: number[];
  p: string[];
  e: (number | string)[][];
}

export interface GrammarDrillPoolFile {
  format: number;
  dictVersion: string;
  entries: GrammarDrillPoolEntry[];
}

interface SentenceRow {
  id: number;
  japanese: string;
  english: string;
}

/** What deciding a sentence needs from the dictionary, read once per database. */
interface PoolContext {
  /** Words a pool sentence may use: JLPT 4–5, core (≤ 1500), or a course preset's. */
  superset: ReadonlySet<number>;
  /** `prev next` keys of the corpus' word pairs. */
  pairs: ReadonlySet<string>;
  /** Every sentence's text. */
  texts: ReadonlySet<string>;
}

const contexts = new WeakMap<object, Promise<PoolContext>>();

function poolContext(): Promise<PoolContext> {
  const db = getDatabase();
  let context = contexts.get(db);
  if (!context) {
    context = (async () => {
      const words = await db.getAllAsync<{ id: number }>('SELECT id FROM words WHERE vocab_jlpt IN (4, 5) OR core_rank <= 1500');
      const superset = new Set(words.map((w) => w.id));
      for (const { lesson } of COURSE_PRESETS[0].lessons) for (const id of (await getLessonWordsForList(lesson)).wordIds) superset.add(id);
      const pairs = await db.getAllAsync<{ prev: string; next: string }>('SELECT prev, next FROM word_bigrams');
      const texts = await db.getAllAsync<{ japanese: string }>('SELECT japanese FROM sentences');
      return { superset, pairs: new Set(pairs.map((p) => `${p.prev} ${p.next}`)), texts: new Set(texts.map((t) => t.japanese)) };
    })();
    contexts.set(db, context);
  }
  return context;
}

/**
 * The particles the corpus attests in a particle blank's slot instead of its answer, of those that could be offered:
 * a word pair on both sides (a side next to punctuation or the sentence's edge counts as attested), or the sentence
 * with that particle in the corpus.
 */
function attestedInSlot(text: string, pieces: readonly Piece[], index: number, answer: string, context: PoolContext): string[] {
  const slot = particleSlot(text, pieces, index);
  const before = slot.before ? pieceKey(slot.before) : null;
  const after = slot.after ? pieceKey(slot.after) : null;
  return particleDistractorCandidates(answer, ALL_LESSONS).filter((particle) => {
    const key = `g:${particle}`;
    const pairs = (before === null || context.pairs.has(`${before} ${key}`)) && (after === null || context.pairs.has(`${key} ${after}`));
    return pairs || context.texts.has(slot.left + particle + slot.right);
  });
}

const HAS_KANJI = /[\p{Script=Han}々]/u;

/**
 * A broken-down sentence as a pool entry, or null when it doesn't fit: an unknown piece, a word outside the superset,
 * a word usually written in kana written in kanji (貴方 for あなた reads stiff), a pattern no lesson teaches, or
 * nothing the drill could blank at any lesson.
 */
function entryOf(row: SentenceRow, pieces: readonly Piece[], context: PoolContext): GrammarDrillPoolEntry | null {
  if (UNFIT_SENTENCES.get(row.id) === null) return null;
  const words: number[] = [];
  for (const piece of pieces) {
    if (piece.kind === 'unknown') return null;
    if (piece.kind !== 'word') continue;
    if (!context.superset.has(piece.match.word.id)) return null;
    if (usuallyKana(piece.match.word.senses) && HAS_KANJI.test(piece.text)) return null;
    if (!words.includes(piece.match.word.id)) words.push(piece.match.word.id);
  }
  const patterns = patternsInLine(pieces);
  if (patterns.some((p) => p.mnn === null)) return null;
  if (drillPoints(pieces, ALL_LESSONS, row.english).length === 0) return null;
  const evidence = particleBlanks(pieces, ALL_LESSONS).map((b) => [b.index, b.answer, ...attestedInSlot(row.japanese, pieces, b.index, b.answer, context)]);
  return { id: row.id, m: Math.max(...patterns.map((p) => p.mnn as number)), w: words, p: patterns.map((p) => p.id), e: evidence };
}

const ROWS = `SELECT id, japanese, english FROM sentences
  WHERE length(japanese) BETWEEN ${GRAMMAR_DRILL_POOL_LENGTH[0]} AND ${GRAMMAR_DRILL_POOL_LENGTH[1]} AND (flags & ${GRAMMAR_DRILL_POOL_UNFIT}) = 0`;

/** Every corpus sentence that fits, in id order; `onBatch` hears how far it got (it takes minutes). */
export async function getGrammarDrillPoolEntries(onBatch?: (done: number, total: number) => void): Promise<GrammarDrillPoolEntry[]> {
  const context = await poolContext();
  const rows = await getDatabase().getAllAsync<SentenceRow>(`${ROWS} ORDER BY id`);
  const entries: GrammarDrillPoolEntry[] = [];
  for (let at = 0; at < rows.length; at += 200) {
    const batch = rows.slice(at, at + 200);
    const breakdowns = await breakDownTexts(batch.map((r) => r.japanese));
    breakdowns.forEach((b, i) => {
      const entry = entryOf(batch[i], b.pieces, context);
      if (entry) entries.push(entry);
    });
    onBatch?.(Math.min(at + 200, rows.length), rows.length);
  }
  return entries;
}

/**
 * One sentence as the pool would keep it now (null when it no longer fits): the integration test compares a sample of
 * the shipped file with it, so a breakdown or rule change that moves an entry says to make the file again.
 */
export async function getGrammarDrillPoolEntry(id: number): Promise<GrammarDrillPoolEntry | null> {
  const context = await poolContext();
  const rows = await getDatabase().getAllAsync<SentenceRow>(`${ROWS} AND id = ?`, id);
  if (rows.length === 0) return null;
  const [breakdown] = await breakDownTexts([rows[0].japanese]);
  return entryOf(rows[0], breakdown.pieces, context);
}

/** The file as stored: each entry's `p` as indices into `patterns` (pattern ids take most of the room otherwise). */
interface StoredPoolFile {
  format: number;
  dictVersion: string;
  patterns: string[];
  entries: (Omit<GrammarDrillPoolEntry, 'p'> & { p: number[] })[];
}

/** The file as written: the pattern table, then one entry per line, so a rerun's diff shows what changed. */
export function serializeGrammarDrillPool(file: GrammarDrillPoolFile): string {
  const { entries, format, dictVersion } = file;
  const patterns = [...new Set(entries.flatMap((e) => e.p))].sort();
  const index = new Map(patterns.map((id, i) => [id, i]));
  const head = JSON.stringify({ format, dictVersion, patterns });
  const lines = entries.map((e) => JSON.stringify({ id: e.id, m: e.m, w: e.w, p: e.p.map((id) => index.get(id)), e: e.e }));
  return `${head.slice(0, -1)},"entries":[\n${lines.join(',\n')}\n]}\n`;
}

/** The file as read (its JSON parsed): the entries with their pattern ids. */
export function readGrammarDrillPool(json: unknown): GrammarDrillPoolFile {
  const stored = json as StoredPoolFile;
  return {
    format: stored.format,
    dictVersion: stored.dictVersion,
    entries: stored.entries.map((e) => ({ ...e, p: e.p.map((i) => stored.patterns[i]) })),
  };
}
