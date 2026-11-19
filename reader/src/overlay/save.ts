import { browser } from 'wxt/browser';

import { savedLineKey } from '@/utils/savedLines';

import { keptTranslationFor } from '../ai/kept';
import { keepClip } from '../clips/recorder';
import { apiClient } from '../db/apiClient';
import type { WordPlaces } from '../db/api';
import type { LineToKeep } from '../db/protocol';
import { player } from './player';
import { useOverlay } from './store';
import { refreshKnowledge } from './track';

/**
 * "Save to…" (docs/pc-reader.md 4.7): a word goes to My words and / or lists (the show's own list, "<show> · words",
 * made on the first save), and the choice is remembered per show, so V saves the next word the same way.
 */
export interface SaveChoice {
  myWords: boolean;
  /** The show's own list. */
  showList: boolean;
  /** Other lists, by id. */
  listIds: number[];
  /** The line kept with the word (a saved line: on its page and flashcard in KanjiApp); one word at a time. */
  keepLine?: boolean;
}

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

/** A line with no English of its own gets the AI's, when it has been made already (never asked for here). */
async function withKeptEnglish(line: LineToKeep | null): Promise<LineToKeep | null> {
  if (!line || line.translation) return line;
  const kept = await keptTranslationFor(line.text);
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

/** What was chosen last time for this show; null before the first save. */
export async function rememberedChoice(): Promise<SaveChoice | null> {
  try {
    const stored = (await browser.storage.local.get(key()))[key()] as SaveChoice | undefined;
    return stored && typeof stored.myWords === 'boolean' && Array.isArray(stored.listIds) ? stored : null;
  } catch {
    return null;
  }
}

export const wordPlaces = (wordIds: number[]): Promise<WordPlaces> => api({ call: 'places', wordIds });

/** Saves the words as chosen, remembers the choice for this show, and says where they went. */
export async function saveWords(
  wordIds: number[],
  choice: SaveChoice,
  cueIndex: number | null = null,
): Promise<{ places: WordPlaces; where: string[] }> {
  const show = player()?.source().show ?? null;
  const newList = choice.showList && show ? showListName(show) : null;
  const line = choice.keepLine && wordIds.length === 1 && cueIndex !== null ? await withKeptEnglish(lineToKeep(cueIndex)) : null;
  const places = await api({ call: 'save', wordIds, myWords: choice.myWords, listIds: choice.listIds, newList, line });
  // The line's sound, when the recorder has it (audio clips, docs/pc-reader.md 4.7).
  if (line && cueIndex !== null) keepClip(cueIndex, savedLineKey({ ...line, wordId: wordIds[0] }));
  void browser.storage.local.set({ [key()]: choice }).catch(() => undefined);
  // Saved to My words, a new word becomes learning: its underline turns amber at once (a list alone schedules
  // nothing, so there it stays new).
  void refreshKnowledge(wordIds).catch(() => undefined);
  const names = new Map(places.lists.map((l) => [l.id, l.name]));
  const where = [
    ...(choice.myWords ? ['My words'] : []),
    ...(newList ? [newList] : []),
    ...choice.listIds.map((id) => names.get(id) ?? 'a list'),
  ];
  if (line) where.push('with its line');
  return { places, where };
}

/**
 * Mines the line on its own: a saved line with no word (a reading-list entry in KanjiApp, with its grammar), the AI's
 * English kept when it was made already. Answers the line's key, for Undo; null when there is no line to save.
 */
export async function mineLine(cueIndex: number): Promise<string | null> {
  const line = await withKeptEnglish(lineToKeep(cueIndex));
  return line ? api({ call: 'saveLine', line }) : null;
}

/** Takes back a line just mined. */
export const unmineLine = (key: string): Promise<null> => api({ call: 'deleteLine', key });
