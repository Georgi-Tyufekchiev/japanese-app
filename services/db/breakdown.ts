import type { FuriganaSegment, LeitnerStatus, Word, WordRow } from '@/types/kanji';
import { isLeitnerBox } from '@/types/kanji';
import { GRAMMAR } from '@/utils/grammar';
import { commonName } from '@/utils/commonNames';
import { baseGloss, englishForm } from '@/utils/formEnglish';
import { katakanaToHiragana } from '@/utils/kana';
import { applyReadingHints, extractBracketReadings } from '@/utils/readingHints';
import { parsePhrases, phrasesForPieces, type SentencePhrase, type StructureWeights } from '@/utils/parse/dependency';
import type { Morpheme } from '@/utils/parse/lattice';
import { breakDownSentence, breakdownTerms, type HybridWeights, type LookupCache, type Piece } from '@/utils/sentence';
import { settleWords } from '@/utils/wordContext';

import { BREAKDOWN_HISTORY_LIMIT } from './backupFormat';
import { getDatabase } from './connection';
import { lookupNames } from './names';
import { recordDeletion } from './tombstones';
import { runInTransactionAsync } from './transaction';
import { toWord } from './queries';
import { SET_PHRASE_PIECES, withSetPhrases, type PhrasedLine } from './setPhrases';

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
  /**
   * The phrases and which phrase each depends on (utils/parse/dependency.ts), when the morphological analysis and its
   * parser weights are there (Onigi Reader only); absent otherwise.
   */
  phrases?: SentencePhrase[];
  /** Noun + particle + verb that the dictionary has as one expression (気になる, 手に入れる); absent when there are none. */
  setPhrases?: FoundSetPhrase[];
}

export interface FoundSetPhrase {
  /** Indexes into `pieces`, both inside the phrase: the noun and the verb. */
  start: number;
  end: number;
  /** The expression's word id, and its dictionary spelling. */
  id: number;
  text: string;
  /** The reading of `text`, and `text` cut into segments with their furigana. */
  reading: string;
  furigana: FuriganaSegment[];
  /** Its first meaning, in the form the verb is in (気にしないで: "don't mind"). */
  meaning: string;
}

export interface HistoryEntry {
  id: number;
  text: string;
  viewedAt: string;
}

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

const KANJI = /[\p{Script=Han}々〆]/u;

/**
 * Whether `form` is the word's spelling with some of its kanji written in their kana (見いだす for 見出す), keeping one.
 * Only kanji read with two kana or more: one kana is too often a particle (思いで is mostly 思い + で, not 思い出).
 */
export function kanaMixedIn(form: string, word: Pick<Word, 'word' | 'furigana'>): boolean {
  if (form === word.word || !KANJI.test(form) || word.furigana.length === 0) return false;
  // Positions in `form` reachable after each segment, written as itself or as its reading.
  let reached = new Set([0]);
  for (const segment of word.furigana) {
    const next = new Set<number>();
    for (const at of reached) {
      const kana = segment.reading && Array.from(segment.reading).length >= 2 ? [segment.reading] : [];
      for (const written of [segment.text, ...kana]) {
        if (form.startsWith(written, at)) next.add(at + written.length);
      }
    }
    reached = next;
  }
  return reached.has(form.length);
}

/**
 * Kanji with kana between them (想い出 おもいで): each run of kanji reads what stands between the kana of the reading. Where that
 * can be done in two ways, or not at all, the whole reading goes over the whole: a kanji is never left without one.
 */
function readAround(text: string, reading: string): FuriganaSegment[] {
  const runs = text.match(/[^\u3041-\u30ff]+|[\u3041-\u30ff]+/g) ?? [text];
  const kanji = runs.map((run) => !/^[\u3041-\u30ff]/.test(run));
  if (runs.length === 1) return [{ text, reading }];
  const kana = katakanaToHiragana(reading);
  const read = (lazy: boolean) => new RegExp(`^${runs.map((run, n) => (kanji[n] ? `(.+${lazy ? '?' : ''})` : katakanaToHiragana(run))).join('')}$`).exec(kana)?.slice(1).join('|');
  const parts = read(true);
  if (parts === undefined || parts !== read(false)) return [{ text, reading }];
  const readings = parts.split('|');
  return runs.map((run, n) => (kanji[n] ? { text: run, reading: readings.shift() } : { text: run }));
}

/**
 * Furigana for another spelling of a word (嘘 for うそ, 行なう for 行う): the reading over the kanji, found by
 * setting aside the kana the spelling and the reading share at either end. No reading when they don't line up.
 */
export function spellingFurigana(spelling: string, reading: string): FuriganaSegment[] {
  const chars = Array.from(spelling);
  const kana = Array.from(reading);
  const same = (a: string, b: string) => katakanaToHiragana(a) === katakanaToHiragana(b);
  let head = 0;
  while (head < chars.length && head < kana.length && same(chars[head], kana[head])) head += 1;
  let tail = 0;
  while (
    tail < chars.length - head &&
    tail < kana.length - head &&
    same(chars[chars.length - 1 - tail], kana[kana.length - 1 - tail])
  ) {
    tail += 1;
  }
  const middle = chars.slice(head, chars.length - tail);
  const middleReading = kana.slice(head, kana.length - tail).join('');
  if (middle.length === 0 || !middleReading) return [{ text: spelling }];
  const segments: FuriganaSegment[] = [];
  if (head > 0) segments.push({ text: chars.slice(0, head).join('') });
  segments.push(...readAround(middle.join(''), middleReading));
  if (tail > 0) segments.push({ text: chars.slice(chars.length - tail).join('') });
  return segments;
}

/** Breaks a sentence into words (with furigana and undone conjugations), grammar pieces and unknown parts. */
export async function breakDownText(text: string): Promise<SentenceBreakdown> {
  const [breakdown] = await breakDownTexts([text]);
  return breakdown;
}

/** Morphological evidence for the split (docs/breakdown.md 6.5). Nothing in the apps passes it yet. */
export interface BreakdownOptions {
  analyse?: (text: string) => Morpheme[];
  /** Fetches what analysing these texts needs (services/db/morph.ts), or null when there is no dictionary for it. */
  prepareAnalysis?: (texts: readonly string[]) => Promise<((text: string) => Morpheme[]) | null>;
  weights?: Partial<HybridWeights>;
  /** The phrase parser's weights, or how to get them; without them there is no structure. */
  structure?: StructureWeights | null;
  prepareStructure?: () => Promise<StructureWeights | null>;
}

let defaultAnalysis: BreakdownOptions['prepareAnalysis'] | null = null;
let defaultStructure: BreakdownOptions['prepareStructure'] | null = null;
/** Bumped whenever the default analysis changes: corpus breakdowns made before it are made again (`breakDownCorpus`). */
let analysisGeneration = 0;

/**
 * Morphological analysis for every breakdown that does not pass its own: Onigi Reader sets it once its database is
 * ready (services/db/morph.ts); KanjiApp never does, so the phone's breakdown is the plain one. docs/breakdown.md 6.4.
 */
export function setDefaultAnalysis(
  prepare: BreakdownOptions['prepareAnalysis'] | null,
  prepareStructure: BreakdownOptions['prepareStructure'] | null = null,
): void {
  defaultAnalysis = prepare;
  defaultStructure = prepareStructure;
  analysisGeneration += 1;
}

/** Whether breakdowns carry the morphological analysis (so pieces have a part of speech and particle roles). */
export const hasDefaultAnalysis = (): boolean => defaultAnalysis !== null;

/** The set phrases as data, and on the noun and verb pieces so that the sentence card can name them. */
function markSetPhrases({ pieces, phrases }: PhrasedLine): { pieces: Piece[]; found: FoundSetPhrase[] } {
  const marked = [...pieces];
  // 見に行く: a verb's stem before に is a purpose, not the noun of an idiom.
  const named = phrases.filter(({ first }) => {
    const noun = marked[first];
    return noun.kind === 'word' && noun.match.steps.length === 0;
  });
  const found = named.map(({ first, word, steps }) => {
    const end = first + SET_PHRASE_PIECES - 1;
    const gloss = word.senses[0]?.glosses[0] ?? word.meaning;
    // A て-form at the end says nothing of the idiom (気をつけてね: "be careful", not "is careful and …").
    const said = steps[steps.length - 1] === 'て-form' ? steps.slice(0, -1) : steps;
    const meaning = (said.length > 0 ? englishForm(gloss, said, true, word.word) : null) ?? baseGloss(gloss, true);
    for (const i of [first, end]) {
      const piece = marked[i];
      if (piece.kind === 'word') marked[i] = { ...piece, idiom: meaning };
    }
    return { start: first, end, id: word.id, text: word.word, reading: word.reading, furigana: word.furigana, meaning };
  });
  return { pieces: marked, found };
}

/** Several sentences at once, with one dictionary query for all of them. */
export async function breakDownTexts(texts: readonly string[], options: BreakdownOptions = {}): Promise<SentenceBreakdown[]> {
  const db = getDatabase();
  // Readings given in brackets (運命[さだめ]) leave the text and come back as hints on the pieces.
  const parsed = texts.map((t) => extractBracketReadings(t.normalize('NFC')));
  const cleaned = parsed.map((p) => p.text);
  // What the dictionary is asked about each stretch of text is worked out once, for the fetch and for the breakdowns below.
  const lookupCache: LookupCache = new Map();
  const termList = [...new Set(cleaned.flatMap((text) => breakdownTerms(text, lookupCache)))];
  const terms = JSON.stringify(termList);
  const literals = JSON.stringify([...new Set(cleaned.flatMap((t) => Array.from(t)))]);
  const [rows, kanjiRows, names] = await Promise.all([
    // Less common words come too: the breakdown only lets them stand in for text that common words can't
    // explain (utils/sentence.ts). word_forms adds every other spelling and reading of an entry (嘘 for うそ,
    // ダメ for 駄目, ゆく for 行く).
    db.getAllAsync<WordRow & { form: string | null }>(
      `SELECT *, NULL AS form FROM words
        WHERE word IN (SELECT value FROM json_each(?)) OR reading IN (SELECT value FROM json_each(?))
       UNION ALL
       SELECT w.*, f.form AS form FROM word_forms f JOIN words w ON w.id = f.word_id
        WHERE f.form IN (SELECT value FROM json_each(?)) AND f.form <> w.word AND f.form <> w.reading`,
      terms,
      terms,
      terms,
    ),
    db.getAllAsync<{ literal: string; meanings: string; onyomi: string; kunyomi: string; box: number | null }>(
      `SELECT k.literal, k.meanings, k.onyomi, k.kunyomi, wp.box
         FROM kanji k LEFT JOIN writing_progress wp ON wp.kanji_id = k.id
        WHERE k.literal IN (SELECT value FROM json_each(?))`,
      literals,
    ),
    // People's names, when a names database is attached (Onigi Reader): none otherwise.
    lookupNames(db, termList),
  ]);

  // Which of these words and grammar pieces the corpus puts next to each other (context for the split).
  const keys = JSON.stringify([...new Set(rows.map((r) => String(r.id)))].concat(GRAMMAR.map((g) => `g:${g.text}`)));
  const pairRows = await db.getAllAsync<{ prev: string; next: string; pmi: number }>(
    `SELECT prev, next, pmi FROM word_bigrams
      WHERE prev IN (SELECT value FROM json_each(?)) AND next IN (SELECT value FROM json_each(?))`,
    keys,
    keys,
  );
  const pairs = new Map(pairRows.map((r) => [`${r.prev} ${r.next}`, r.pmi]));

  const byTerm = new Map<string, Word[]>();
  const file = (key: string, word: Word) => {
    // 何時 and 何時まで are なんじ: いつ is not written so today, whatever old spellings the dictionary has
    if (/^何時(?:まで)?$/.test(key) && word.reading.startsWith('いつ')) return;
    byTerm.set(key, [...(byTerm.get(key) ?? []), word]);
  };
  for (const row of rows) {
    const word = toWord(row);
    if (row.form === null) {
      for (const key of new Set([word.word, word.reading])) file(key, word);
    } else if (/^[ぁ-ゖー]+$/.test(row.form)) {
      // Another reading (ゆく for 行く): matched as a reading, like the main one.
      file(row.form, word);
    } else {
      // Another spelling (嘘, ダメ): matched as written, shown as written. It counts as less common, so it only
      // explains text the main spellings can't: 彼の is far more often 彼 + の than あの. The main spelling with some
      // kanji written in kana (見いだす for 見出す) is the same word as written and keeps its standing.
      const common = kanaMixedIn(row.form, word) ? word.common : false;
      file(row.form, { ...word, word: row.form, furigana: spellingFurigana(row.form, word.reading), common });
    }
  }
  const analyse = options.analyse ?? (await (options.prepareAnalysis ?? defaultAnalysis)?.(cleaned)) ?? null;
  const structure = analyse ? (options.structure ?? (await (options.prepareStructure ?? defaultStructure)?.()) ?? null) : null;
  const guesses = new Map(kanjiRows.map((k) => [k.literal, guessFrom(k.kunyomi, k.onyomi)]));
  const allKanji = new Map(
    kanjiRows.map((k) => [
      k.literal,
      { literal: k.literal, meaning: firstString(k.meanings) ?? '', box: isLeitnerBox(k.box) ? k.box : null },
    ]),
  );
  const broken = cleaned.map((text, at) => {
    const morphemes = analyse ? analyse(text) : null;
    const cut = breakDownSentence(
      text,
      (term) => byTerm.get(term) ?? [],
      (kanji) => guesses.get(kanji) ?? null,
      (prev, next) => pairs.get(`${prev} ${next}`) ?? 0,
      morphemes && analyse ? { morphemes, weights: options.weights, analyse } : undefined,
      (term) => names.get(term) ?? commonName(term),
      lookupCache,
    );
    return { text, at, morphemes, pieces: settleWords(cut) };
  });
  const phrased = await withSetPhrases(broken.map((b) => b.pieces), rows);
  return broken.map(({ text, at, morphemes }, n) => {
    const { pieces, found } = markSetPhrases(phrased[n]);
    const kanji: Record<string, BreakdownKanji> = {};
    for (const ch of Array.from(text)) {
      const found = allKanji.get(ch);
      if (found) kanji[ch] = found;
    }
    const phrases = morphemes && structure ? phrasesForPieces(parsePhrases(morphemes, structure), pieces) : undefined;
    return applyReadingHints({ text, pieces, kanji, ...(phrases ? { phrases } : {}), ...(found.length > 0 ? { setPhrases: found } : {}) }, parsed[at].hints);
  });
}

/** How many corpus breakdowns a database keeps (`breakDownCorpus`): the lines of a few hundred word and pattern pages. */
export const CORPUS_BREAKDOWNS_KEPT = 2000;

interface CorpusBreakdowns {
  generation: number;
  /** By sentence id, the least recently used first. */
  byId: Map<number, { japanese: string; breakdown: SentenceBreakdown }>;
}

/**
 * Corpus sentences broken down, per database: their pieces depend on the dictionary (and the default analysis) alone,
 * so a word page, a card back or a pattern page seen again breaks nothing down again. Keyed by the database object,
 * as Onigi Reader's pages and the tests each have their own (and their own dictionary); a new one is a new cache.
 */
const corpusBreakdowns = new WeakMap<object, CorpusBreakdowns>();

/** Forgets the corpus breakdowns kept for the current database (the statement budget measures the cold path). */
export function clearCorpusBreakdowns(): void {
  corpusBreakdowns.delete(getDatabase());
}

/**
 * Corpus sentences (`sentences` rows: an id and its text) broken down, as `breakDownTexts` does, with the breakdowns
 * of sentences seen before kept per database (at most CORPUS_BREAKDOWNS_KEPT, the least recently used go first).
 * The one part that is the learner's, `kanji[].box`, is read again for the kept ones (one statement), unless
 * `kanjiBoxes` is false: then the boxes of kept breakdowns may be old, for callers that use only the pieces.
 * Returned breakdowns are shared with the cache: never change them.
 */
export async function breakDownCorpus(
  sentences: readonly { id: number; japanese: string }[],
  { kanjiBoxes = true }: { kanjiBoxes?: boolean } = {},
): Promise<SentenceBreakdown[]> {
  const db = getDatabase();
  let kept = corpusBreakdowns.get(db);
  if (!kept || kept.generation !== analysisGeneration) {
    kept = { generation: analysisGeneration, byId: new Map() };
    corpusBreakdowns.set(db, kept);
  }
  const { byId } = kept;
  const found = sentences.map((s) => {
    const entry = byId.get(s.id);
    if (!entry || entry.japanese !== s.japanese) return null;
    // Most recently used last.
    byId.delete(s.id);
    byId.set(s.id, entry);
    return entry.breakdown;
  });
  const missing = [...new Set(sentences.filter((_, i) => !found[i]).map((s) => s.japanese))];
  const made = new Map<string, SentenceBreakdown>();
  if (missing.length > 0) (await breakDownTexts(missing)).forEach((breakdown, i) => made.set(missing[i], breakdown));
  sentences.forEach((s, i) => {
    if (found[i]) return;
    byId.delete(s.id);
    byId.set(s.id, { japanese: s.japanese, breakdown: made.get(s.japanese) as SentenceBreakdown });
  });
  while (byId.size > CORPUS_BREAKDOWNS_KEPT) byId.delete(byId.keys().next().value as number);

  let boxes: Map<string, LeitnerStatus> | null = null;
  const literals = [...new Set(found.flatMap((b) => (b ? Object.keys(b.kanji) : [])))];
  if (kanjiBoxes && literals.length > 0) {
    const rows = await db.getAllAsync<{ literal: string; box: number | null }>(
      `SELECT k.literal, wp.box FROM kanji k JOIN writing_progress wp ON wp.kanji_id = k.id
        WHERE k.literal IN (SELECT value FROM json_each(?))`,
      JSON.stringify(literals),
    );
    boxes = new Map(rows.map((row) => [row.literal, isLeitnerBox(row.box) ? row.box : null]));
  }
  return sentences.map((s, i) => {
    const old = found[i];
    if (!old) return made.get(s.japanese) as SentenceBreakdown;
    if (!boxes) return old;
    const current = boxes;
    const kanji = Object.fromEntries(
      Object.entries(old.kanji).map(([ch, k]) => [ch, { ...k, box: current.get(ch) ?? null }]),
    );
    return { ...old, kanji };
  });
}

/** Remembers a broken-down sentence (moving it to the top if it is already there). */
export async function addToBreakdownHistory(text: string, at = new Date()): Promise<void> {
  const clean = text.normalize('NFC').trim();
  if (!clean) return;
  const now = at.toISOString();
  await runInTransactionAsync(getDatabase(), async (txn) => {
    await txn.runAsync(
      `INSERT INTO breakdown_history (text, created_at, viewed_at) VALUES (?, ?, ?)
       ON CONFLICT (text) DO UPDATE SET viewed_at = excluded.viewed_at`,
      clean,
      now,
      now,
    );
    // Keep the history short; the oldest entries go first.
    await txn.runAsync(
      `DELETE FROM breakdown_history
        WHERE id NOT IN (SELECT id FROM breakdown_history ORDER BY viewed_at DESC, id DESC LIMIT ?)`,
      BREAKDOWN_HISTORY_LIMIT,
    );
  });
}

export async function getBreakdownHistory(): Promise<HistoryEntry[]> {
  const rows = await getDatabase().getAllAsync<{ id: number; text: string; viewed_at: string }>(
    'SELECT id, text, viewed_at FROM breakdown_history ORDER BY viewed_at DESC, id DESC',
  );
  return rows.map((r) => ({ id: r.id, text: r.text, viewedAt: r.viewed_at }));
}

export async function deleteFromBreakdownHistory(id: number): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const row = await txn.getFirstAsync<{ text: string }>('SELECT text FROM breakdown_history WHERE id = ?', id);
    await txn.runAsync('DELETE FROM breakdown_history WHERE id = ?', id);
    if (row) await recordDeletion(txn, 'history', row.text);
  });
}
