import type { Cue } from './types';

/** An English line longer than this is cut (a stray paragraph, not a subtitle). */
const MAX_ENGLISH = 300;
/** English cues can't start this long before the Japanese one they overlap (keeps the scan short). */
const LOOK_BACK_MS = 15_000;

/** A line that is only a sound or music note: "[Music]", "(laughs)", "♪". */
const SOUND_ONLY = /^[\s♪♫]*(?:[[(（][^\])）]*[\])）][\s♪♫]*)*$/;

/** An English track's lines, cleaned: sounds and music notes dropped, line breaks joined, empty lines left out. */
export function cleanEnglish(cues: readonly Cue[]): Cue[] {
  return cues
    .map((cue) => ({ ...cue, text: cue.text.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_ENGLISH) }))
    .filter((cue) => cue.text && !SOUND_ONLY.test(cue.text))
    .sort((a, b) => a.startMs - b.startMs);
}

const overlap = (a: Cue, b: Cue) => Math.max(0, Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs));

/**
 * The English said with each Japanese line (pc-reader.md 4.5): an English line goes with the Japanese line it overlaps
 * most, and also with any other it covers at least half of (one English line over two short Japanese ones). The two
 * tracks are timed separately, so lines rarely match one to one. `english` is sorted by start (cleanEnglish).
 */
export function alignEnglish(japanese: readonly Cue[], english: readonly Cue[]): (string | null)[] {
  const parts: number[][] = japanese.map(() => []);
  let from = 0;
  english.forEach((en, e) => {
    while (from < japanese.length && japanese[from].endMs <= en.startMs - LOOK_BACK_MS) from += 1;
    let best = -1;
    let bestOverlap = 0;
    for (let j = from; j < japanese.length && japanese[j].startMs < en.endMs; j += 1) {
      const shared = overlap(japanese[j], en);
      if (shared <= 0) continue;
      if (shared > bestOverlap) [best, bestOverlap] = [j, shared];
      if (shared * 2 >= japanese[j].endMs - japanese[j].startMs) parts[j].push(e);
    }
    if (best >= 0 && !parts[best].includes(e)) parts[best].push(e);
  });
  return parts.map((ids) => (ids.length > 0 ? joinEnglish([...new Set(ids)].sort((a, b) => a - b).map((e) => english[e].text)) : null));
}

/** English clauses said with one line: a slash where the earlier one has no punctuation to end it ("sink / Just like"), so two clauses never read as one run-on. */
export function joinEnglish(texts: readonly string[]): string {
  return texts.reduce((all, text) => (all === '' ? text : `${all}${/[.,;:!?…—–-]$/.test(all) ? ' ' : ' / '}${text}`), '');
}
