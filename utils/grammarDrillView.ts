import type { FuriganaSegment } from '@/types/kanji';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';
import { getPattern, patternTitleParts } from '@/utils/grammarPatterns';
import { parseRubyText, rubyFromReading, rubyPlainText, stripRuby } from '@/utils/ruby';
import { lineFurigana, surfaceFurigana, type Piece } from '@/utils/sentence';

/**
 * What the grammar drill's screen draws from an item (docs/grammar-drill.md, UI), kept pure so it is tested: the
 * sentence with its blank or filled in, with furigana from the breakdown's pieces; the readings of the form choices and
 * of the hint, from the same dictionary word; the header's title; a missed pattern's chip.
 */

/** One character of the blank: a full-width low line, so the slot reads as an underline as wide as the answer. */
export const GRAMMAR_BLANK_MARK = '＿';

/** The blank for an answer: as many marks as the answer has characters. */
export const grammarBlank = (answer: string): string => GRAMMAR_BLANK_MARK.repeat(Math.max(1, Array.from(answer).length));

const KANJI = /[\p{Script=Han}々〆]/u;

/** Whether every kanji in the segments has a reading over it. */
const allRead = (segments: readonly FuriganaSegment[]) =>
  segments.every((s) => s.reading !== undefined || !KANJI.test(s.text));

/** What VoiceOver reads for segments, as `RubyText` does: each annotated base followed by its reading. */
const spokenOf = (segments: readonly FuriganaSegment[]) =>
  segments.map((s) => (s.reading ? `${s.text} (${s.reading})` : s.text)).join('');

/** The sentence's furigana, cut at the blank: what comes before it, the blanked pieces, and what follows. */
function cutAtBlank(item: GrammarDrillItem) {
  const before: FuriganaSegment[] = [];
  const middle: FuriganaSegment[] = [];
  const after: FuriganaSegment[] = [];
  let at = 0;
  // A segment is a piece's reading unit or the text between pieces, so none crosses the blank's edges.
  for (const segment of lineFurigana(item.text, item.pieces)) {
    (at < item.blank.start ? before : at < item.blank.end ? middle : after).push(segment);
    at += segment.text.length;
  }
  return { before, middle, after };
}

export interface GrammarDrillLine {
  segments: FuriganaSegment[];
  /** The blank, or the answer once filled in, in the plain text (`RubyText`'s `highlightRange`). */
  highlight: { start: number; end: number };
  /** What VoiceOver reads: the blank as "blank". */
  spoken: string;
}

/** The item's sentence with furigana: blanked while it is asked, `filled` with the answer once answered. */
export function grammarDrillLine(item: GrammarDrillItem, filled: boolean): GrammarDrillLine {
  const { before, middle, after } = cutAtBlank(item);
  const start = rubyPlainText(before).length;
  if (filled) {
    const segments = [...before, ...middle, ...after];
    return { segments, highlight: { start, end: start + rubyPlainText(middle).length }, spoken: spokenOf(segments) };
  }
  const blank = grammarBlank(item.answer);
  return {
    segments: [...before, { text: blank }, ...after],
    highlight: { start, end: start + blank.length },
    spoken: [spokenOf(before), 'blank', spokenOf(after)].filter((part) => part !== '').join(', '),
  };
}

/** The word pieces a form item is about: the blanked ones, then the one just before (a noun before a blanked copula). */
function formWords(item: GrammarDrillItem): Extract<Piece, { kind: 'word' }>[] {
  const { index, count } = item.blank;
  return [...item.pieces.slice(index, index + count), item.pieces[index - 1]].filter(
    (p): p is Extract<Piece, { kind: 'word' }> => p?.kind === 'word',
  );
}

/**
 * A choice's furigana, for `QuizChoices`: a form item's choices are forms of the blanked word, read as the sentence
 * reads it (the answer from its own pieces, the others from the dictionary word as `surfaceFurigana` conjugates it);
 * a choice whose kanji can't all be read is drawn plain. A particle item's choices are kana: undefined, the plain label.
 */
export function grammarChoiceFurigana(item: GrammarDrillItem, choice: string): FuriganaSegment[] | undefined {
  if (item.kind === 'particle' && !KANJI.test(choice)) return undefined;
  const { middle } = cutAtBlank(item);
  if (choice === item.answer && rubyPlainText(middle) === choice && allRead(middle)) return middle;
  for (const piece of formWords(item)) {
    const segments = surfaceFurigana(piece.match.word, choice);
    if (allRead(segments)) return segments;
  }
  return [{ text: choice }];
}

/**
 * A form item's hint (the dictionary form, or the noun before a blanked copula) with furigana: the dictionary word's
 * own when the hint is its spelling, the sentence's when it is the piece as written, else from the hint's reading
 * (`rubyFromReading`). `conjugation` lets `RubyWord` show a な-adjective with its な.
 */
export function grammarHintFurigana(item: GrammarDrillItem): { segments: FuriganaSegment[]; conjugation: string | null } | null {
  const hint = item.hint;
  if (!hint) return null;
  for (const piece of formWords(item)) {
    const word = piece.match.word;
    if (word.word === hint.written && word.furigana.length > 0 && allRead(word.furigana)) {
      return { segments: word.furigana, conjugation: word.conjugation };
    }
    if (piece.text === hint.written && allRead(piece.furigana)) return { segments: piece.furigana, conjugation: null };
  }
  return { segments: parseRubyText(rubyFromReading(hint.written, hint.reading)), conjugation: null };
}

/**
 * The quiet label over a form item's hint: the dictionary form of the blanked word, or the noun in front of a blanked
 * copula (when none of the blanked words is the hint's own). Null for a particle item.
 */
export function grammarHintLabel(item: GrammarDrillItem): string | null {
  const hint = item.hint;
  if (!hint) return null;
  return formWords(item).some((piece, i) => i < item.blank.count && piece.match.word.reading === hint.reading)
    ? 'Dictionary form'
    : 'Noun';
}

/** The header's title for an item. */
export const grammarDrillTitle = (item: Pick<GrammarDrillItem, 'kind'>): string =>
  item.kind === 'particle' ? 'Particles' : 'Forms';

/**
 * A missed pattern on the summary: the Japanese it is about (with its furigana, when its title has any) over its
 * English gloss; an English title's name over the rest of it.
 */
export function grammarMissChip(patternId: string): { label: string; detail?: string; furigana?: FuriganaSegment[] } | null {
  const pattern = getPattern(patternId);
  if (!pattern) return null;
  const { pattern: japanese, gloss } = patternTitleParts(pattern.title);
  if (!japanese) {
    const [head, ...rest] = stripRuby(pattern.title).split(' — ');
    return rest.length > 0 ? { label: head, detail: rest.join(' — ') } : { label: head };
  }
  const segments = parseRubyText(japanese);
  return {
    label: rubyPlainText(segments),
    detail: gloss ? stripRuby(gloss) : undefined,
    furigana: segments.some((s) => s.reading !== undefined) ? segments : undefined,
  };
}
