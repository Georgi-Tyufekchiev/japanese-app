import { MAX_JOINED_LINES, sentenceRange, type BrokenLine, type LineTiming, type SentenceRange } from '@/utils/lineJoin';

/**
 * Which lines a card's "whole sentence" takes (docs/breakdown.md 7.7): `sentenceRange` (shared) finds the lines whose
 * form says they go on, and the lyrics' "＋ previous line" / "＋ next line" add lines no form can tell
 * (君がいない / 夜を越えて). Pure; the panels' hook is `useLineJoin`.
 */

/** Lines the learner added by hand (lyrics only), before and after what `sentenceRange` found. */
export interface JoinExtra {
  before: number;
  after: number;
}

export const NO_JOIN_EXTRA: JoinExtra = { before: 0, after: 0 };

/**
 * The lines of the sentence `index` is in: `sentenceRange`, then the lines added by hand, one by one while they are
 * broken down, never past MAX_JOINED_LINES in all. A line added by hand needs no form and no short gap: the learner
 * heard it go on.
 */
export function joinRange(lines: readonly BrokenLine[], timings: readonly LineTiming[], index: number, extra: JoinExtra = NO_JOIN_EXTRA): SentenceRange {
  const range = sentenceRange(lines, timings, index);
  const count = Math.min(lines.length, timings.length);
  let { start, end } = range;
  for (let n = 0; n < extra.before && start > 0 && !!lines[start - 1] && end - start < MAX_JOINED_LINES; n += 1) start -= 1;
  for (let n = 0; n < extra.after && end < count && !!lines[end] && end - start < MAX_JOINED_LINES; n += 1) end += 1;
  return { start, end };
}

/** Whether "＋ previous line" / "＋ next line" can add one more line to the range. */
export function canExtend(lines: readonly BrokenLine[], timings: readonly LineTiming[], range: SentenceRange): { before: boolean; after: boolean } {
  const room = range.end - range.start < MAX_JOINED_LINES;
  const count = Math.min(lines.length, timings.length);
  return { before: room && range.start > 0 && !!lines[range.start - 1], after: room && range.end < count && !!lines[range.end] };
}

/**
 * The joined lines' English: each line's in order, a line that repeats the one before it once (a subtitle's English
 * often spans two Japanese cues). Null when a line has none, so half an English is never shown as the sentence's; the
 * card then offers the AI's translation of the joined line, as for any line without English.
 */
export function joinedEnglish(english: readonly (string | null | undefined)[], range: SentenceRange): string | null {
  const parts: string[] = [];
  for (let i = range.start; i < range.end; i += 1) {
    const text = english[i]?.trim();
    if (!text) return null;
    if (parts[parts.length - 1] !== text) parts.push(text);
  }
  return parts.length > 0 ? parts.join(' ') : null;
}
