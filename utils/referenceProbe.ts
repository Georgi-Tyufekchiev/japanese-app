import type { Piece } from '@/utils/sentence';

/**
 * Finding a word or phrase in a broken-down sentence, for the reference pages (questions, connectors) whose items
 * are not grammar patterns (どうして, それで). It looks in the sentence's text, so a form still matches where the
 * breakdown split it (それ + で), and it only counts a match that starts and ends on piece boundaries, so 何 does not
 * hit the piece 何か (that belongs to its own item).
 */
export interface TextProbe {
  /** Text that must appear in a sentence for it to be worth breaking down (the corpus prefilter). */
  search: string[];
  /** The spellings that count, longest first is not needed. */
  forms: string[];
  /** The match must open the sentence (a sentence starter: それで、…) or end it (a sentence ending: …かな。). */
  at?: 'start' | 'end';
}

/** The pieces a probe covers in the sentence; empty when it doesn't appear. */
export function findProbe(sentence: { text: string; pieces: readonly Piece[] }, probe: TextProbe): number[] {
  const { text, pieces } = sentence;
  const firstWord = pieces.findIndex((piece) => piece.kind !== 'punctuation');
  const lastWord = pieces.length - 1 - [...pieces].reverse().findIndex((piece) => piece.kind !== 'punctuation');
  const found = new Set<number>();
  // Longest forms first, so どうして is not read as どう + して.
  for (const form of [...probe.forms].sort((a, b) => b.length - a.length)) {
    let from = text.indexOf(form);
    while (from !== -1) {
      const to = from + form.length;
      const covered = pieces.flatMap((piece, index) =>
        piece.start >= from && piece.start + piece.text.length <= to ? [index] : [],
      );
      const exact =
        covered.length > 0 &&
        pieces[covered[0]].start === from &&
        pieces[covered[covered.length - 1]].start + pieces[covered[covered.length - 1]].text.length === to;
      const opens = probe.at !== 'start' || (firstWord !== -1 && covered[0] === firstWord);
      const closes = probe.at !== 'end' || (lastWord !== -1 && covered[covered.length - 1] === lastWord);
      if (exact && opens && closes) covered.forEach((index) => found.add(index));
      from = text.indexOf(form, from + 1);
    }
  }
  return [...found].sort((a, b) => a - b);
}
