import type { DailyLevel } from '@/types/daily';
import { buildChintoIndex, generateChinto, type ChintoIndex, type ChintoPuzzle } from '@/utils/daily/chinto';
import { crosswordKana, type CrosswordWord } from '@/utils/daily/crossword';
import { CROSSWORD_SIZE, type CrosswordClue } from '@/utils/daily/crosswordFile';
import { isBlockedWord } from '@/utils/daily/blocklist';
import { buildHiveIndex, generateHive, hiveCentre, type HiveIndex, type HivePuzzle } from '@/utils/daily/hive';
import {
  AUTO_SAMPLE,
  chooseAutoLevel,
  DAILY_LEVELS,
  drawnParts,
  FUNCTION_POS,
  inWordPool,
  isExpression,
  isKanaOnly,
  isKanjiChar,
  isUsuallyKana,
  type DailyKanji,
  type DailyWord,
  type LevelKnowledge,
} from '@/utils/daily/levels';
import {
  buildNakamaIndex,
  generateNakama,
  type NakamaIndex,
  type NakamaPuzzle,
  type SynonymRow,
  type WordKanjiReading,
} from '@/utils/daily/nakama';
import { NARABEKAE_SENTENCES, narabekaeEntry, type NarabekaeEntry, type NarabekaeSource, type PairScore } from '@/utils/daily/narabekae';
import { rotationIndex } from '@/utils/daily/rotation';
import { FLAG_AI } from '@/utils/exampleRanking';
import { buildWadoIndex, generateWado, type WadoDay, type WadoIndex } from '@/utils/daily/wado';
import { findPattern, getPattern, GRAMMAR_PATTERNS, type GrammarPattern } from '@/utils/grammarPatterns';
import { pieceKey, type Piece } from '@/utils/sentence';

import { breakDownTexts, type BreakdownOptions } from './breakdown';
import { escapeLike } from './search';

import { getDatabase } from './connection';
import { knowledgeSql } from './wordStates';

/**
 * The daily games' pools (docs/daily-games.md 2.1, 8): every query here, the generators in utils/daily/ stay pure.
 * Each query has a full ORDER BY so the same puzzle comes out on every engine (expo-sqlite, the reader's WebAssembly,
 * node:sqlite). The pools only depend on dict.db, so they are loaded once and kept.
 */

interface WordRow {
  id: number;
  word: string;
  reading: string;
  jlpt: number | null;
  usage: number;
  coreRank: number | null;
  conjugation: string | null;
  pos: string | null;
  firstPos: string | null;
  misc: string | null;
  gloss: string | null;
}

const WORD_COLUMNS = `w.id, w.word, w.reading, w.jlpt, w.usage, w.core_rank AS coreRank, w.conjugation,
  (SELECT json_group_array(DISTINCT p.value) FROM json_each(w.senses) s, json_each(s.value, '$.pos') p) AS pos,
  json_extract(w.senses, '$[0].pos') AS firstPos,
  json_extract(w.senses, '$[0].misc') AS misc,
  json_extract(w.senses, '$[0].glosses[0]') AS gloss`;

const toDailyWord = (r: WordRow): DailyWord => ({
  id: r.id,
  word: r.word,
  reading: r.reading,
  jlpt: r.jlpt,
  usage: r.usage,
  coreRank: r.coreRank,
  conjugation: r.conjugation,
  pos: (JSON.parse(r.pos ?? '[]') as string[]).sort(),
  firstPos: JSON.parse(r.firstPos ?? '[]') as string[],
  misc: JSON.parse(r.misc ?? '[]') as string[],
  gloss: r.gloss ?? '',
});

let commonWords: Promise<DailyWord[]> | null = null;
let jlptKanji: Promise<DailyKanji[]> | null = null;
const wadoIndexes = new Map<DailyLevel, Promise<WadoIndex>>();
const hiveIndexes = new Map<DailyLevel, Promise<HiveIndex>>();
const nakamaIndexes = new Map<DailyLevel, Promise<NakamaIndex>>();
let kanjiReadings: Promise<Map<number, WordKanjiReading[]>> | null = null;
let synonymRows: Promise<SynonymRow[]> | null = null;
let wordForms: Promise<Map<number, string[]>> | null = null;
const chintoIndexes = new Map<DailyLevel, Promise<ChintoIndex>>();

/** Forgets the loaded pools (tests, or after dict.db is replaced). */
export function resetDailyPools(): void {
  commonWords = null;
  jlptKanji = null;
  wadoIndexes.clear();
  hiveIndexes.clear();
  nakamaIndexes.clear();
  kanjiReadings = null;
  synonymRows = null;
  wordForms = null;
  chintoIndexes.clear();
  wordsById = null;
}

/** Every common word (`words.common = 1`), by id. The games filter them per level (utils/daily/levels.ts). */
export function getDailyWords(): Promise<DailyWord[]> {
  commonWords ??= getDatabase()
    .getAllAsync<WordRow>(`SELECT ${WORD_COLUMNS} FROM words w WHERE w.common = 1 ORDER BY w.id`)
    .then((rows) => rows.map(toDailyWord));
  return commonWords;
}

/** Every JLPT kanji, by code point. */
export function getDailyKanji(): Promise<DailyKanji[]> {
  jlptKanji ??= getDatabase()
    .getAllAsync<{
      id: number;
      literal: string;
      jlpt: number;
      onyomi: string;
      kunyomi: string;
      meanings: string;
      components: string;
    }>('SELECT id, literal, jlpt, onyomi, kunyomi, meanings, components FROM kanji WHERE jlpt IS NOT NULL ORDER BY id')
    .then((rows) =>
      rows.map((r) => ({
        id: r.id,
        literal: r.literal,
        jlpt: r.jlpt,
        onyomi: JSON.parse(r.onyomi) as string[],
        kunyomi: JSON.parse(r.kunyomi) as string[],
        meanings: JSON.parse(r.meanings) as string[],
        parts: drawnParts(r.literal, JSON.parse(r.components)),
      })),
    );
  return jlptKanji;
}

/** Every word (less common ones too) written with a kanji, by id: the candidates for Hive's ✦ bonus words. */
async function wordsWithKanji(kanjiId: number): Promise<DailyWord[]> {
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT ${WORD_COLUMNS} FROM word_kanji wk JOIN words w ON w.id = wk.word_id WHERE wk.kanji_id = ? ORDER BY w.id`,
    kanjiId,
  );
  return rows.map(toDailyWord);
}

/** How each kanji of each common word is read (word_kanji), by word id. */
function getKanjiReadings(): Promise<Map<number, WordKanjiReading[]>> {
  kanjiReadings ??= getDatabase()
    .getAllAsync<{ wordId: number; kanji: string; reading: string | null; type: 'on' | 'kun' | null }>(
      `SELECT wk.word_id AS wordId, k.literal AS kanji, wk.kanji_reading AS reading, wk.reading_type AS type
       FROM word_kanji wk JOIN words w ON w.id = wk.word_id JOIN kanji k ON k.id = wk.kanji_id
       WHERE w.common = 1 ORDER BY wk.word_id, wk.position`,
    )
    .then((rows) => {
      const map = new Map<number, WordKanjiReading[]>();
      for (const { wordId, ...reading } of rows) {
        let list = map.get(wordId);
        if (!list) map.set(wordId, (list = []));
        list.push(reading);
      }
      return map;
    });
  return kanjiReadings;
}

/** WordNet synonyms (word_relations), by word, meaning and position. */
function getSynonyms(): Promise<SynonymRow[]> {
  synonymRows ??= getDatabase().getAllAsync<SynonymRow>(
    `SELECT word_id AS wordId, meaning, related_id AS relatedId FROM word_relations
     WHERE kind = 'synonym' ORDER BY word_id, meaning, position`,
  );
  return synonymRows;
}

/** Every spelling and reading of every common word (word_forms), by word id. */
function getWordForms(): Promise<Map<number, string[]>> {
  wordForms ??= getDatabase()
    .getAllAsync<{ wordId: number; form: string }>(
      `SELECT f.word_id AS wordId, f.form FROM word_forms f JOIN words w ON w.id = f.word_id
       WHERE w.common = 1 ORDER BY f.word_id, f.form`,
    )
    .then((rows) => {
      const map = new Map<number, string[]>();
      for (const { wordId, form } of rows) {
        let list = map.get(wordId);
        if (!list) map.set(wordId, (list = []));
        list.push(form);
      }
      return map;
    });
  return wordForms;
}

function cached<T>(map: Map<DailyLevel, Promise<T>>, level: DailyLevel, build: () => Promise<T>): Promise<T> {
  let value = map.get(level);
  if (!value) map.set(level, (value = build()));
  return value;
}

export function getWadoIndex(level: DailyLevel): Promise<WadoIndex> {
  return cached(wadoIndexes, level, async () => buildWadoIndex(await getDailyWords(), await getDailyKanji(), level));
}

export function getHiveIndex(level: DailyLevel): Promise<HiveIndex> {
  return cached(hiveIndexes, level, async () => buildHiveIndex(await getDailyWords(), await getDailyKanji(), level));
}

export function getNakamaIndex(level: DailyLevel): Promise<NakamaIndex> {
  return cached(nakamaIndexes, level, async () =>
    buildNakamaIndex(
      { words: await getDailyWords(), kanji: await getDailyKanji(), readings: await getKanjiReadings(), synonyms: await getSynonyms() },
      level,
    ),
  );
}

/** The day's Nakama board at a level. */
export async function getNakamaPuzzle(day: string, level: DailyLevel): Promise<NakamaPuzzle> {
  return generateNakama(await getNakamaIndex(level), day);
}

export function getChintoIndex(level: DailyLevel): Promise<ChintoIndex> {
  return cached(chintoIndexes, level, async () =>
    buildChintoIndex(
      { words: await getDailyWords(), kanji: await getDailyKanji(), readings: await getKanjiReadings(), forms: await getWordForms() },
      level,
    ),
  );
}

/** The day's seven Chintō prompts at a level, each with all its valid answers. */
export async function getChintoPuzzle(day: string, level: DailyLevel): Promise<ChintoPuzzle> {
  return generateChinto(await getChintoIndex(level), day);
}

/** The day's three Wadō puzzles at a level, easy to hard. */
export async function getWadoDay(day: string, level: DailyLevel): Promise<WadoDay> {
  return generateWado(await getWadoIndex(level), day);
}

/** The day's hive at a level (null only if the level has no hive at all). */
export async function getHivePuzzle(day: string, level: DailyLevel): Promise<HivePuzzle | null> {
  const index = await getHiveIndex(level);
  const centre = hiveCentre(index, day);
  if (centre === null) return null;
  return generateHive(index, day, await wordsWithKanji(centre.codePointAt(0)!));
}

/** How much of each level's core words (its most used words at exactly that level) the learner knows or is learning. */
export async function getLevelKnowledge(): Promise<LevelKnowledge[]> {
  const words = await getDailyWords();
  const result: LevelKnowledge[] = [];
  for (const level of DAILY_LEVELS) {
    const core = words
      .filter((w) => w.jlpt === level && inWordPool(w, level))
      .sort((a, b) => b.usage - a.usage || a.id - b.id)
      .slice(0, AUTO_SAMPLE)
      .map((w) => w.id);
    const row = await getDatabase().getFirstAsync<{ known: number }>(
      `SELECT COUNT(*) AS known FROM json_each(?) WHERE ${knowledgeSql('value')} <> 'new'`,
      JSON.stringify(core),
    );
    result.push({ level, known: row?.known ?? 0, total: core.length });
  }
  return result;
}

/** Auto (docs/daily-games.md 2): the lowest level where under 70% of the core words are known or being learned. */
export async function getAutoLevel(): Promise<DailyLevel> {
  return chooseAutoLevel(await getLevelKnowledge());
}

/**
 * `sentences.flags` bits the daily games skip (docs/example-sentences.md 5.5): proverb 1, insult 2, plain command 4,
 * fragment 8, and a line written by an AI (`FLAG_AI` 256, docs/tatoeba.md 8.6: only a word's example). They use
 * `quality` and `flags` only, never the learner, so everyone gets the same puzzle.
 */
const UNFIT_FLAGS = 1 | 2 | 4 | 8 | FLAG_AI;

/** Longest sentence a clue may be, in characters; and the fewest besides the word ("（　）です。" says nothing). */
const CLUE_SENTENCE_MAX = 32;
const CLUE_SENTENCE_CONTEXT = 8;
const GLOSS_MAX = 60;
/** Priority for a word at the crossword's level (usage counts as log(1 + usage), so 3 is about 20 times the usage). */
const LEVEL_BONUS = 3;

const shortGloss = (gloss: string) => (gloss.length <= GLOSS_MAX ? gloss : `${gloss.slice(0, GLOSS_MAX - 1).trimEnd()}…`);

/**
 * The shortest corpus sentence for each word that uses it as written (its dictionary form), with every kanji within
 * the level and the word nowhere else in it, blanked out as （　）. By word id.
 */
async function clueSentences(level: DailyLevel, words: readonly DailyWord[]): Promise<Map<number, string>> {
  const kanji = new Map((await getDailyKanji()).map((k) => [k.literal, k.jlpt]));
  const byId = new Map(words.map((w) => [w.id, w]));
  const rows = await getDatabase().getAllAsync<{ wordId: number; text: string }>(
    `SELECT sw.word_id AS wordId, s.japanese AS text
     FROM sentence_words sw JOIN sentences s ON s.id = sw.sentence_id JOIN words w ON w.id = sw.word_id
     WHERE w.common = 1 AND sw.surface = w.word AND length(s.japanese) <= ?
       AND length(s.japanese) - length(w.word) >= ? AND (s.flags & ${UNFIT_FLAGS}) = 0
     ORDER BY sw.word_id, s.quality DESC, length(s.japanese), s.id`,
    CLUE_SENTENCE_MAX,
    CLUE_SENTENCE_CONTEXT,
  );
  const found = new Map<number, string>();
  for (const { wordId, text } of rows) {
    const w = byId.get(wordId);
    if (!w || found.has(wordId) || !text.includes(w.word)) continue;
    if ([...text].some((ch) => isKanjiChar(ch) && (kanji.get(ch) ?? 0) < level)) continue;
    const masked = text.replace(w.word, '（　）');
    if (masked.includes(w.word) || masked.includes(w.reading)) continue;
    found.set(wordId, masked);
  }
  return found;
}

/** A written word clues one reading only when that reading is used this many times as often as any other. */
const READING_LEAD = 3;

const shownInKana = (w: DailyWord) => isKanaOnly(w) || isUsuallyKana(w) || ![...w.word].some(isKanjiChar);

/**
 * The words a level's crossword may use, each with its clue (docs/daily-games.md 3.5): the level's pool without
 * particles and auxiliaries, answers of katakana and ー only. N5–N4 clue with the written word, so a spelling only
 * stands for a reading far more used than its others (一 is いち, not ひと; 五分 is left out, ごぶ and ごふん both
 * common); a kana word there (written, it would be the answer) gets its meaning. N3 clues with the meaning; N2–N1 with
 * a sentence, or the meaning when no sentence is fair.
 */
export async function getCrosswordWords(level: DailyLevel): Promise<CrosswordWord[]> {
  const all = await getDailyWords();
  const size = CROSSWORD_SIZE[level];
  // Every reading competes, less common entries too (五分: ごふん is marked less common but more used than ごぶ).
  const rare = await getDatabase().getAllAsync<{ id: number; word: string; usage: number }>(
    'SELECT id, word, usage FROM words WHERE common = 0 AND usage > 0 ORDER BY id',
  );
  const bySpelling = new Map<string, { id: number; usage: number }[]>();
  for (const w of [...all, ...rare]) bySpelling.set(w.word, [...(bySpelling.get(w.word) ?? []), w]);
  const mostUsed = new Map<string, number>();
  for (const [spelling, entries] of bySpelling) {
    const [top, next] = [...entries].sort((a, b) => b.usage - a.usage || a.id - b.id);
    if (!next || top.usage >= READING_LEAD * Math.max(next.usage, 1)) mostUsed.set(spelling, top.id);
  }
  const kanjiClues = level >= 4;
  const pool = all.filter((w) => {
    if (!inWordPool(w, level) || isExpression(w) || isBlockedWord(w.word) || FUNCTION_POS.has(w.firstPos[0])) return false;
    const answer = crosswordKana(w.reading);
    if (answer === null || answer.length < 2 || answer.length > size) return false;
    if (!kanjiClues || shownInKana(w)) return true;
    return mostUsed.get(w.word) === w.id;
  });
  const sentences = level <= 2 ? await clueSentences(level, pool) : new Map<number, string>();
  return pool.map((w) => {
    const gloss = shortGloss(w.gloss);
    const sentence = sentences.get(w.id);
    const clue: CrosswordClue =
      kanjiClues && !shownInKana(w)
      ? { kind: 'kanji', text: w.word, gloss }
      : sentence
        ? { kind: 'sentence', text: sentence, gloss }
        : { kind: 'meaning', gloss };
    // Words at the level first, then the level below: the fill otherwise takes the most common (N5) words everywhere.
    const bonus = w.jlpt === level ? LEVEL_BONUS : w.jlpt === level + 1 ? LEVEL_BONUS / 2 : 0;
    return { wordId: w.id, answer: crosswordKana(w.reading)!, usage: w.usage, bonus, word: w.word, reading: w.reading, clue };
  });
}

/**
 * Narabekae's pool (docs/daily-games.md 3.6), made ahead by `npm run daily:narabekae` into one file per level: it
 * breaks down thousands of sentences, which only a build script can afford. The day is then picked from the file
 * (`narabekaeForDay`).
 */
const NARABEKAE_LENGTH = { pattern: [16, 44], free: [16, 40] } as const;
/** Sentences broken down per pattern, shortest first (most patterns have fewer). */
const NARABEKAE_ROWS = 1500;
/** Sentences kept per pattern: enough that a pattern coming back every few days brings a new one for a year. */
const NARABEKAE_PER_PATTERN = 60;
/** Days a level's patterns should fill before sentences without a pattern join them (3.6: only N3 falls short). */
const NARABEKAE_MONTH = 30;
/** Sentences without a pattern: broken down, and kept (five a day at N2–N1). */
const NARABEKAE_FREE = { tries: 20000, kept: 1500 } as const;
/**
 * The game tests the grammar, not the words: a word may be one level up, or among the most used core words (君, 彼
 * and 仕事 count as N3–N4 by their kanji, and almost no corpus sentence is N5 without them). Shown with furigana.
 */
const NARABEKAE_CORE = 1500;
/** Words in kana that are grammar more than vocabulary (お, いや, たち, について): never what makes a sentence too hard. */
const NARABEKAE_FUNCTION_POS = new Set(['pref', 'suf', 'n-suf', 'prt', 'int', 'aux', 'aux-v', 'aux-adj', 'cop', 'conj', 'exp']);

/**
 * Every word of the sentence near the level (NARABEKAE_CORE) and none blocked, nothing the breakdown couldn't read.
 * The pattern's own pieces (はず, みたい) and function words count as grammar; katakana words (トム, パソコン) need no
 * kanji.
 */
async function withinLevel(pieces: readonly Piece[], level: DailyLevel, highlight: readonly number[]): Promise<boolean> {
  const byId = await dailyWordsById();
  const pattern = new Set(highlight);
  return pieces.every((p, i) => {
    if (p.kind === 'unknown') return false;
    if (p.kind !== 'word' || pattern.has(i)) return true;
    const w = byId.get(p.match.word.id);
    if (w && isBlockedWord(w.word)) return false;
    const pos = w?.firstPos ?? p.match.word.senses[0]?.pos ?? [];
    if (pos.some((x) => NARABEKAE_FUNCTION_POS.has(x)) && /^[\p{Script=Hiragana}ー]+$/u.test(p.text)) return true;
    if (/^[\p{Script=Katakana}ー・]+$/u.test(p.text)) return true;
    if (!w) return false;
    return inWordPool(w, level) || inWordPool(w, Math.max(1, level - 1) as DailyLevel) || (w.coreRank !== null && w.coreRank <= NARABEKAE_CORE);
  });
}

let wordsById: Promise<Map<number, DailyWord>> | null = null;
const dailyWordsById = () => (wordsById ??= getDailyWords().then((all) => new Map(all.map((w) => [w.id, w]))));

/** The corpus' pair scores (`word_bigrams` PMI) among a sentence's pieces. */
async function pairScores(pieces: readonly Piece[]): Promise<PairScore> {
  const keys = JSON.stringify([...new Set(pieces.map(pieceKey).filter((k): k is string => k !== null))]);
  const rows = await getDatabase().getAllAsync<{ prev: string; next: string; pmi: number }>(
    `SELECT prev, next, pmi FROM word_bigrams
      WHERE prev IN (SELECT value FROM json_each(?)) AND next IN (SELECT value FROM json_each(?)) ORDER BY prev, next`,
    keys,
    keys,
  );
  const pairs = new Map(rows.map((r) => [`${r.prev} ${r.next}`, r.pmi]));
  return (prev, next) => pairs.get(`${prev} ${next}`) ?? 0;
}

interface SentenceRow {
  id: number;
  japanese: string;
  english: string | null;
}

/** The rows as pool entries, in order, those that pass; `pattern` null at N2–N1. Stops at `limit`. */
async function entriesOf(
  rows: readonly SentenceRow[],
  level: DailyLevel,
  pattern: GrammarPattern | null,
  limit: number,
  options: BreakdownOptions,
): Promise<NarabekaeEntry[]> {
  const entries: NarabekaeEntry[] = [];
  for (let at = 0; at < rows.length && entries.length < limit; at += 100) {
    const batch = rows.slice(at, at + 100);
    const breakdowns = await breakDownTexts(batch.map((r) => r.japanese), options);
    for (const [i, b] of breakdowns.entries()) {
      if (entries.length >= limit) break;
      const highlight = pattern ? findPattern(pattern, b.pieces) : [];
      if (pattern && highlight.length === 0) continue;
      if (!(await withinLevel(b.pieces, level, highlight))) continue;
      const row = batch[i];
      const source: NarabekaeSource = {
        sentenceId: row.id,
        text: row.japanese,
        english: row.english,
        pieces: b.pieces,
        patternId: pattern?.id ?? null,
        highlight,
        ...(b.phrases ? { phrases: b.phrases } : {}),
      };
      const entry = narabekaeEntry(source, await pairScores(b.pieces));
      if (entry) entries.push(entry);
    }
  }
  return entries;
}

async function patternRows(pattern: GrammarPattern): Promise<SentenceRow[]> {
  const [min, max] = NARABEKAE_LENGTH.pattern;
  const where = pattern.search.map(() => "japanese LIKE ? ESCAPE '\\'").join(' OR ');
  return getDatabase().getAllAsync<SentenceRow>(
    `SELECT id, japanese, english FROM sentences
      WHERE (${where}) AND length(japanese) BETWEEN ? AND ? AND (flags & ${UNFIT_FLAGS}) = 0
      ORDER BY quality DESC, length(japanese), id LIMIT ?`,
    ...pattern.search.map((t) => `%${escapeLike(t)}%`),
    min,
    max,
    NARABEKAE_ROWS,
  );
}

/** Patterns a level's Narabekae uses: N5–N3 only (N2–N1 go by sentence, 3.6). */
export const narabekaePatterns = (level: DailyLevel): GrammarPattern[] =>
  level >= 3 ? GRAMMAR_PATTERNS.filter((p) => p.level === level).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : [];

/** Sentences without a pattern, by length, from a fixed sample of the corpus; none in `skip`. */
async function freeEntries(level: DailyLevel, kept: number, skip: ReadonlySet<number>, options: BreakdownOptions): Promise<NarabekaeEntry[]> {
  const [min, max] = NARABEKAE_LENGTH.free;
  const ids = (
    await getDatabase().getAllAsync<{ id: number }>(`SELECT id FROM sentences WHERE length(japanese) BETWEEN ? AND ? AND (flags & ${UNFIT_FLAGS}) = 0 ORDER BY id`, min, max)
  ).map((r) => r.id);
  const picked = Array.from({ length: Math.min(ids.length, NARABEKAE_FREE.tries) }, (_, k) => ids[rotationIndex(ids.length, k, `narabekae|${level}`)]);
  const rows = await getDatabase().getAllAsync<SentenceRow>(
    `SELECT id, japanese, english FROM sentences WHERE id IN (SELECT value FROM json_each(?))
      ORDER BY quality DESC, length(japanese), id`,
    JSON.stringify(picked.filter((id) => !skip.has(id))),
  );
  return entriesOf(rows, level, null, kept, options);
}

/**
 * The level's pool, for the file: N5–N3 the sentences of each of the level's patterns that pass (a sentence with two
 * patterns goes to the one with fewer sentences, so every pattern keeps what it can), and when they can't fill
 * NARABEKAE_MONTH days on their own (N3) sentences without a pattern too; N2–N1 sentences by length. `options` are the
 * breakdown's: with the analysis and the parser's weights, chunks are the parser's phrases (docs/daily-games.md 3.6).
 */
export async function getNarabekaeEntries(level: DailyLevel, options: BreakdownOptions = {}): Promise<NarabekaeEntry[]> {
  const patterns = narabekaePatterns(level);
  if (patterns.length === 0) return freeEntries(level, NARABEKAE_FREE.kept, new Set(), options);
  const found: { pattern: GrammarPattern; entries: NarabekaeEntry[] }[] = [];
  for (const p of patterns) found.push({ pattern: p, entries: await entriesOf(await patternRows(p), level, p, NARABEKAE_ROWS, options) });
  const used = new Set<number>();
  const kept = new Map<string, NarabekaeEntry[]>();
  for (const { pattern, entries } of [...found].sort((a, b) => a.entries.length - b.entries.length || (a.pattern.id < b.pattern.id ? -1 : 1))) {
    const own = entries.filter((e) => !used.has(e.sentenceId)).slice(0, NARABEKAE_PER_PATTERN);
    for (const e of own) used.add(e.sentenceId);
    kept.set(pattern.id, own);
  }
  const withPattern = patterns.flatMap((p) => kept.get(p.id) ?? []);
  if (withPattern.length >= NARABEKAE_MONTH * NARABEKAE_SENTENCES) return withPattern;
  return [...withPattern, ...(await freeEntries(level, NARABEKAE_FREE.kept, used, options))];
}

/**
 * One sentence as the pool would keep it now (null when it no longer passes): the integration test compares a sample
 * of a shipped file with it, so a breakdown change that moves the chunks says to make the files again.
 */
export async function getNarabekaeEntry(
  sentenceId: number,
  patternId: string | null,
  level: DailyLevel,
  options: BreakdownOptions = {},
): Promise<NarabekaeEntry | null> {
  const rows = await getDatabase().getAllAsync<SentenceRow>(`SELECT id, japanese, english FROM sentences WHERE id = ? AND (flags & ${UNFIT_FLAGS}) = 0`, sentenceId);
  const pattern = patternId === null ? null : (getPattern(patternId) ?? null);
  if (rows.length === 0 || (patternId !== null && !pattern)) return null;
  const [entry] = await entriesOf(rows, level, pattern, 1, options);
  // The id asked for, so a file made before its pattern was merged into another still matches.
  return entry ? { ...entry, patternId } : null;
}
