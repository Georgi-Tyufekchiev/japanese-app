import { sha256 } from './sha256';
import { explainKey, linesAround } from './explain';
import { songKey } from './songHints';
import { rawSongLines } from './songLines';
import type { FeedLine } from './reelsFeed';

/** A source-bound candidate to compare with the Japanese. */
export interface ReviewTarget {
  key: string;
  fingerprint: string;
  basis: string;
  text: string;
  english: string;
  source: 'human' | 'pc' | 'apple' | 'manual' | 'accepted';
  before: string[];
  after: string[];
  title: string;
}
export interface TranslationReview {
  fingerprint: string;
  verdict: 'accurate' | 'awkward' | 'incorrect' | 'ambiguous';
  suggestion: string | null;
  reason: string;
  evidence: string;
  uncertain: boolean;
}

const hash = (...values: unknown[]) => sha256(JSON.stringify(values));

/** Map the kept span back to raw lyrics. Local song IDs and playback offsets are deliberately excluded. */
export function reviewReferences(lrclibId: number, lrc: string, phrases: readonly FeedLine[]) {
  const { texts, kept } = rawSongLines(lrc);
  const revision = songKey(`lrclib:${lrclibId}`, texts);
  const raw = new Map([...kept].map(([i, n]) => [n, i]));
  const lyrics = phrases.map((line) => line.text);
  return phrases.flatMap((line, n) => {
    const first = raw.get(line.i);
    const last = raw.get(line.until ?? line.i);
    if (!line.jp || first == null || last == null) return [];
    const key = hash('occurrence-v1', revision, first, last, line.text.normalize('NFC'));
    const context = linesAround(lyrics, n);
    const group = hash('group-v1', revision, line.text, context.before, context.after);
    return [{ line, key, group, ...context }];
  });
}

/**
 * Every run of up to three of the song's lines with the key a wording made for it would have: a translation that arrives
 * or changes groups the lines anew, and an earlier wording is then found here.
 */
export function reviewRuns(lrclibId: number, lrc: string, lines: readonly FeedLine[]) {
  const runs = lines.flatMap((line, from) =>
    [1, 2, 3].flatMap((n): FeedLine[] => {
      const parts = lines.slice(from, from + n);
      return parts.length < n ? [] : [{ ...line, jp: true, until: parts[n - 1].i, text: parts.map((p) => p.text).join(' ') }];
    }),
  );
  return reviewReferences(lrclibId, lrc, runs).map(({ key, line }) => ({ key, i: line.i, until: line.until ?? line.i, text: line.text }));
}

/**
 * The `group` this same lyric had under each other grouping of the lines around it. A review is kept by its surroundings,
 * and a translation elsewhere in the song groups those anew: the lyric and its English unchanged, it is still its review.
 */
export function otherGroups(lrclibId: number, lrc: string, lines: readonly FeedLine[], phrase: FeedLine): string[] {
  const revision = songKey(`lrclib:${lrclibId}`, rawSongLines(lrc).texts);
  const from = lines.findIndex((l) => l.i === phrase.i);
  const to = lines.findIndex((l) => l.i === (phrase.until ?? phrase.i));
  if (from < 0 || to < 0) return [];
  const own = phrase.text;
  const join = (a: number, b: number) => lines.slice(a, b + 1).map((l) => l.text).join(' ');
  /** The ways one side can be cut into phrases, as far as the two lines of context reach. */
  const sides = (step: 1 | -1): string[][] => {
    const found = new Map<string, string[]>();
    const walk = (at: number, taken: string[]) => {
      const ordered = step < 0 ? [...taken].reverse() : taken;
      const around = step < 0 ? linesAround([...ordered, own], ordered.length).before : linesAround([own, ...ordered], 0).after;
      if (around.length >= 2 || taken.length >= 4 || at < 0 || at >= lines.length) {
        found.set(JSON.stringify(around), around);
        return;
      }
      for (let n = 0; n < 3; n++) {
        const end = at + step * n;
        if (end >= 0 && end < lines.length) walk(end + step, [...taken, join(Math.min(at, end), Math.max(at, end))]);
      }
    };
    walk(step < 0 ? from - 1 : to + 1, []);
    return [...found.values()];
  };
  const after = sides(1);
  return sides(-1).flatMap((before) => after.map((next) => hash('group-v1', revision, own, before, next)));
}

export function reviewBasis(group: string, source: string | null, english: string | null) {
  return hash('basis-v1', group, source, english);
}

export const reviewFingerprint = (basis: string) => hash('teacher-v1', basis);

/** Curated, optional comparison for a reported mismatch. Only the exact title, lyric and English can unlock it. */
export function preparedSuggestion(target: ReviewTarget): TranslationReview | null {
  const english = target.english.normalize('NFKC').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (target.source === 'manual' || target.source === 'accepted' ||
      hash(explainKey(target.text, target.title), english) !== 'a3acb91b79d4e6eed2d258acbd153d791c4f528b1ebb9d95fa43b3f4da564cae') return null;
  return {
    fingerprint: target.fingerprint,
    verdict: 'incorrect',
    suggestion: 'I want to ask, but I can’t bring myself to. Do you feel the same way?',
    reason: '聞けない is negative. The question comes at the end. 聞く can mean “hear” or “ask”, and the following question makes “ask” a natural reading here.',
    evidence: '聞けない',
    uncertain: true,
  };
}
