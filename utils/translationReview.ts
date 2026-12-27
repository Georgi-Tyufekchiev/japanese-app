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
