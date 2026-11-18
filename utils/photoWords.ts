import type { Word } from '@/types/kanji';
import { katakanaToHiragana } from '@/utils/kana';

/**
 * Words from a photo: the lines read from a screenshot of a lesson's word table (text recognition gives lines in
 * reading order, no cells) turned into dictionary words. A table's word cell is usually one word, with its reading
 * in brackets, next to it or on the next line; its English is skipped, and its example sentence is kept for the
 * word. Pure: services/db/photoWords.ts looks the forms up and breaks the longer lines down.
 */

/** One piece of the photo's text, in reading order; `line` is the index of the recognised line it came from. */
export type PhotoPiece =
  /** A short Japanese cell: probably one word. `reading` when the cell gave one in brackets (食べる（たべる）). */
  | { kind: 'cell'; text: string; reading: string | null; line: number }
  /** A Japanese sentence or phrase: an example, or a line to break down. */
  | { kind: 'sentence'; text: string; line: number }
  /** English (or any Latin-only text): skipped, though it may be an example's translation. */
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

const isKanaOnly = (text: string) => KANA_ONLY.test(text);

/** Whether a recognised line has any Japanese in it. */
export const hasJapanese = (text: string): boolean => JAPANESE.test(text);

/** The text of a bracket group around kana only, or null: "（たべる）" -> "たべる". */
function bracketedKana(token: string): string | null {
  if (token.length < 3 || !OPEN.includes(token[0]) || !CLOSE.includes(token[token.length - 1])) return null;
  const inner = token.slice(1, -1).trim();
  return isKanaOnly(inner) ? inner : null;
}

/**
 * A cell's word and its reading from brackets: 食べる（たべる） and 勉強する(べんきょうする) give the whole reading;
 * ruby-style 食[た]べる or 勉強（べんきょう）する give it kanji by kanji. A bracketed する or な is dropped
 * (勉強（する）, 静か（な）): the word is what comes before it.
 */
export function parseCell(raw: string): { text: string; reading: string | null } {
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
  const text = raw.normalize('NFC').replace(/　/g, ' ').replace(NUMBERING, '').trim();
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
      // Page numbers, table rules and stray marks are not English.
      if (/[A-Za-z]{2,}/.test(english)) pieces.push({ kind: 'english', text: english, line });
      continue;
    }
    const joined = run.tokens.join('');
    if (SENTENCE_PUNCTUATION.test(joined) || run.tokens.some((t) => parseCell(t).text.length > CELL_MAX_LENGTH)) {
      // Japanese has no spaces between words: a spaced-out sentence (わたしは がくせいです。) is one sentence.
      const sentence = joined.replace(/^[「『]|[」』]$/g, '');
      if (sentence) pieces.push({ kind: 'sentence', text: sentence, line });
      continue;
    }
    for (const token of run.tokens) {
      const reading = bracketedKana(token);
      const previous = pieces[pieces.length - 1];
      if (reading !== null && previous?.kind === 'cell' && previous.reading === null && KANJI.test(previous.text)) {
        // 食べる （たべる）: the bracket reads the cell before it.
        previous.reading = reading;
        continue;
      }
      const cell = reading !== null ? { text: reading, reading: null } : parseCell(token);
      if (cell.text && hasJapanese(cell.text)) pieces.push({ kind: 'cell', text: cell.text, reading: cell.reading, line });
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

/** Every form the matching may look up for these pieces (cells, their variants and readings). */
export function photoLookupForms(pieces: readonly PhotoPiece[]): string[] {
  const forms = new Set<string>();
  for (const piece of pieces) {
    if (piece.kind !== 'cell') continue;
    for (const variant of cellVariants(piece.text, piece.reading)) {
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

/** The word a cell stands for, read as `reading` when that is given and fits one of its entries. */
function matchCell(text: string, reading: string | null, lookup: FormLookup): Word | null {
  for (const variant of cellVariants(text, reading)) {
    const candidates = lookup(variant.text);
    if (candidates.length === 0) continue;
    if (variant.reading) {
      const read = new Set(lookup(variant.reading).map((w) => entryOf(w.id)));
      const fitting = candidates.filter((w) => read.has(entryOf(w.id)));
      // The reading's own spelling first (方 read かた, not ほう).
      const exact = fitting.filter((w) => w.reading === variant.reading);
      const found = bestWord(variant.text, exact.length > 0 ? exact : fitting);
      if (found) return found;
    }
    const found = bestWord(variant.text, candidates);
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
 * (トイレ). Single kana are left out: they are furigana or stray marks.
 */
export function matchPhotoCells(pieces: readonly PhotoPiece[], lookup: FormLookup): CellMatches {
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
    matches.push({ piece: i, word: matchCell(piece.text, piece.reading ?? readingOf.get(i) ?? null, lookup) });
  });
  return { matches, readings };
}

const FUNCTION_POS = /^(prt|aux|aux-v|aux-adj|cop|suf|pref|n-suf|ctr)$/;

/** A word from a broken-down line worth learning: not a particle, auxiliary, copula or affix, nor a lone kana. */
export function isContentWord(word: Pick<Word, 'senses'>, text: string): boolean {
  if (Array.from(text).length < 2 && !KANJI.test(text)) return false;
  const pos = word.senses.flatMap((s) => s.pos);
  return pos.length === 0 || !pos.every((p) => FUNCTION_POS.test(p));
}

export interface ExampleLine {
  /** Index of the sentence in the pieces. */
  piece: number;
  text: string;
  line: number;
  /** Entries (word id / 100) of the words the line's breakdown found. */
  entries: ReadonlySet<number>;
  /** The English right after it on the photo, when it reads like a sentence. */
  translation: string;
}

/** The English after a sentence, when it looks like its translation (several words, or a sentence's end). */
export function translationAfter(pieces: readonly PhotoPiece[], index: number): string {
  const next = pieces[index + 1];
  if (next?.kind !== 'english') return '';
  const words = next.text.split(/\s+/).filter((w) => /[A-Za-z]/.test(w));
  return words.length >= 3 || /[.?!]$/.test(next.text) ? next.text : '';
}

/**
 * The example for a word: a longer line that holds it, the nearest one after it on the photo (the same table row),
 * else the nearest before. Null when no line holds it.
 */
export function pickExample(word: Word, text: string, line: number, examples: readonly ExampleLine[]): ExampleLine | null {
  const holding = examples.filter(
    (e) => Array.from(e.text).length > Array.from(text).length && (e.entries.has(entryOf(word.id)) || e.text.includes(text)),
  );
  const distance = (e: ExampleLine) => (e.line >= line ? e.line - line : 10_000 + line - e.line);
  return [...holding].sort((a, b) => distance(a) - distance(b) || a.piece - b.piece)[0] ?? null;
}
