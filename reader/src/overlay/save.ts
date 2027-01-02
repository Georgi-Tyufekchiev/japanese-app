import { browser } from 'wxt/browser';

import { savedLineKey } from '@/utils/savedLines';

import { keptInContext } from '../ai/kept';
import { keepClip } from '../clips/recorder';
import { apiClient } from '../db/apiClient';
import type { WordPlaces } from '../db/api';
import type { LineToKeep } from '../db/protocol';
import { player } from './player';
import { keepExisting, listIdsOf, readChoice, savesToMyWords, whereSaved, withoutShowList, type SaveChoice } from './saveChoice';
import { useOverlay } from './store';
import { refreshKnowledge } from './track';
import { cardContext } from './translation';

/**
 * "Save to…" (docs/pc-reader.md 4.7): a word goes to My words and / or lists (the show's own list, "<show> · words",
 * made on the first save), and the choice is remembered per show, so X saves the next word the same way. The rules of
 * the choice are in `saveChoice.ts`.
 */
export type { SaveChoice };

/** The line on screen as a saved line: its text, the video's English for it, the video, the time. */
export function lineToKeep(cueIndex: number): LineToKeep | null {
  const state = useOverlay.getState();
  const cue = state.cues[cueIndex];
  const source = player()?.source();
  if (!cue || !source?.videoId || !cue.text.trim()) return null;
  return {
    text: cue.text.slice(0, 500),
    translation: (state.english[cueIndex] ?? '').slice(0, 500),
    sourceKind: source.kind ?? 'youtube',
    sourceRef: source.videoId,
    sourceTitle: source.title,
    startMs: Math.max(0, Math.round(cue.startMs)),
    endMs: Math.max(0, Math.round(Math.max(cue.endMs, cue.startMs))),
  };
}

/** The key the line would have as a line mined on its own (no word), or null when it can't be saved. */
export function minedLineKey(cueIndex: number): string | null {
  const line = lineToKeep(cueIndex);
  return line ? savedLineKey({ ...line, wordId: null }) : null;
}

/** A line with no English of its own gets the AI's, when it has been made already (never asked for here). */
async function withKeptEnglish(line: LineToKeep | null, cueIndex: number): Promise<LineToKeep | null> {
  if (!line || line.translation) return line;
  const state = useOverlay.getState();
  const cardLine = state.lines[cueIndex];
  // The transcript breakdown is the card's source of context. If it isn't ready or doesn't match this cue, don't
  // attach English from a context we cannot prove is the one the learner saw.
  if (!cardLine || cardLine.text !== line.text) return line;
  const kept = await keptInContext(line.text, cardContext(state.lines, cueIndex));
  return kept ? { ...line, translation: kept.translation.slice(0, 500), translationBy: kept.by } : line;
}

const api = apiClient();
const KEY = 'onigi-reader:save:';
const LIST_NAME_MAX = 80;

export const showListName = (show: string) => `${show} · words`.slice(0, LIST_NAME_MAX);

function key(): string {
  const source = player()?.source();
  return `${KEY}${source?.site ?? 'site'}:${source?.show ?? ''}`;
}

/** The show's own list's name, when the video belongs to a show. */
const currentShowList = (): string | null => {
  const show = player()?.source().show ?? null;
  return show ? showListName(show) : null;
};

/**
 * What was chosen last time for this show, read against the lists there are now (`places.lists`): a list deleted or
 * renamed since is dropped. Null before the first save.
 */
export async function rememberedChoice(lists: WordPlaces['lists']): Promise<SaveChoice | null> {
  try {
    const choice = readChoice((await browser.storage.local.get(key()))[key()], lists);
    return choice ? withoutShowList(choice, currentShowList()) : null;
  } catch {
    return null;
  }
}

export const wordPlaces = (wordIds: number[]): Promise<WordPlaces> => api({ call: 'places', wordIds });

/**
 * Saves the words as chosen, remembers the choice for this show, and says where they went. `lists` are the lists as
 * the picker read them; without them (X) they are read first, to find the chosen lists' ids by name.
 */
export async function saveWords(
  wordIds: number[],
  picked: SaveChoice,
  cueIndex: number | null = null,
  lists?: WordPlaces['lists'],
): Promise<{ places: WordPlaces; where: string[] }> {
  const showList = currentShowList();
  const known = lists ?? (await wordPlaces(wordIds)).lists;
  const choice = withoutShowList(picked, showList);
  const newList = choice.showList ? showList : null;
  const line = choice.keepLine && wordIds.length === 1 && cueIndex !== null ? await withKeptEnglish(lineToKeep(cueIndex), cueIndex) : null;
  const places = await api({
    call: 'save',
    wordIds,
    myWords: savesToMyWords(choice, showList !== null),
    listIds: listIdsOf(choice, known),
    newList,
    line,
  });
  // The line's sound, when the recorder has it (audio clips, docs/pc-reader.md 4.7).
  if (line && cueIndex !== null) keepClip(cueIndex, savedLineKey({ ...line, wordId: wordIds[0] }));
  // Remembered by name, and only the lists that still exist.
  void browser.storage.local.set({ [key()]: keepExisting(choice, places.lists) }).catch(() => undefined);
  // A saved word is in My words (a list brings it there too), so a new word becomes learning: its underline turns
  // amber at once.
  void refreshKnowledge(wordIds).catch(() => undefined);
  const where = whereSaved(choice, newList, places.lists);
  if (line) where.push('with its line');
  return { places, where };
}

/**
 * Mines the line on its own: a saved line with no word (a reading-list entry in KanjiApp, with its grammar), the AI's
 * English kept when it was made already. Answers the line's key, for Undo, and whether this mining made the line (a
 * line saved before is never Undo's to take back); null when there is no line to save.
 */
export async function mineLine(cueIndex: number): Promise<{ key: string; created: boolean } | null> {
  const line = await withKeptEnglish(lineToKeep(cueIndex), cueIndex);
  return line ? api({ call: 'saveLine', line }) : null;
}

/** The keys of the lines of what is playing that are already mined on their own; empty when nothing plays. */
export async function minedKeysHere(): Promise<Set<string>> {
  const source = player()?.source();
  if (!source?.videoId) return new Set();
  return new Set(await api({ call: 'minedKeys', sourceKind: source.kind ?? 'youtube', sourceRef: source.videoId }));
}

/** Takes back a line just mined. */
export const unmineLine = (key: string): Promise<null> => api({ call: 'deleteLine', key });
