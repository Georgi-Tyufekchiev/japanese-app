import type { FuriganaSegment } from '@/types/kanji';
import { toRubyText } from '@/utils/ruby';

/**
 * The Japanese inside what the AI wrote (which is English that quotes Japanese): its furigana, and which line around the
 * explained one it speaks of. Pure.
 */

const RUNS = /[ぁ-ゖァ-ヺーゝゞ㐀-䶿一-鿿豈-﫿々〆ヶ]+/g;
const KANJI = /[㐀-䶿一-鿿豈-﫿々]/;

/** The runs of Japanese in a text, in order. */
export const japaneseRuns = (text: string): string[] => text.match(RUNS) ?? [];

/** Those that take furigana. */
export const kanjiRuns = (text: string): string[] => japaneseRuns(text).filter((run) => KANJI.test(run));

/** A bracket or bar of the text itself as its look-alike, so it is never read as ruby syntax. */
const LOOK_ALIKE: Record<string, string> = { '[': '〔', ']': '〕', '［': '〔', '］': '〕', '|': '∣', '｜': '∣' };
const literal = (text: string): string => text.replace(/[[\]［］|｜]/g, (ch) => LOOK_ALIKE[ch]);

/**
 * The part of a read line that says `run`, with its readings; null when the line does not have it, or only with a reading
 * cut in two.
 */
export function cutReadings(line: readonly FuriganaSegment[], run: string): FuriganaSegment[] | null {
  const plain = line.map((s) => s.text).join('');
  for (let at = plain.indexOf(run); at >= 0; at = plain.indexOf(run, at + 1)) {
    const end = at + run.length;
    const out: FuriganaSegment[] = [];
    let from = 0;
    let whole = true;
    for (const segment of line) {
      const to = from + segment.text.length;
      if (to > at && from < end) {
        if (segment.reading === undefined) out.push({ text: segment.text.slice(Math.max(0, at - from), end - from) });
        else if (from >= at && to <= end) out.push(segment);
        else whole = false;
      }
      from = to;
    }
    if (whole) return out;
  }
  return null;
}

/** A text in ruby bracket syntax, with the readings of those of its runs that have them. */
export function withRuby(text: string, readings: ReadonlyMap<string, readonly FuriganaSegment[]>): string {
  const out: FuriganaSegment[] = [];
  let from = 0;
  for (const match of text.matchAll(RUNS)) {
    const read = readings.get(match[0]);
    if (!read) continue;
    out.push({ text: literal(text.slice(from, match.index)) }, ...read);
    from = match.index + match[0].length;
  }
  out.push({ text: literal(text.slice(from)) });
  return toRubyText(out.filter((s) => s.text !== ''));
}

/** A line as it is written, in ruby bracket syntax, with the readings its pieces have. */
export function rubyLine(text: string, segments: readonly FuriganaSegment[]): string {
  const out: FuriganaSegment[] = [];
  let from = 0;
  for (const segment of segments) {
    if (segment.reading === undefined) continue;
    const at = text.indexOf(segment.text, from);
    if (at < 0) continue;
    out.push({ text: literal(text.slice(from, at)) }, segment);
    from = at + segment.text.length;
  }
  out.push({ text: literal(text.slice(from)) });
  return toRubyText(out.filter((s) => s.text !== ''));
}

const BEFORE_WORDS = /\b(?:previous line|line (?:just |right )?before)\b/i;
const AFTER_WORDS = /\b(?:(?:next|following) line|line (?:just |right )?after)\b/i;

/**
 * Which of the lines around `line` the texts speak of, as an index into `before` (in the order sung) and `after`: by
 * quoting Japanese only that line has, else by naming it in English, which points to the nearest.
 */
export function refersTo(texts: readonly string[], line: string, before: readonly string[], after: readonly string[]): { before: number | null; after: number | null } {
  let was: number | null = null;
  let next: number | null = null;
  for (const run of texts.flatMap(japaneseRuns)) {
    // Shorter quotes are words and particles that any line may have.
    if (Array.from(run).length < (KANJI.test(run) ? 2 : 4) || line.includes(run)) continue;
    let at = before.length - 1;
    while (at >= 0 && !before[at].includes(run)) at -= 1;
    if (at >= 0) was ??= at;
    else {
      const found = after.findIndex((other) => other.includes(run));
      if (found >= 0) next ??= found;
    }
  }
  if (before.length > 0 && texts.some((t) => BEFORE_WORDS.test(t))) was ??= before.length - 1;
  if (after.length > 0 && texts.some((t) => AFTER_WORDS.test(t))) next ??= 0;
  return { before: was, after: next };
}
