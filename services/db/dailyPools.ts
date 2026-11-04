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
import { generateNarabekae, NARABEKAE_SENTENCES, type NarabekaePuzzle, type NarabekaeSource } from '@/utils/daily/narabekae';
import { dayNumber, rotationIndex } from '@/utils/daily/rotation';
import { buildWadoIndex, generateWado, type WadoDay, type WadoIndex } from '@/utils/daily/wado';
import { findPattern, GRAMMAR_PATTERNS, type GrammarPattern } from '@/utils/grammarPatterns';
import { pieceKey, type Piece } from '@/utils/sentence';

import { breakDownTexts } from './breakdown';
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
  freeSentenceIds = null;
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

/** Parts of speech that make poor crossword answers: particles, auxiliaries, the copula, conjunctions. */
const NOT_ANSWERS: ReadonlySet<string> = new Set(['prt', 'aux', 'aux-v', 'aux-adj', 'cop', 'conj']);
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
       AND length(s.japanese) - length(w.word) >= ?
     ORDER BY sw.word_id, length(s.japanese), s.id`,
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
    if (!inWordPool(w, level) || isExpression(w) || isBlockedWord(w.word) || NOT_ANSWERS.has(w.firstPos[0])) return false;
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

/** Narabekae (docs/daily-games.md 3.6): a pattern's candidate sentences, shortest first; a few are broken down a day. */
const NARABEKAE_LENGTH = { pattern: [14, 32], free: [16, 36] } as const;
/** Sentences broken down per pattern (or per day at N2–N1) before giving up on it. */
const NARABEKAE_TRIES = { pattern: 30, free: 80 } as const;
/**
 * The game tests the grammar, not the words: a word may be one level up, or among the most used core words (君, 彼
 * and 仕事 count as N3–N4 by their kanji, and almost no corpus sentence is N5 without them). Shown with furigana.
 */
const NARABEKAE_CORE = 1500;

/** Every word of the sentence near the level (NARABEKAE_CORE) and none blocked, nothing the breakdown couldn't read. */
async function withinLevel(pieces: readonly Piece[], level: DailyLevel): Promise<boolean> {
  const byId = await dailyWordsById();
  return pieces.every((p) => {
    if (p.kind === 'unknown') return false;
    if (p.kind !== 'word') return true;
    const w = byId.get(p.match.word.id);
    if (!w || isBlockedWord(w.word)) return false;
    return inWordPool(w, level) || inWordPool(w, Math.max(1, level - 1) as DailyLevel) || (w.coreRank !== null && w.coreRank <= NARABEKAE_CORE);
  });
}

let wordsById: Promise<Map<number, DailyWord>> | null = null;
const dailyWordsById = () => (wordsById ??= getDailyWords().then((all) => new Map(all.map((w) => [w.id, w]))));

/** The corpus' pair scores (`word_bigrams` PMI) among a sentence's pieces. */
async function pairScores(pieces: readonly Piece[]): Promise<(prev: string, next: string) => number> {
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

/** Sentences rotated by `turn`, so a pattern that comes back starts from another sentence. */
const rotated = <T,>(rows: readonly T[], turn: number) => rows.map((_, i) => rows[(i + turn) % rows.length]);

async function patternSources(pattern: GrammarPattern, level: DailyLevel, turn: number): Promise<NarabekaeSource[]> {
  const [min, max] = NARABEKAE_LENGTH.pattern;
  const where = pattern.search.map(() => "japanese LIKE ? ESCAPE '\\'").join(' OR ');
  const rows = await getDatabase().getAllAsync<{ id: number; japanese: string; english: string }>(
    `SELECT id, japanese, english FROM sentences
      WHERE (${where}) AND length(japanese) BETWEEN ? AND ? ORDER BY length(japanese), id LIMIT 300`,
    ...pattern.search.map((t) => `%${escapeLike(t)}%`),
    min,
    max,
  );
  if (rows.length === 0) return [];
  const tried = rotated(rows, turn).slice(0, NARABEKAE_TRIES.pattern);
  const breakdowns = await breakDownTexts(tried.map((r) => r.japanese));
  const sources: NarabekaeSource[] = [];
  for (const [i, b] of breakdowns.entries()) {
    const highlight = findPattern(pattern, b.pieces);
    if (highlight.length === 0 || !(await withinLevel(b.pieces, level))) continue;
    sources.push({ sentenceId: tried[i].id, text: tried[i].japanese, english: tried[i].english, pieces: b.pieces, patternId: pattern.id, highlight });
  }
  return sources;
}

let freeSentenceIds: Promise<number[]> | null = null;

async function freeSources(day: string, level: DailyLevel): Promise<NarabekaeSource[]> {
  const [min, max] = NARABEKAE_LENGTH.free;
  freeSentenceIds ??= getDatabase()
    .getAllAsync<{ id: number }>('SELECT id FROM sentences WHERE length(japanese) BETWEEN ? AND ? ORDER BY id', min, max)
    .then((rows) => rows.map((r) => r.id));
  const ids = await freeSentenceIds;
  if (ids.length === 0) return [];
  const start = dayNumber(day) * NARABEKAE_TRIES.free;
  const picked = Array.from({ length: NARABEKAE_TRIES.free }, (_, k) => ids[rotationIndex(ids.length, start + k, `narabekae|${level}`)]);
  const rows = await getDatabase().getAllAsync<{ id: number; japanese: string; english: string }>(
    'SELECT id, japanese, english FROM sentences WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id',
    JSON.stringify(picked),
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = picked.map((id) => byId.get(id)!).filter(Boolean);
  const breakdowns = await breakDownTexts(ordered.map((r) => r.japanese));
  const sources: NarabekaeSource[] = [];
  for (const [i, b] of breakdowns.entries()) {
    if (!(await withinLevel(b.pieces, level))) continue;
    sources.push({ sentenceId: ordered[i].id, text: ordered[i].japanese, english: ordered[i].english, pieces: b.pieces, patternId: null, highlight: [] });
  }
  return sources;
}

/**
 * The day's Narabekae at a level. N5–N3: the level's grammar patterns in a fixed order by day (five a day, so a
 * pattern returns once the others have had their turn, with another of its sentences); N2–N1: sentences by length.
 * Fewer than five items when the corpus runs short (the preview and the integration test count them).
 */
export async function getNarabekaePuzzle(day: string, level: DailyLevel): Promise<NarabekaePuzzle> {
  const sources: NarabekaeSource[] = [];
  if (level >= 3) {
    const patterns = GRAMMAR_PATTERNS.filter((p) => p.level === level).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const start = dayNumber(day) * NARABEKAE_SENTENCES;
    const turn = Math.floor(start / Math.max(1, patterns.length));
    for (let k = 0; k < patterns.length && sources.length < NARABEKAE_SENTENCES * 2; k += 1) {
      const pattern = patterns[rotationIndex(patterns.length, start + k, `narabekae|${level}`)];
      sources.push(...(await patternSources(pattern, level, turn)));
    }
  } else {
    sources.push(...(await freeSources(day, level)));
  }
  // Each sentence is scored with the pairs among its own pieces.
  const scores = new Map(await Promise.all(sources.map(async (s) => [s, await pairScores(s.pieces)] as const)));
  return generateNarabekae(day, level, sources, (s) => scores.get(s)!);
}
