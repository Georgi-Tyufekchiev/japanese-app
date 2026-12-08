import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import { apiClient } from '../db/apiClient';
import { applyReadingHints } from '../subtitles/hints';
import type { Cue } from '../subtitles/types';
import { patternsInLine } from '@/utils/grammarPatterns';
import { showTerms } from '@/utils/showTerms';
import { recordGrammarTrack } from './grammarTally';
import { loadMined } from './mine';
import { player } from './player';
import { FURIGANA_MODES, useOverlay, type FuriganaMode } from './store';
import { recordUnread } from './unreadLines';
import { recordTrack } from './wordTally';

/**
 * The overlay's work that is the same on every site (docs/pc-reader.md 6.5): break a track down in one request,
 * look up the learner's knowledge of its words, and keep both in the overlay's state.
 */
const api = apiClient();

/** Lines are broken down in batches, so the first lines show their words while the rest are read. */
const BATCH = 200;

const wordIdsOf = (lines: ReturnType<typeof useOverlay.getState>['lines']) => [
  ...new Set(lines.flatMap((line) => line?.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : [])) ?? [])),
];

function counts(knowledge: Record<number, string>, ids: number[]) {
  return { words: ids.length, known: ids.filter((id) => knowledge[id] === 'known').length };
}

/** Breaks down a newly loaded track; `isCurrent` says whether the video is still the same when each answer comes. */
export async function readTrack(cues: Cue[], asr: boolean, isCurrent: () => boolean): Promise<void> {
  useOverlay.setState({ status: { kind: 'reading', lines: cues.length, asr }, lines: cues.map(() => null), knowledge: {}, terms: new Set<string>(), popup: null, explained: null });
  // The lines of this video mined before show ✓ (one request, beside the breakdown); without them ＋ still works.
  void loadMined(isCurrent).catch(() => undefined);
  try {
    for (let start = 0; start < cues.length; start += BATCH) {
      const batch = cues.slice(start, start + BATCH).map((cue) => cue.text);
      const broken = await api({ call: 'breakdown', lines: batch });
      if (!isCurrent()) return;
      useOverlay.setState((s) => {
        const lines = [...s.lines];
        // The file's own readings (漢字(かんじ), ruby) win over the dictionary's guesses (breakdown.md 2).
        broken.forEach((line, i) => (lines[start + i] = applyReadingHints(line, cues[start + i].ruby)));
        // The show's own words (docs/breakdown.md 7.6.5): what the track so far says again and again, unread.
        return { lines, terms: showTerms(lines) };
      });
    }
    const ids = wordIdsOf(useOverlay.getState().lines);
    const knowledge = Object.fromEntries(await api({ call: 'knowledge', wordIds: ids }));
    if (!isCurrent()) return;
    useOverlay.setState({ knowledge, status: { kind: 'loaded', lines: cues.length, asr, ...counts(knowledge, ids) } });
    // Study's "Next to learn" learns from what is played here.
    const source = player()?.source();
    if (source?.videoId) {
      const key = `${source.site}:${source.videoId}`;
      const lines = useOverlay.getState().lines;
      void recordTrack(key, lines);
      // The lines the breakdown could not read go to Study → Data's list (breakdown.md 7.6).
      void recordUnread(key, lines, useOverlay.getState().terms);
      // The grammar met is worked out in idle slices, so reading a long track never holds the video.
      void recordGrammarTrack(key, lines, patternsInLine);
    }
  } catch (error) {
    if (!isCurrent()) return;
    // The plain line still shows: only the words are missing.
    useOverlay.setState({ status: { kind: 'error', message: `Words couldn't be read: ${error instanceof Error ? error.message : String(error)}` } });
  }
}

/**
 * Breaks down one text that is not a track's line (a card's whole sentence across lines, breakdown.md 7.7), through the
 * same `breakdown` call and cache as the track.
 */
export async function breakDownText(text: string): Promise<SentenceBreakdown | null> {
  const [line] = await api({ call: 'breakdown', lines: [text] });
  return line ?? null;
}

/** Marks a word known or not known, in the learner's data (it is KanjiApp's mark, so it travels with a merge). */
export async function setKnown(wordId: number, known: boolean): Promise<void> {
  const state = await api({ call: 'setKnown', wordId, known });
  useOverlay.setState((s) => {
    const knowledge = { ...s.knowledge, [wordId]: state };
    const status = s.status.kind === 'loaded' ? { ...s.status, ...counts(knowledge, wordIdsOf(s.lines)) } : s.status;
    return { knowledge, status };
  });
}

/** Takes new states of some words into the overlay, and the % known with them. */
function mergeKnowledge(entries: [number, WordKnowledge][]): void {
  useOverlay.setState((s) => {
    const knowledge = { ...s.knowledge, ...Object.fromEntries(entries) };
    const status = s.status.kind === 'loaded' ? { ...s.status, ...counts(knowledge, wordIdsOf(s.lines)) } : s.status;
    return { knowledge, status };
  });
}

/** Reads words' states again (after a save: a word in My words or a list is learning). */
export async function refreshKnowledge(wordIds: number[]): Promise<void> {
  mergeKnowledge(await api({ call: 'knowledge', wordIds }));
}

/** Marks several words known or not known at once (Select in the transcript's new words). */
export async function setKnownMany(wordIds: number[], known: boolean): Promise<void> {
  mergeKnowledge(await api({ call: 'setKnownMany', wordIds, known }));
}

const FURIGANA_KEY = 'onigi-reader:furigana';

/** The furigana mode is the learner's choice on this PC, kept in the extension's local storage. */
export async function loadFurigana(): Promise<void> {
  try {
    const stored = (await browser.storage.local.get(FURIGANA_KEY))[FURIGANA_KEY];
    if (FURIGANA_MODES.includes(stored as FuriganaMode)) useOverlay.setState({ furigana: stored as FuriganaMode });
  } catch {
    // Storage unavailable: the default stays.
  }
}

export function setFurigana(mode: FuriganaMode): void {
  useOverlay.setState({ furigana: mode });
  void browser.storage.local.set({ [FURIGANA_KEY]: mode }).catch(() => undefined);
}

export function cycleFurigana(): void {
  setFurigana(FURIGANA_MODES[(FURIGANA_MODES.indexOf(useOverlay.getState().furigana) + 1) % FURIGANA_MODES.length]);
}
