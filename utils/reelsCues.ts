import { grammarMet } from './exampleRanking';
import { getPattern } from './grammarPatterns';
import type { LineBlock } from './lineBreakdown';

/**
 * The four things a new learner is shown once in Reels (docs/songs.md 13.10), one at a time over a line: tap a word, save
 * it, how one ending works (it opens the Breakdown), play the line again. A cue is gone for good once its thing is done, or
 * after a few cards without it: it never nags. Pure; the counts are kept per device (`getReelsCues`).
 */
export type CueKind = 'tap' | 'save' | 'breakdown' | 'replay';
const ORDER: readonly CueKind[] = ['tap', 'save', 'breakdown', 'replay'];

/** On how many cards a cue shows before it is given up; also what a done one counts. */
export const CUE_SHOWS = 3;

/** Per cue, the cards it has been on; `CUE_SHOWS`: done or given up. */
export type CueState = Readonly<Record<CueKind, number>>;

export const NO_CUES_YET: CueState = { tap: 0, save: 0, breakdown: 0, replay: 0 };
/** Someone who already has words from their songs: only the ending is new to them. */
const USED_BEFORE: CueState = { tap: CUE_SHOWS, save: CUE_SHOWS, breakdown: 0, replay: CUE_SHOWS };

export interface EndingCue {
  name: string;
  meaning: string;
}

export type Cue = { kind: Exclude<CueKind, 'breakdown'> } | { kind: 'breakdown'; ending: EndingCue };

/** What the phone has stored; `usedBefore` decides when that is nothing (or not readable). */
export function parseCues(stored: string | null, usedBefore: boolean): CueState {
  const start = usedBefore ? USED_BEFORE : NO_CUES_YET;
  if (stored === null) return start;
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return start;
  }
  if (typeof value !== 'object' || value === null) return start;
  const counts = value as Record<string, unknown>;
  const count = (kind: CueKind): number => {
    const n = counts[kind];
    return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(CUE_SHOWS, Math.round(n))) : start[kind];
  };
  return { tap: count('tap'), save: count('save'), breakdown: count('breakdown'), replay: count('replay') };
}

const finished = (state: CueState, kind: CueKind): boolean => state[kind] >= CUE_SHOWS;

export const cueShown = (state: CueState, kind: CueKind): CueState => (finished(state, kind) ? state : { ...state, [kind]: state[kind] + 1 });
export const cueDone = (state: CueState, kind: CueKind): CueState => (finished(state, kind) ? state : { ...state, [kind]: CUE_SHOWS });

/**
 * The cue for a line, or null. Tapping a word comes before everything else; after it, the first one that fits this line
 * (nothing new: no save; no plain ending: no Breakdown).
 */
export function pickCue(state: CueState, line: { hasWord: boolean; hasNew: boolean; ending: () => EndingCue | null }): Cue | null {
  if (!finished(state, 'tap')) return line.hasWord ? { kind: 'tap' } : null;
  for (const kind of ORDER) {
    if (finished(state, kind)) continue;
    if (kind === 'breakdown') {
      const ending = line.ending();
      if (ending) return { kind, ending };
    } else if (kind !== 'save' || line.hasNew) return { kind };
  }
  return null;
}

/**
 * The endings worth a first look: common, with one plain meaning. The phrase must end in what is named, so it can be seen,
 * and its own English must say that meaning (似てる is "resemble", 寒くない "isn't cold": not these).
 */
const PLAIN: readonly { patternId: string; name: string; meaning: string; ends: RegExp; says: RegExp }[] = [
  { patternId: 'tai', name: '〜たい', meaning: 'want to', ends: /たい$/, says: /^want to / },
  { patternId: 'te-iru', name: '〜ている', meaning: 'ongoing', ends: /[てで]い?る$/, says: /^is \w+ing\b/ },
  { patternId: 'nai-ta', name: 'ない', meaning: 'not', ends: /ない$/, says: /^don['’]t / },
];

/**
 * One ending of the line a beginner can use, as the Breakdown says it. Null when there is none: a phrase with more than one
 * piece of grammar in it (譲れない is "can't", not "doesn't") and grammar past the learner's lesson are left alone.
 */
export function plainEnding(blocks: readonly LineBlock[], lesson: number | null): EndingCue | null {
  for (const block of blocks) {
    if (block.tags.length !== 1) continue;
    const [only] = block.tags;
    const pattern = only.patternId === null ? undefined : getPattern(only.patternId);
    if (!pattern || !grammarMet(pattern, lesson)) continue;
    const english = block.english.map((bit) => bit.text).join(' ');
    const plain = PLAIN.find((p) => p.patternId === only.patternId && p.ends.test(block.text) && p.says.test(english));
    if (plain) return { name: plain.name, meaning: plain.meaning };
  }
  return null;
}
