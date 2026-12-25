import { TROUBLE_MAX_BOX, TROUBLE_MIN_MISSES, type ExampleSentence, type KanjiRow, type Word, type WordRow } from '@/types/kanji';
import {
  DEFAULT_DRILL_SETTINGS,
  practiceSourceSetting,
  PRACTICE_COUNT_MAX,
  PRACTICE_FORMATS,
  type ClozeItem,
  type CompoundItem,
  type DrillDifficulty,
  type DrillRequest,
  type DrillSettings,
  type Flashcard,
  type ListeningItem,
  type PracticeFormat,
  type PracticeReady,
  type PracticeSource,
  type ReadingItem,
} from '@/types/review';
import { adjectiveLinker } from '@/utils/conjugation';
import {
  alternativeReadings,
  buildChoices,
  compoundSteps,
  extractKanji,
  levelForBox,
  maskInSentence,
  shuffle,
  type KanjiReadings,
} from '@/utils/drills';
import { EXAMPLE_BAND, notAiSql } from '@/utils/exampleRanking';
import { practiceSourceSettingFor } from '@/utils/listRefs';
import { isAiTranslation } from '@/utils/savedLines';

import { getDatabase } from './connection';
import { rankSentences } from './examples';
import { getFlashcardPracticeQueue, getProductionPracticeQueue } from './flashcards';
import { getNamedLists, isOwnSource, sourceWordsSql, usablePracticeSource } from './practiceSource';
import { KANJI_WITH_PROGRESS, MISSED_REVIEW_SQL, toKanji, toWord } from './queries';
import { savedLinesOf } from './savedLineEvidence';
import { intSetting, readSettingObject, writeSettingObject } from './settings';

const SETTINGS_KEY = 'drills';

/**
 * The Practice sheet's remembered choices. An old `{ difficulty }` object (before practice sessions) reads as the
 * defaults; unknown formats are dropped (none left: all of them). Lists are stored by name (ids differ between
 * devices and change on a restore; an older setting's ids still read) and come back as this device's ids; a list
 * deleted or emptied since is dropped, and with no list left the source is My words.
 */
export async function getDrillSettings(): Promise<DrillSettings> {
  const stored = await readSettingObject(SETTINGS_KEY);
  const storedFormats: unknown[] = Array.isArray(stored.formats) ? stored.formats : [];
  const formats = PRACTICE_FORMATS.filter((format) => storedFormats.includes(format));
  return {
    source: await usablePracticeSource(practiceSourceSetting(stored.source) ?? DEFAULT_DRILL_SETTINGS.source),
    formats: formats.length > 0 ? formats : [...DEFAULT_DRILL_SETTINGS.formats],
    count: intSetting(stored.count, 1, PRACTICE_COUNT_MAX, DEFAULT_DRILL_SETTINGS.count),
  };
}

export async function updateDrillSettings(changes: Partial<DrillSettings>): Promise<DrillSettings> {
  const next = { ...(await getDrillSettings()), ...changes };
  const source = next.source.kind === 'lists' ? practiceSourceSettingFor(next.source, await getNamedLists()) : next.source;
  await writeSettingObject(SETTINGS_KEY, { ...next, source });
  return next;
}

/**
 * How many words a drill's pool holds and how long they may be. The pool holds the weakest first (see
 * `poolOrderSql`), and a drill asks from its head, so a session meets the words the learner needs most.
 */
const WORD_POOL = { size: 200, maxLength: 6 };

/** Listening offers four words, so a pool needs this many. */
const LISTENING_CHOICES = 4;

/**
 * Which words of started kanji may be asked, from strict to relaxed; the first step that leaves a pool of `MIN_POOL`
 * words is used (a learner with a few kanji still gets a drill, only with rarer words). Every step asks only common
 * words and skips words whose first sense is obsolete, archaic or historical. My words and lists have no steps: the
 * learner chose those words, less common ones included.
 * - `usage`: corpus count a word needs (午 うま 0, 子 ね 0 and 月 がつ 0 are rare readings: JMdict calls them common).
 * - `singleUsage`: the same for a word that is one bare kanji, which also needs `singleListed`: a place in the
 *   core 1500 or a vocabulary list at N4 / N5 (行 ぎょう has a count of 23 but is N1 vocabulary, 大 だい is on no list).
 */
interface PoolStep {
  usage: number;
  singleUsage: number;
  singleListed: boolean;
}
const POOL_STEPS: readonly PoolStep[] = [
  { usage: 10, singleUsage: 20, singleListed: true },
  { usage: 3, singleUsage: 5, singleListed: true },
  { usage: 0, singleUsage: 0, singleListed: false },
];
const MIN_POOL = 15;

function poolFilterSql(step: PoolStep): string {
  const single = `(length(w.word) > 1 OR (w.usage >= ${step.singleUsage}${
    step.singleListed ? ' AND (w.core_rank IS NOT NULL OR w.vocab_jlpt >= 4)' : ''
  }))`;
  const shaky =
    "NOT EXISTS (SELECT 1 FROM json_each(json_extract(w.senses, '$[0].misc')) WHERE value IN ('obs', 'arch', 'hist'))";
  return `w.common = 1 AND w.usage >= ${step.usage} AND ${single} AND ${shaky}`;
}

/** Whether a kanji (SQL expression for its id, `wp` joined) is a Tricky kanji: missed often and still in box 1-2. */
function trickySql(kanjiId: string): string {
  return `(wp.box <= ${TROUBLE_MAX_BOX} AND ${kanjiId} IN (SELECT kanji_id FROM review_log
            WHERE kanji_id IS NOT NULL AND ${MISSED_REVIEW_SQL} GROUP BY kanji_id HAVING COUNT(*) >= ${TROUBLE_MIN_MISSES}))`;
}

/**
 * The weakest first: Tricky kanji, then the lowest writing box, then the lowest stability (in three-day steps, so
 * kanji that are about equally weak mix), then at random. Long-known kanji come last.
 */
function poolOrderSql(box: string, stability: string, tricky: string): string {
  return `${tricky} DESC, ${box}, CAST(COALESCE(${stability}, 0) / 3 AS INTEGER), random()`;
}

/** Past every preferred word's place in `preferSql`. */
const NOT_PREFERRED = 1_000_000_000;

/** SQL ORDER BY term: the preferred word ids (bound as a JSON array) first, in their order. */
const preferSql = (wordId: string) =>
  `COALESCE((SELECT p.key FROM json_each(?) p WHERE p.value = ${wordId}), ${NOT_PREFERRED})`;

/**
 * For My words and lists, before the kanji's weakness: the word's own reading card, weakest first (no card yet = 0),
 * in the same three-day steps. `OWN_CARD_JOIN` joins it as `c`.
 */
const OWN_CARD_ORDER = 'CAST(COALESCE(c.stability, 0) / 3 AS INTEGER), ';
const OWN_CARD_JOIN = "LEFT JOIN srs_cards c ON c.kind = 'word' AND c.ref_id = w.id";

/** Sentences for the cloze drill, by the item's level: length, and which kanji they may contain besides the answer's word. */
const SENTENCES: Record<DrillDifficulty, { maxLength: number; kanji: 'started' | 'started-or-n4' | 'any' }> = {
  easy: { maxLength: 25, kanji: 'started' },
  normal: { maxLength: 40, kanji: 'started-or-n4' },
  hard: { maxLength: 40, kanji: 'any' },
};

async function getKanjiRows(ids: number[]): Promise<KanjiRow[]> {
  return getDatabase().getAllAsync<KanjiRow>(
    `SELECT k.*, wp.box AS leitner_box FROM ${KANJI_WITH_PROGRESS} WHERE k.id IN (SELECT value FROM json_each(?))`,
    JSON.stringify(ids),
  );
}

/** A pool word with its weakest kanji's writing box (0: a kanji not started). */
interface PoolRow extends WordRow {
  weakest_box: number;
}

/**
 * The words a word drill asks, in order: the preferred (missed) ones, then the weakest (see `poolOrderSql`; for My
 * words and lists the word's own card comes first). Each has at least `minKanji` kanji; with `allStarted` (and always
 * from the started kanji) every one of them is started. Started kanji give common words without rare readings (see
 * POOL_STEPS); My words and lists any of their words. `accept` drops words a drill can't use before the pool's size
 * is judged.
 */
async function getWordPool(
  request: Omit<DrillRequest, 'count'>,
  minKanji: number,
  allStarted: boolean,
  accept: (row: WordRow) => boolean = () => true,
): Promise<PoolRow[]> {
  const { source } = request;
  const own = isOwnSource(source);
  const everyStarted = allStarted || !own;
  let rows: PoolRow[] = [];
  for (const step of own ? [null] : POOL_STEPS) {
    rows = (
      await getDatabase().getAllAsync<PoolRow>(
        `SELECT w.*, e.strength AS weakest_box FROM words w
           JOIN (
             SELECT wk.word_id, MIN(COALESCE(wp.box, 0)) AS strength, MIN(COALESCE(wp.stability, 0)) AS stability,
                    MAX(${trickySql('wk.kanji_id')}) AS tricky
               FROM word_kanji wk
               LEFT JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
              ${own ? `WHERE ${sourceWordsSql(source, 'wk.word_id')}` : ''}
              GROUP BY wk.word_id
             HAVING COUNT(*) >= ? ${everyStarted ? 'AND COUNT(wp.kanji_id) = COUNT(*)' : ''}
           ) e ON e.word_id = w.id
           ${own ? OWN_CARD_JOIN : ''}
          WHERE length(w.word) <= ? AND w.id NOT IN (SELECT value FROM json_each(?)) AND ${step ? poolFilterSql(step) : '1'}
          ORDER BY ${preferSql('w.id')}, ${own ? OWN_CARD_ORDER : ''}${poolOrderSql('e.strength', 'e.stability', 'e.tricky')}
          LIMIT ?`,
        minKanji,
        WORD_POOL.maxLength,
        JSON.stringify(request.exclude ?? []),
        JSON.stringify(request.prefer ?? []),
        WORD_POOL.size,
      )
    ).filter(accept);
    if (rows.length >= MIN_POOL) break;
  }
  return rows;
}

/** Another reading of a spelling the question is about: choosing it would not be wrong (大 だい / おお). */
async function getSpellingReadings(words: readonly string[]): Promise<Map<string, Set<string>>> {
  const rows = await getDatabase().getAllAsync<{ form: string; reading: string }>(
    `SELECT DISTINCT wf.form, w.reading FROM word_forms wf JOIN words w ON w.id = wf.word_id
      WHERE wf.form IN (SELECT value FROM json_each(?))`,
    JSON.stringify(words),
  );
  const byForm = new Map<string, Set<string>>();
  for (const row of rows) byForm.set(row.form, (byForm.get(row.form) ?? new Set()).add(row.reading));
  return byForm;
}

/**
 * Words written only with kanji and hiragana. Katakana or digits (アメリカ人, ２月) would give the
 * answer away among hiragana readings, so the reading and listening drills skip them.
 */
const KANJI_AND_HIRAGANA = /^[\p{Script=Han}々ぁ-ゖ]+$/u;
const usableInKanaDrill = (row: WordRow) => KANJI_AND_HIRAGANA.test(row.word);

/** Kana length difference, for preferring distractors that look like the answer. */
function lengthGap(a: string, b: string): number {
  return Math.abs(Array.from(a).length - Array.from(b).length);
}

/** A word of the reading and listening drills' pool, with its level. */
interface KanaEntry {
  word: Word;
  level: DrillDifficulty;
}

/** The source's words for the reading and listening drills, in the pool's order, with each word's level. */
async function getKanaDrillPool(request: Omit<DrillRequest, 'count'>): Promise<KanaEntry[]> {
  return (await getWordPool(request, 1, false, usableInKanaDrill)).map((row) => ({
    word: toWord(row),
    level: levelForBox(row.weakest_box),
  }));
}

/**
 * Reading questions: a word of the source and four readings, the head of the pool (missed words, then the weakest).
 * The wrong readings follow the item's level: on easy other words' readings of similar length; on normal one of them
 * reads a kanji of the word another way (学生: がくしょう); on hard all of them do where possible.
 */
export async function getReadingDrill(request: DrillRequest): Promise<ReadingItem[]> {
  return readingItems(await getKanaDrillPool(request), request.count);
}

/** The reading questions of the first `count` words of a kana pool (`getReadingDrill`). */
async function readingItems(entries: readonly KanaEntry[], count: number): Promise<ReadingItem[]> {
  const pool = entries.map((entry) => entry.word);
  if (pool.length === 0) return [];
  const chosen = entries.slice(0, count);
  const sameSpelling = await getSpellingReadings([...new Set(chosen.map((entry) => entry.word.word))]);

  const literals = [...new Set(chosen.flatMap((entry) => extractKanji(entry.word.word)))];
  const kanjiRows = await getDatabase().getAllAsync<{ literal: string; onyomi: string; kunyomi: string }>(
    'SELECT literal, onyomi, kunyomi FROM kanji WHERE literal IN (SELECT value FROM json_each(?))',
    JSON.stringify(literals),
  );
  const readings = new Map<string, KanjiReadings>(
    kanjiRows.map((row) => [row.literal, { onyomi: JSON.parse(row.onyomi), kunyomi: JSON.parse(row.kunyomi) }]),
  );
  // The word classes each reading belongs to in the pool, to prefer distractors of the answer's class.
  const classesByReading = new Map<string, Set<string | null>>();
  for (const w of pool) classesByReading.set(w.reading, (classesByReading.get(w.reading) ?? new Set()).add(w.conjugation));
  const otherReadings = [...classesByReading.keys()];
  // Every class the pool has for a reading takes the same linker (な, の) as this word.
  const sharesLinker = (reading: string, linker: string) => [...(classesByReading.get(reading) ?? [])].every((c) => adjectiveLinker(c) === linker);

  return chosen.map(({ word, level }) => {
    // Another reading of the same spelling is a right answer too, so it is never offered as a wrong one.
    const alsoRight = sameSpelling.get(word.word) ?? new Set<string>();
    const alternatives = shuffle(alternativeReadings(word.furigana, readings, word.reading)).filter((r) => !alsoRight.has(r));
    const sameClass = (r: string) => (classesByReading.get(r)?.has(word.conjugation) ? 0 : 1);
    const others = shuffle(otherReadings.filter((r) => r !== word.reading && !alsoRight.has(r))).sort(
      (a, b) => sameClass(a) - sameClass(b) || lengthGap(a, word.reading) - lengthGap(b, word.reading),
    );
    const built = level === 'hard' ? alternatives : level === 'normal' ? alternatives.slice(0, 1) : [];
    const choices = buildChoices(word.reading, built, others);
    // The choices are plain readings (the headword carries the な); they all get one only when every wrong one
    // is a な-adjective's (の-adjective's) reading too (another reading of this word, or one of the pool).
    const linker = adjectiveLinker(word.conjugation);
    const choicesNa =
      linker !== '' && choices.every((c) => c === word.reading || alternatives.includes(c) || sharesLinker(c, linker));
    return { word, choices, choicesNa, level };
  });
}

/**
 * Listening questions: a word of the source, spoken, among three other written words of it, the head of the pool
 * (missed words, then the weakest). By the item's level: on hard the others share a kanji or the first sound with
 * it; on normal they are similar in length; on easy any.
 */
export async function getListeningDrill(request: DrillRequest): Promise<ListeningItem[]> {
  return listeningItems(await getKanaDrillPool(request), request.count);
}

/** The listening questions of the first `count` words of a kana pool (`getListeningDrill`). */
function listeningItems(entries: readonly KanaEntry[], count: number): ListeningItem[] {
  const pool = entries.map((entry) => entry.word);
  if (pool.length < LISTENING_CHOICES) return [];
  const chosen = entries.slice(0, count);
  return chosen.map(({ word, level }) => {
    const kanji = new Set(extractKanji(word.word));
    const similarity = (other: Word) =>
      level === 'easy'
        ? 0
        : (level === 'hard' && extractKanji(other.word).some((k) => kanji.has(k)) ? -2 : 0) +
          (level === 'hard' && other.reading[0] === word.reading[0] ? -1 : 0) +
          lengthGap(other.reading, word.reading);
    // Homophones (same reading) or homographs (same spelling, e.g. 本 ほん / もと) would make the
    // question unanswerable, so every choice has its own reading and spelling.
    const readingsSeen = new Set([word.reading]);
    const spellingsSeen = new Set([word.word]);
    const others = shuffle(pool)
      .sort((a, b) => similarity(a) - similarity(b))
      .filter((w) => {
        if (readingsSeen.has(w.reading) || spellingsSeen.has(w.word)) return false;
        readingsSeen.add(w.reading);
        spellingsSeen.add(w.word);
        return true;
      });
    const byId = new Map([word, ...others].map((w) => [String(w.id), w]));
    const ids = buildChoices(String(word.id), [], others.map((w) => String(w.id)));
    return { word, choices: ids.flatMap((id) => byId.get(id) ?? []), level };
  });
}

/** The compound drill's words (`chosen`, in the pool's order) with the dictionary kanji each is written with. */
interface CompoundPick {
  chosen: PoolRow[];
  links: { word_id: number; kanji_id: number; literal: string }[];
  literalsByWord: Map<number, Set<string>>;
}

/** The compound drill's first `request.count` words. */
async function pickCompounds(request: DrillRequest): Promise<CompoundPick> {
  const candidates = await getWordPool(request, 2, true);
  if (candidates.length === 0) return { chosen: [], links: [], literalsByWord: new Map() };
  const links = await getDatabase().getAllAsync<{ word_id: number; kanji_id: number; literal: string }>(
    `SELECT wk.word_id, wk.kanji_id, k.literal
       FROM word_kanji wk JOIN kanji k ON k.id = wk.kanji_id
      WHERE wk.word_id IN (SELECT value FROM json_each(?))`,
    JSON.stringify(candidates.map((w) => w.id)),
  );
  const literalsByWord = new Map<number, Set<string>>();
  for (const link of links) {
    const set = literalsByWord.get(link.word_id) ?? new Set<string>();
    set.add(link.literal);
    literalsByWord.set(link.word_id, set);
  }
  // Skip words that also contain a kanji outside the dictionary: it could not be drawn.
  const chosen = candidates
    .filter((w) => compoundSteps(w.word, literalsByWord.get(w.id) ?? new Set()) !== null)
    .slice(0, request.count);
  return { chosen, links, literalsByWord };
}

/**
 * Words of two or more kanji, all of which the learner has started writing, for the compound drill: the source's,
 * the head of the pool (missed words, then the weakest). The clue follows the word's weakest kanji's box (`level`).
 */
export async function getCompoundDrill(request: DrillRequest): Promise<CompoundItem[]> {
  return compoundItems(await pickCompounds(request));
}

/** The compound questions of picked words (`pickCompounds`). */
async function compoundItems({ chosen, links, literalsByWord }: CompoundPick): Promise<CompoundItem[]> {
  if (chosen.length === 0) return [];
  const chosenIds = new Set(chosen.map((w) => w.id));
  const kanjiIds = [...new Set(links.filter((l) => chosenIds.has(l.word_id)).map((l) => l.kanji_id))];
  const kanji = (await getKanjiRows(kanjiIds)).map(toKanji);
  const byLiteral = new Map(kanji.map((k) => [k.literal, k]));

  return chosen.map((row) => ({
    word: toWord(row),
    kanji: [...(literalsByWord.get(row.id) ?? [])].flatMap((literal) => byLiteral.get(literal) ?? []),
    level: levelForBox(row.weakest_box),
  }));
}

/** Sentences considered per cloze question, and how many of the best the question is picked from at random. */
const CLOZE_CANDIDATES = 24;
const CLOZE_BEST = 10;

/**
 * The sentence for a cloze question about `word` with `literal` hidden (docs/example-sentences.md 5): a line the
 * learner saved for the word when the word is really in it (`savedLinesOf`) with that kanji, else one of the word's stored sentences that holds the
 * kanji in its surface, is short enough and has only allowed kanji, ranked by the shared rule (the length band, the
 * fewest unknown words and unstarted kanji, quality) and picked at random among the best ten.
 */
async function chooseClozeSentence(
  word: Word,
  literal: string,
  maxLength: number,
  allowedKanji: ReadonlySet<string> | null,
): Promise<{ japanese: string; english: string; surface: string; englishAi?: boolean } | null> {
  const allowed = (text: string) => !allowedKanji || extractKanji(text).every((k) => allowedKanji.has(k));
  const held = (await savedLinesOf(word.id)).find(
    ({ line, says, piece }) =>
      says === 'says' &&
      line.text.length <= maxLength &&
      (piece?.text ?? word.word).includes(literal) &&
      line.text.includes(piece?.text ?? word.word) &&
      !/[[\]]/.test(line.text) &&
      allowed(line.text),
  );
  if (held) {
    const { line: saved, piece } = held;
    return { japanese: saved.text, english: saved.translation, surface: piece?.text ?? word.word, englishAi: isAiTranslation(saved.translationBy) };
  }

  const rows = await getDatabase().getAllAsync<ExampleSentence>(
    `SELECT s.id, s.japanese, s.english, s.quality, sw.surface
       FROM sentence_words sw JOIN sentences s ON s.id = sw.sentence_id
      WHERE sw.word_id = ? AND length(s.japanese) <= ? AND instr(sw.surface, ?) > 0 AND ${notAiSql('s')}
      ORDER BY (length(s.japanese) BETWEEN ? AND ?) DESC, s.quality DESC, abs(length(s.japanese) - ?), s.id
      LIMIT ?`,
    word.id,
    maxLength,
    literal,
    EXAMPLE_BAND.min,
    Math.min(EXAMPLE_BAND.max, maxLength),
    EXAMPLE_BAND.target,
    CLOZE_CANDIDATES,
  );
  const readable = rows.filter((row) => allowed(row.japanese));
  if (readable.length === 0) return null;
  const { ranked } = await rankSentences(readable, { wordId: word.id, bandMax: Math.min(EXAMPLE_BAND.max, maxLength) });
  const [pick] = shuffle(ranked.slice(0, CLOZE_BEST));
  return pick ? pick.sentence : null;
}

/** Those of the spellings that the dictionary has for a word read so. */
async function spellingsOf(reading: string, spellings: readonly string[]): Promise<Set<string>> {
  const list = JSON.stringify(spellings);
  const rows = await getDatabase().getAllAsync<{ spelling: string }>(
    `SELECT word AS spelling FROM words WHERE word IN (SELECT value FROM json_each(?)) AND reading = ?
     UNION SELECT f.form FROM word_forms f JOIN words w ON w.id = f.word_id WHERE f.form IN (SELECT value FROM json_each(?)) AND w.reading = ?`,
    list,
    reading,
    list,
    reading,
  );
  return new Set(rows.map((row) => row.spelling));
}

/** A cloze question's word and hidden kanji, with that kanji's writing box. */
interface ClozePair {
  word_id: number;
  kanji_id: number;
  box: number;
}

/**
 * The cloze drill's (word, hidden kanji) pairs, each word and each kanji at most once, in order: the preferred
 * (missed) words, then the hidden kanji's weakness (for My words and lists the word's own card first). The hidden
 * kanji is always one the learner has started. Started kanji give common words of the pool's steps (relaxed only when
 * too few); My words and lists any of their words of two characters or more.
 */
async function pickClozePairs(request: DrillRequest): Promise<ClozePair[]> {
  const { source } = request;
  const own = isOwnSource(source);
  let pairs: ClozePair[] = [];
  for (const step of own ? [null] : POOL_STEPS) {
    pairs = await getDatabase().getAllAsync<ClozePair>(
      `SELECT wk.word_id, wk.kanji_id, wp.box
         FROM word_kanji wk
         JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
         JOIN words w ON w.id = wk.word_id
         ${own ? OWN_CARD_JOIN : ''}
        WHERE length(w.word) BETWEEN 2 AND ? AND w.id NOT IN (SELECT value FROM json_each(?))
          AND ${step ? poolFilterSql(step) : sourceWordsSql(source, 'w.id')}
        ORDER BY ${preferSql('w.id')}, ${own ? OWN_CARD_ORDER : ''}${poolOrderSql('wp.box', 'wp.stability', trickySql('wk.kanji_id'))}
        LIMIT ?`,
      WORD_POOL.maxLength,
      JSON.stringify(request.exclude ?? []),
      JSON.stringify(request.prefer ?? []),
      WORD_POOL.size,
    );
    if (pairs.length >= MIN_POOL) break;
  }

  const usedWords = new Set<number>();
  const usedKanji = new Set<number>();
  const picked: ClozePair[] = [];
  for (const pair of pairs) {
    if (picked.length >= request.count) break;
    if (usedWords.has(pair.word_id) || usedKanji.has(pair.kanji_id)) continue;
    usedWords.add(pair.word_id);
    usedKanji.add(pair.kanji_id);
    picked.push(pair);
  }
  return picked;
}

/**
 * Cloze questions: a word of the source containing a kanji the learner has started, with that kanji hidden (in an
 * example sentence when a simple enough one exists). Each kanji and each word appears at most once. By the hidden
 * kanji's box (`level`): lookalike choices and any sentence on hard, one lookalike on normal, different-looking kanji
 * the learner has started and short sentences of started kanji on easy.
 */
export async function getClozeDrill(request: DrillRequest): Promise<ClozeItem[]> {
  return clozeItems(await pickClozePairs(request));
}

/** The cloze questions of picked (word, kanji) pairs (`pickClozePairs`). */
async function clozeItems(picked: readonly ClozePair[]): Promise<ClozeItem[]> {
  const db = getDatabase();
  if (picked.length === 0) return [];

  const [wordRows, targetRows] = await Promise.all([
    db.getAllAsync<WordRow>(
      'SELECT * FROM words WHERE id IN (SELECT value FROM json_each(?))',
      JSON.stringify(picked.map((p) => p.word_id)),
    ),
    getKanjiRows(picked.map((p) => p.kanji_id)),
  ]);
  const words = new Map(wordRows.map((row) => [row.id, toWord(row)]));
  const targets = new Map(targetRows.map((row) => [row.id, toKanji(row)]));

  const lookalikeIds = [...new Set([...targets.values()].flatMap((k) => k.lookalikeIds))];
  const lookalikeLiterals = new Map(
    (
      await db.getAllAsync<{ id: number; literal: string }>(
        'SELECT id, literal FROM kanji WHERE id IN (SELECT value FROM json_each(?))',
        JSON.stringify(lookalikeIds),
      )
    ).map((row) => [row.id, row.literal]),
  );

  // Kanji a sentence may contain, per level (null = any): the started ones, or those and N5 / N4 kanji.
  const allowedRows = await db.getAllAsync<{ literal: string; started: number }>(
    `SELECT k.literal, wp.kanji_id IS NOT NULL AS started FROM ${KANJI_WITH_PROGRESS}
      WHERE wp.kanji_id IS NOT NULL OR k.jlpt >= 4`,
  );
  const allowedBy = {
    started: new Set(allowedRows.filter((row) => row.started).map((row) => row.literal)),
    'started-or-n4': new Set(allowedRows.map((row) => row.literal)),
    any: null,
  };

  const items: ClozeItem[] = [];
  for (const pair of picked) {
    const word = words.get(pair.word_id);
    const target = targets.get(pair.kanji_id);
    if (!word || !target) continue;
    const level = levelForBox(pair.box);
    const allLookalikes = target.lookalikeIds.flatMap((id) => lookalikeLiterals.get(id) ?? []);
    const lookalikes = level === 'hard' ? allLookalikes : level === 'normal' ? allLookalikes.slice(0, 1) : [];
    // Hard fills up with similar kanji (same radical, same level); easier levels with kanji that look
    // different (another radical, not a lookalike), preferring ones the learner has started.
    const fillers =
      level === 'hard'
        ? await db.getAllAsync<{ literal: string }>(
            `SELECT literal FROM kanji
              WHERE id <> ?
              ORDER BY (radical = ?) DESC, (jlpt IS ?) DESC, random()
              LIMIT 12`,
            target.id,
            target.radical,
            target.jlpt,
          )
        : await db.getAllAsync<{ literal: string }>(
            `SELECT k.literal FROM ${KANJI_WITH_PROGRESS}
              WHERE k.id <> ? AND k.radical <> ? AND k.id NOT IN (SELECT value FROM json_each(?))
              ORDER BY (wp.kanji_id IS NOT NULL) DESC, (k.jlpt IS ?) DESC, random()
              LIMIT 12`,
            target.id,
            target.radical,
            JSON.stringify(target.lookalikeIds),
            target.jlpt,
          );
    // 充分 is 十分 as well: a kanji that spells the same word another way is no wrong answer
    const options = [...lookalikes, ...fillers.map((f) => f.literal)];
    const alsoRight = await spellingsOf(word.reading, options.map((o) => word.word.split(target.literal).join(o)));
    const wrong = (option: string): boolean => !alsoRight.has(word.word.split(target.literal).join(option));
    const rule = SENTENCES[level];
    const sentence = await chooseClozeSentence(word, target.literal, rule.maxLength, allowedBy[rule.kanji]);
    const masked = sentence ? maskInSentence(sentence.japanese, sentence.surface, target.literal) : null;
    items.push({
      word,
      target,
      sentence: masked && sentence ? { masked, english: sentence.english, englishAi: sentence.englishAi === true } : null,
      choices: buildChoices(target.literal, lookalikes.filter(wrong), fillers.map((f) => f.literal).filter(wrong)),
      level,
    });
  }
  return items;
}

/** Each fetched format's pool (`getPracticePools`). */
export interface PracticePools {
  flashcards?: Flashcard[];
  produce?: Flashcard[];
  reading?: KanaEntry[];
  listening?: KanaEntry[];
  cloze?: ClozePair[];
  compounds?: CompoundPick;
}

/**
 * What each chosen format can ask, at most PRACTICE_COUNT_MAX of each, in the order a session takes them: the practice
 * queues' cards and the drills' picks (missed words first when `request.prefer` says so), without building questions
 * or looking up sentences. Formats not in `formats` are not fetched. `session`: the flashcards weakest first (the
 * session's order; the counts are the same either way) and Readings and Listening each from a pool of its own, as
 * their own drills would draw them; else one pool serves both.
 */
export async function getPracticePools(
  request: Omit<DrillRequest, 'count'>,
  formats: readonly PracticeFormat[],
  now: Date = new Date(),
  { session = false }: { session?: boolean } = {},
): Promise<PracticePools> {
  const full: DrillRequest = { ...request, count: PRACTICE_COUNT_MAX };
  const has = (format: PracticeFormat) => formats.includes(format);
  const none = <T>(): Promise<T | undefined> => Promise.resolve(undefined);
  const sharedKana = !session && has('reading') && has('listening') ? getKanaDrillPool(full) : null;
  const kana = (format: 'reading' | 'listening') => (has(format) ? (sharedKana ?? getKanaDrillPool(full)) : none<KanaEntry[]>());
  const [flashcards, produce, reading, listening, cloze, compounds] = await Promise.all([
    has('flashcards')
      ? getFlashcardPracticeQueue([], PRACTICE_COUNT_MAX, now, 'main', { scope: request.source, ...(session ? { weakest: true } : {}) })
      : none<Flashcard[]>(),
    has('produce') ? getProductionPracticeQueue([], PRACTICE_COUNT_MAX, now, 'all', { scope: request.source }) : none<Flashcard[]>(),
    kana('reading'),
    kana('listening'),
    has('cloze') ? pickClozePairs(full) : none<ClozePair[]>(),
    has('compounds') ? pickCompounds(full) : none<CompoundPick>(),
  ]);
  const pools: PracticePools = { flashcards, produce, reading, listening, cloze, compounds };
  // Only the fetched formats, so pools of different formats can be put together.
  return Object.fromEntries(Object.entries(pools).filter(([, pool]) => pool !== undefined));
}

/** How many items each format of `pools` has ready, each at most PRACTICE_COUNT_MAX (0 for a format not fetched). */
export function practiceReadyOf(pools: PracticePools): PracticeReady {
  const capped = (n = 0) => Math.min(n, PRACTICE_COUNT_MAX);
  const listening = pools.listening?.length ?? 0;
  return {
    flashcards: capped(pools.flashcards?.length),
    produce: capped(pools.produce?.length),
    reading: capped(pools.reading?.length),
    listening: listening >= LISTENING_CHOICES ? capped(listening) : 0,
    cloze: capped(pools.cloze?.length),
    compounds: capped(pools.compounds?.chosen.length),
  };
}

/** A format's first `count` items, built from its pool (`getPracticePools`); none when the format was not fetched. */
export async function practiceItemsOf<F extends PracticeFormat>(
  pools: PracticePools,
  format: F,
  count: number,
): Promise<PracticeItemsOf[F]> {
  const items: { [K in PracticeFormat]: () => Promise<PracticeItemsOf[K]> } = {
    flashcards: async () => (pools.flashcards ?? []).slice(0, count),
    produce: async () => (pools.produce ?? []).slice(0, count),
    reading: async () => (pools.reading ? readingItems(pools.reading, count) : []),
    listening: async () => (pools.listening ? listeningItems(pools.listening, count) : []),
    cloze: async () => (pools.cloze ? clozeItems(pools.cloze.slice(0, count)) : []),
    compounds: async () =>
      pools.compounds ? compoundItems({ ...pools.compounds, chosen: pools.compounds.chosen.slice(0, count) }) : [],
  };
  return items[format]() as Promise<PracticeItemsOf[F]>;
}

/** What each format's items are. */
export interface PracticeItemsOf {
  flashcards: Flashcard[];
  produce: Flashcard[];
  reading: ReadingItem[];
  listening: ListeningItem[];
  cloze: ClozeItem[];
  compounds: CompoundItem[];
}

/**
 * How many items each format has ready for a source (docs/practice.md 3.3), each at most PRACTICE_COUNT_MAX: the
 * practice queues' cards and the drills' picks, without building questions or looking up sentences. A Fill the gap
 * item without a sentence is still an item, so the counts never promise more than a session can ask.
 */
export async function getPracticeReady(source: PracticeSource, now: Date = new Date()): Promise<PracticeReady> {
  return practiceReadyOf(await getPracticePools({ source }, PRACTICE_FORMATS, now));
}
