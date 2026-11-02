import type { WordTally } from '../overlay/wordTally';

/**
 * How much of the words in the learner's own videos and songs they know, and which unknown words would raise it
 * most (Study → Stats). Pure: the overlay's tally in (per word id, per source, the lines it came up in), the words
 * known in, the figures out. It counts word occurrences per line as the tally keeps them (not grammar pieces or
 * names), over the sources the tally still holds (30 of them, 4,000 words), so it says "of the words in your videos",
 * not "of the text".
 */
export interface SourceCoverage {
  source: string;
  /** Word occurrences in the source (a word in 5 lines counts 5), and how many were of known words. */
  lines: number;
  known: number;
}

export interface GainWord {
  wordId: number;
  /** Word occurrences it accounts for across the sources. */
  lines: number;
  /** The known share of all occurrences once this word and every one above it are known. */
  cumulative: number;
}

export interface Coverage {
  lines: number;
  known: number;
  /** Known share of all occurrences, 0-1; null with none counted. */
  share: number | null;
  bySource: SourceCoverage[];
  /** Unknown words by the occurrences they account for, the most first. */
  gain: GainWord[];
}

/** Word counts the Stats page quotes: "learn the next 50 words and you know X% of what you watch". */
export const GAIN_STEPS = [10, 25, 50, 100, 200] as const;

export function computeCoverage(tally: WordTally, isKnown: (wordId: number) => boolean): Coverage {
  const sources = new Map<string, SourceCoverage>();
  const unknown: { wordId: number; lines: number }[] = [];
  let lines = 0;
  let known = 0;
  for (const [id, perSource] of Object.entries(tally)) {
    const wordId = Number(id);
    const knownWord = isKnown(wordId);
    let total = 0;
    for (const [source, n] of Object.entries(perSource)) {
      total += n;
      const entry = sources.get(source) ?? { source, lines: 0, known: 0 };
      entry.lines += n;
      if (knownWord) entry.known += n;
      sources.set(source, entry);
    }
    lines += total;
    if (knownWord) known += total;
    else unknown.push({ wordId, lines: total });
  }
  unknown.sort((a, b) => b.lines - a.lines || a.wordId - b.wordId);
  let running = known;
  const gain = unknown.map((word) => {
    running += word.lines;
    return { ...word, cumulative: running / lines };
  });
  return {
    lines,
    known,
    share: lines > 0 ? known / lines : null,
    bySource: [...sources.values()].sort((a, b) => b.lines - a.lines),
    gain,
  };
}

/** The known share after learning the `count` most useful unknown words (the share now, with none to learn). */
export function shareAfterLearning(coverage: Coverage, count: number): number | null {
  if (coverage.share === null) return null;
  if (coverage.gain.length === 0 || count <= 0) return coverage.share;
  return coverage.gain[Math.min(count, coverage.gain.length) - 1].cumulative;
}
