import type { Word } from '@/types/kanji';
import { conjugate } from '@/utils/conjugation';
import { deinflect, matchesConjugation } from '@/utils/deinflect';
import { katakanaToHiragana } from '@/utils/kana';

/**
 * Words from a photo: the lines read from a screenshot of a lesson's word table (text recognition gives lines in
 * reading order, no cells) turned into dictionary words. A table's word cell is usually one word, with its reading
 * in brackets, next to it or on the next line, or written in kana with its kanji spelling in brackets
 * (おしえます [教えます]), often in the polite ます form; its translation (English, Bulgarian, any other script) is
 * skipped, and its example sentence is kept for the word. Pure: services/db/photoWords.ts looks the forms up and
 * breaks the longer lines down.
 */

/** One piece of the photo's text, in reading order; `line` is the index of the recognised line it came from. */
export type PhotoPiece =
  /**
   * A short Japanese cell: probably one word. `reading` when the cell gave one (食べる（たべる）, or the kana before a
   * bracketed spelling: おしえます [教えます]); `note` a bracket that is neither (かけます（電話を～）, ケータイ（でんわ）).
   */
  | { kind: 'cell'; text: string; reading: string | null; line: number; note?: string }
  /**
   * A Japanese sentence or phrase: an example, or a line to break down. `breaks`: where the photo had spaces in it
   * (offsets in `text`, which has none): a course writing kana sentences spaces its phrases (ほんを　あげました。).
   */
  | { kind: 'sentence'; text: string; line: number; breaks?: number[] }
  /** Text in another script (English, Bulgarian…): skipped, though it may be an example's translation. */
  | { kind: 'english'; text: string; line: number };

/** A cell longer than this (or with sentence punctuation) is a sentence, not a word. */
export const CELL_MAX_LENGTH = 8;

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆]/u;
const KANJI = /[\p{Script=Han}々〆]/u;
const KANA_ONLY = /^[ぁ-ゖァ-ヺー]+$/;
const KATAKANA = /[ァ-ヺ]/;
const SENTENCE_PUNCTUATION = /[。．！？!?、，]/;
const OPEN = '（(［[【〔「';
const CLOSE = '）)］]】〕」';
/** List numbers before a cell: "1.", "(2)", "３）", "①". */
const NUMBERING = /^(?:[(（]?[0-9０-９]+[).）．:：、]|[①-⑳])\s*/;
/** Marks around a word in a table: 〜さん, ～, ・, quotes. */
const EDGE_MARKS = /^[〜～~・･\-–—*※「『"']+|[〜～~・･\-–—*※」』"'。．]+$/g;
/** A bracket with a 〜 in it is a usage note (電話を～: the word is used as 電話をかける), never a spelling. */
const NOTE_MARK = /[〜～~]/;

const isKanaOnly = (text: string) => KANA_ONLY.test(text);

/** Whether a recognised line has any Japanese in it. */
export const hasJapanese = (text: string): boolean => JAPANESE.test(text);

/** The text inside a token that is one bracket group, or null: "（たべる）" -> "たべる", "[教えます]" -> "教えます". */
function bracketed(raw: string): string | null {
  const token = raw.replace(EDGE_MARKS, '');
  if (token.length < 3 || !OPEN.includes(token[0]) || !CLOSE.includes(token[token.length - 1])) return null;
  const inner = token.slice(1, -1).trim();
  return inner && !/[（(［[【〔）)］\]】〕]/.test(inner) ? inner : null;
}

/** Whether a bracket after a kana cell is its kanji spelling (おしえます [教えます]), not a note (でんわ, 電話を～). */
const isSpellingOf = (kana: string, inner: string) => isKanaOnly(kana) && KANJI.test(inner) && !NOTE_MARK.test(inner);

/**
 * A cell's word and its reading from brackets: 食べる（たべる） and 勉強する(べんきょうする) give the whole reading;
 * ruby-style 食[た]べる or 勉強（べんきょう）する give it kanji by kanji. A bracketed する or な is dropped
 * (勉強（する）, 静か（な）): the word is what comes before it. Kana before a bracketed kanji spelling is that
 * spelling's reading (おしえます[教えます]); any other bracket at the end is a note (かけます（電話を～）).
 */
export function parseCell(raw: string): { text: string; reading: string | null; note?: string } {
  const cell = raw.replace(EDGE_MARKS, '').trim();
  const groups = [...cell.matchAll(/[（(［[【〔]\s*([^）)］\]】〕]*?)\s*[）)］\]】〕]/g)];
  if (groups.length === 0) return { text: cell, reading: null };
  const last = groups[groups.length - 1];
  const inner = last[1];
  const atEnd = last.index + last[0].length === cell.length;
  if (groups.length === 1 && atEnd) {
    const before = cell.slice(0, last.index).trim();
    if (inner === 'する' || inner === 'な' || inner === 'の') return { text: before, reading: null };
    if (before && isKanaOnly(inner) && KANJI.test(before)) return { text: before, reading: inner };
    if (before && isSpellingOf(before, inner)) return { text: inner.replace(EDGE_MARKS, ''), reading: before };
    if (before && (NOTE_MARK.test(inner) || !KANJI.test(before))) return { text: before, reading: null, note: inner };
  }
  // Ruby style: every bracket follows a run of kanji, which it reads.
  let text = '';
  let reading = '';
  let readable = true;
  let at = 0;
  for (const group of groups) {
    const head = cell.slice(at, group.index);
    const run = /[\p{Script=Han}々〆]+$/u.exec(head);
    text += head;
    if (run && isKanaOnly(group[1])) reading += head.slice(0, run.index) + group[1];
    else {
      reading += head;
      readable = false;
    }
    at = group.index + group[0].length;
  }
  const tail = cell.slice(at);
  text += tail;
  reading += tail;
  const fullyRead = readable && !KANJI.test(reading) && isKanaOnly(reading);
  return { text: text.trim(), reading: fullyRead ? reading : null };
}

/** Splits one recognised line into pieces: Japanese cells or a sentence, and English. */
function lineToPieces(raw: string, line: number): PhotoPiece[] {
  const text = raw.normalize('NFC').replace(/[　\t]/g, ' ').replace(NUMBERING, '').trim();
  if (!text) return [];
  // Spaces, and the table's rules when they are read as | or /, separate the cells.
  const tokens = text.split(/[\s|｜/／]+/).filter(Boolean);
  // Runs of tokens of one kind: Japanese tokens (any Japanese character) and Latin-only ones.
  const runs: { japanese: boolean; tokens: string[] }[] = [];
  for (const token of tokens) {
    const japanese = hasJapanese(token);
    const last = runs[runs.length - 1];
    if (last && last.japanese === japanese) last.tokens.push(token);
    else runs.push({ japanese, tokens: [token] });
  }
  const pieces: PhotoPiece[] = [];
  for (const run of runs) {
    if (!run.japanese) {
      const english = run.tokens.join(' ');
      // Page numbers, table rules and stray marks are not a translation; words in any script are (Давам, to give).
      if (/\p{L}{2,}/u.test(english)) pieces.push({ kind: 'english', text: english, line });
      continue;
    }
    const joined = run.tokens.join('');
    if (SENTENCE_PUNCTUATION.test(joined) || run.tokens.some((t) => parseCell(t).text.length > CELL_MAX_LENGTH)) {
      // Japanese has no spaces between words: a spaced-out sentence (わたしは がくせいです。) is one sentence, and
      // where its spaces were is kept (they are the phrases' edges).
      const opening = /^[「『]/.test(joined) ? 1 : 0;
      const sentence = joined.replace(/^[「『]|[」』]$/g, '');
      const breaks: number[] = [];
      let at = -opening;
      for (const token of run.tokens.slice(0, -1)) {
        at += token.length;
        if (at > 0 && at < sentence.length) breaks.push(at);
      }
      if (sentence) pieces.push({ kind: 'sentence', text: sentence, line, ...(breaks.length > 0 ? { breaks } : {}) });
      continue;
    }
    for (const token of run.tokens) {
      const inner = bracketed(token);
      const previous = pieces[pieces.length - 1];
      if (inner !== null && previous?.kind === 'cell' && previous.note === undefined) {
        if (previous.reading === null && isKanaOnly(inner) && KANJI.test(previous.text)) {
          // 食べる （たべる）: the bracket reads the cell before it.
          previous.reading = inner;
        } else if (previous.reading === null && isSpellingOf(previous.text, inner)) {
          // おしえます [教えます]: the bracket spells the cell before it, which reads it.
          previous.reading = previous.text;
          previous.text = inner.replace(EDGE_MARKS, '');
        } else {
          // ケータイ（でんわ）, かけます （電話を～）: a note on the cell, not a word of its own.
          previous.note = inner;
        }
        continue;
      }
      const cell = inner !== null && isKanaOnly(inner) ? { text: inner, reading: null } : parseCell(token);
      if (cell.text && hasJapanese(cell.text)) {
        pieces.push({ kind: 'cell', text: cell.text, reading: cell.reading, line, ...(cell.note ? { note: cell.note } : {}) });
      }
    }
  }
  return pieces;
}

/** A table's column headings: a line of nothing else is the header row, not words to learn. */
const HEADINGS = new Set(['単語', '語彙', 'ことば', '言葉', '語', '読み方', '読み', 'よみかた', 'よみ', '意味', 'いみ', '例文', '例', '英語', '品詞', '漢字', 'かんじ', 'ひらがな', 'かな']);

/** The pieces of every recognised line, in reading order. */
export function readPhotoLines(lines: readonly string[]): PhotoPiece[] {
  return lines.flatMap((line, index) => {
    const pieces = lineToPieces(line.replace(/\r\n?/g, '\n'), index);
    const header = pieces.length >= 2 && pieces.every((p) => p.kind === 'cell' && HEADINGS.has(p.text));
    return header ? [] : pieces;
  });
}

/** What a cell may stand for: as written, then without a する or な (勉強する, 静かな), then with OCR's katakana slips
 * turned to hiragana in a mixed word (食ベる for 食べる). */
export function cellVariants(text: string, reading: string | null): { text: string; reading: string | null }[] {
  const variants = [{ text, reading }];
  const cut = (suffix: string) => {
    if (text.length > suffix.length && text.endsWith(suffix)) {
      variants.push({
        text: text.slice(0, -suffix.length),
        reading: reading?.endsWith(suffix) ? reading.slice(0, -suffix.length) : reading,
      });
    }
  };
  cut('する');
  cut('な');
  if (KATAKANA.test(text) && (KANJI.test(text) || /[ぁ-ゖ]/.test(text))) {
    const hiragana = katakanaToHiragana(text);
    if (hiragana !== text) variants.push({ text: hiragana, reading });
  }
  return variants;
}

/** A cell undone to a dictionary form: the word must be of class `type`. */
interface DeinflectedVariant {
  text: string;
  reading: string | null;
  type: string;
  steps: number;
}

/**
 * The dictionary forms a conjugated cell may stand for (教えます -> 教える, おくります -> おくる), fewest steps first,
 * each with the class the word must have and, when the cell has a reading, that reading undone the same way.
 * Tried only when the cell as written is no word (すみません and いただきます stay expressions).
 */
export function deinflectedVariants(text: string, reading: string | null): DeinflectedVariant[] {
  const readings = reading ? deinflect(reading) : [];
  return deinflect(text)
    .flatMap((d): DeinflectedVariant[] => {
      if (d.type === null || d.steps.length === 0) return [];
      if (!reading) return [{ text: d.term, reading: null, type: d.type, steps: d.steps.length }];
      const read = readings.find((r) => r.type === d.type && r.steps.join('|') === d.steps.join('|'));
      return read ? [{ text: d.term, reading: read.term, type: d.type, steps: d.steps.length }] : [];
    })
    .sort((a, b) => a.steps - b.steps);
}

/** Every form the matching may look up for these pieces (cells, their variants and readings). */
export function photoLookupForms(pieces: readonly PhotoPiece[]): string[] {
  const forms = new Set<string>();
  for (const piece of pieces) {
    if (piece.kind !== 'cell') continue;
    for (const variant of [...cellVariants(piece.text, piece.reading), ...deinflectedVariants(piece.text, piece.reading)]) {
      forms.add(variant.text);
      if (variant.reading) forms.add(variant.reading);
    }
  }
  return [...forms];
}

/** Dictionary words that have this exact form (spelling or reading), from `word_forms`. */
export type FormLookup = (form: string) => readonly Word[];

const entryOf = (id: number) => Math.floor(id / 100);

function bestWord(text: string, candidates: readonly Word[]): Word | null {
  if (candidates.length === 0) return null;
  const kana = isKanaOnly(text);
  return [...candidates].sort(
    (a, b) =>
      // A kanji cell is most likely spelled as written; a kana cell is a common word first (ほう -> 方, not a rare
      // entry spelled ほう), then one written that way (パン).
      (kana ? 0 : Number(b.word === text) - Number(a.word === text)) ||
      Number(b.common !== false) - Number(a.common !== false) ||
      (kana ? Number(b.word === text) - Number(a.word === text) : 0) ||
      a.rank - b.rank ||
      b.usage - a.usage ||
      a.id - b.id,
  )[0];
}

/**
 * The word a cell stands for: as written, then its dictionary form when it is conjugated (かります -> かりる, of the
 * class the undoing gives). A reading, when given and it fits one of the entries, picks among them (方 read かた;
 * かします [貸します] -> 貸す), and so do `hint` entries (from the cell's usage note: 電話を～ -> 電話をかける).
 */
function matchCell(text: string, reading: string | null, lookup: FormLookup, hint?: ReadonlySet<number>): Word | null {
  const pick = (variantText: string, variantReading: string | null, fits: (w: Word) => boolean): Word | null => {
    const candidates = lookup(variantText).filter(fits);
    if (candidates.length === 0) return null;
    const hinted = hint ? candidates.filter((w) => hint.has(entryOf(w.id))) : [];
    const pool = hinted.length > 0 ? hinted : candidates;
    if (variantReading) {
      const read = new Set(lookup(variantReading).filter(fits).map((w) => entryOf(w.id)));
      const fitting = pool.filter((w) => read.has(entryOf(w.id)));
      // The reading's own spelling first (方 read かた, not ほう).
      const exact = fitting.filter((w) => w.reading === variantReading);
      const found = bestWord(variantText, exact.length > 0 ? exact : fitting);
      if (found) return found;
    }
    return bestWord(variantText, pool);
  };
  for (const variant of cellVariants(text, reading)) {
    const found = pick(variant.text, variant.reading, () => true);
    if (found) return found;
  }
  for (const variant of deinflectedVariants(text, reading)) {
    const found = pick(variant.text, variant.reading, (w) => matchesConjugation(variant.type, w.conjugation));
    if (found) return found;
  }
  return null;
}

/** Whether `kana` reads one of the entries a kanji cell may stand for (たべる next to 食べる). */
function readsCell(cell: { text: string; reading: string | null }, kana: string, lookup: FormLookup): boolean {
  const read = new Set(lookup(kana).map((w) => entryOf(w.id)));
  if (read.size === 0) return false;
  return cellVariants(cell.text, null).some((v) => lookup(v.text).some((w) => read.has(entryOf(w.id))));
}

export interface CellMatch {
  /** Index of the cell in the pieces. */
  piece: number;
  word: Word | null;
}

export interface CellMatches {
  matches: CellMatch[];
  /** Kana cells taken as the reading of a word cell next to them (たべる after 食べる): not words of their own. */
  readings: Set<number>;
}

/**
 * Matches every cell against the dictionary's forms. A kana cell right after (or else right before) a kanji cell
 * that it reads is that cell's reading, which picks the entry (方 + かた); otherwise it is a word of its own
 * (トイレ). Single kana are left out: they are furigana or stray marks. `hints`: entries a cell's note points to
 * (by the cell's index), which win among its candidates.
 */
export function matchPhotoCells(
  pieces: readonly PhotoPiece[],
  lookup: FormLookup,
  hints: ReadonlyMap<number, ReadonlySet<number>> = new Map(),
): CellMatches {
  const readings = new Set<number>();
  const readingOf = new Map<number, string>();
  const kanaCell = (i: number) => {
    const piece = pieces[i];
    return piece?.kind === 'cell' && isKanaOnly(piece.text) && !readings.has(i) ? piece : null;
  };
  pieces.forEach((piece, i) => {
    if (piece.kind !== 'cell' || piece.reading !== null || !KANJI.test(piece.text)) return;
    for (const j of [i + 1, i - 1]) {
      const kana = kanaCell(j);
      if (kana && readsCell(piece, kana.text, lookup)) {
        readings.add(j);
        readingOf.set(i, kana.text);
        return;
      }
    }
  });
  const matches: CellMatch[] = [];
  pieces.forEach((piece, i) => {
    if (piece.kind !== 'cell' || readings.has(i)) return;
    if (Array.from(piece.text).length < 2 && !KANJI.test(piece.text)) return;
    matches.push({ piece: i, word: matchCell(piece.text, piece.reading ?? readingOf.get(i) ?? null, lookup, hints.get(i)) });
  });
  return { matches, readings };
}

/** The phrase a cell's usage note stands for, with the cell put in for its 〜 (電話を～ + かけます -> 電話をかけます). */
export function notePhrase(cell: { text: string; reading: string | null; note?: string }): string | null {
  if (!cell.note || !NOTE_MARK.test(cell.note)) return null;
  const phrase = cell.note.replace(/[〜～~]+/, cell.text);
  return hasJapanese(phrase) ? phrase : null;
}

const FUNCTION_POS = /^(prt|aux|aux-v|aux-adj|cop|suf|pref|n-suf|ctr)$/;

/** A word from a broken-down line worth learning: not a particle, auxiliary, copula or affix, nor a lone kana. */
export function isContentWord(word: Pick<Word, 'senses'>, text: string): boolean {
  if (Array.from(text).length < 2 && !KANJI.test(text)) return false;
  const pos = word.senses.flatMap((s) => s.pos);
  return pos.length === 0 || !pos.every((p) => FUNCTION_POS.test(p));
}

/** Whether a sentence is written in kana only (a beginners' course's examples): its breakdown is a guess. */
export const isKanaSentence = (text: string): boolean => hasJapanese(text) && !KANJI.test(text);

export interface ExampleLine {
  /** Index of the sentence in the pieces. */
  piece: number;
  text: string;
  line: number;
  /** Entries (word id / 100) of the words the line's breakdown found. */
  entries: ReadonlySet<number>;
  /**
   * Offsets in `text` where a word may begin or end: its ends, the photo's spaces and the breakdown's pieces. When
   * missing, a form counts anywhere in the text.
   */
  bounds?: ReadonlySet<number>;
  /** The English right after it on the photo, when it reads like a sentence. */
  translation: string;
}

/** A particle closing a spaced phrase of a kana sentence (かみを, おとうさんに, ひるごはんは). */
const PHRASE_PARTICLE = /(?:から|まで|より|[をにでがはへのともや])[。．！？!?、，]*$/;

/**
 * The offsets a sentence's words may begin or end at (see `ExampleLine.bounds`): its ends, its pieces' ends, the
 * photo's spaces, and before the particle that closes a spaced phrase, since the breakdown of kana is a guess
 * (かみを　きります。 is read as one expression, 髪を切る, but かみ still ends before を).
 */
export function sentenceBounds(text: string, breaks: readonly number[], pieces: readonly { start: number; text: string }[]): Set<number> {
  const bounds = new Set([0, text.length, ...breaks]);
  for (const piece of pieces) {
    bounds.add(piece.start);
    bounds.add(piece.start + piece.text.length);
  }
  const edges = [0, ...breaks, text.length];
  for (let i = 0; i + 1 < edges.length; i += 1) {
    const phrase = text.slice(edges[i], edges[i + 1]);
    const particle = PHRASE_PARTICLE.exec(phrase);
    if (particle && particle.index > 0) bounds.add(edges[i] + particle.index);
    // And before the phrase's punctuation (あげました。).
    bounds.add(edges[i] + phrase.replace(/[。．！？!?、，]+$/, '').length);
  }
  return bounds;
}

/**
 * The text after a sentence, when it looks like its translation: it ends like a sentence (I eat bread every
 * morning.). A word's gloss in a table (Давам, Звъня, обаждам се (по телефона), Тате (обръщение)) does not, so a
 * table's translation column is never taken for an example's.
 */
export function translationAfter(pieces: readonly PhotoPiece[], index: number): string {
  const next = pieces[index + 1];
  if (next?.kind !== 'english') return '';
  return /\p{L}.*[.?!]$/u.test(next.text) ? next.text : '';
}

/** A table word looking for its example. */
export interface ExampleTarget {
  word: Word;
  /** As on the photo (教えます), and the photo's reading of it (おしえます). */
  text: string;
  reading: string | null;
  line: number;
  /** Its place among the table's words: the row, when the photo was read column by column. */
  row: number;
}

/** How the photo's text came: row by row (each word, then its translation and example) or column by column. */
export type TableOrder = 'rows' | 'columns';

/**
 * Column by column when every example comes after the last table word (all the words, then all the examples);
 * otherwise row by row.
 */
export function tableOrder(cellPieces: readonly number[], examples: readonly ExampleLine[]): TableOrder {
  if (cellPieces.length < 2 || examples.length < 2) return 'rows';
  return examples[0].piece > Math.max(...cellPieces) ? 'columns' : 'rows';
}

/** The forms a word may take in an example: as on the photo, its spelling and reading, and their conjugations. */
export function exampleForms(target: Pick<ExampleTarget, 'word' | 'text' | 'reading'>): string[] {
  const { word } = target;
  const forms = new Set([word.word, word.reading, target.text, ...(target.reading ? [target.reading] : [])]);
  for (const form of conjugate(word.word, word.reading, word.conjugation)) {
    forms.add(form.written);
    forms.add(form.reading);
  }
  return [...forms].filter(Boolean);
}

/**
 * Whether an example holds the word: its breakdown found the word's entry, or one of the word's forms is in its
 * text: one with kanji anywhere (方 in あの方は…), one in kana only beginning and ending on a word's edge
 * (あげました in ほんを　あげました。, but not て inside セロテープ).
 */
export function holdsWord(example: ExampleLine, word: Word, forms: readonly string[]): boolean {
  if (example.entries.has(entryOf(word.id))) return true;
  return forms.some((form) => {
    const anywhere = !example.bounds || KANJI.test(form);
    for (let at = example.text.indexOf(form); at !== -1; at = example.text.indexOf(form, at + 1)) {
      if (anywhere || (example.bounds?.has(at) && example.bounds.has(at + form.length))) return true;
    }
    return false;
  });
}

/**
 * The example for a word: a longer line that holds it (`holdsWord`: by content first), then by position, the line
 * of its own row: read row by row, the nearest one after it on the photo, else the nearest before; read column by
 * column, the example in the same place in its column. Null when no line holds it.
 */
export function pickExample(target: ExampleTarget, examples: readonly ExampleLine[], order: TableOrder = 'rows'): ExampleLine | null {
  const length = Array.from(target.text).length;
  const forms = exampleForms(target);
  const holding = examples.flatMap((e, row) =>
    Array.from(e.text).length > length && holdsWord(e, target.word, forms) ? [{ e, row }] : [],
  );
  const { line } = target;
  const distance = ({ e, row }: { e: ExampleLine; row: number }) =>
    order === 'columns' ? Math.abs(row - target.row) : e.line >= line ? e.line - line : 10_000 + line - e.line;
  return [...holding].sort((a, b) => distance(a) - distance(b) || a.e.piece - b.e.piece)[0]?.e ?? null;
}
