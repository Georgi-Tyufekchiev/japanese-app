import type { KanjiWord } from '@/types/kanji';
import {
  speakSetKey,
  wordItem,
  type RepeatItem,
  type RepeatLine,
  type SpeakSet,
  type SpeakSetRef,
} from '@/utils/repeatAfterMe';
import { lineFurigana } from '@/utils/sentence';

import { breakDownText } from './breakdown';
import { getCardExample } from './cardExample';
import { getDatabase } from './connection';
import { countMyWords, getMyWords } from './myWords';
import { getCustomList, getCustomLists, getSentencesForWord, getWordsForKanji, getWordsInList } from './queries';
import { countSavedLines, getSavedLines } from './savedLines';

/**
 * The Speak section's sets (docs/speaking.md 5.6, 7 "V4 as built"): My words, the learner's lists with words, the
 * kanji they are writing (most recently studied first) and their saved lines; and what Repeat after me says for each.
 * Shared code: reads only, nothing is stored.
 */

/** How many of the kanji being written the hub offers, the most recently studied first. */
export const SPEAK_KANJI_SETS = 8;
/** A kanji's set: its first words in the kanji page's order (usefulness). */
export const KANJI_SET_WORDS = 10;

interface WritingKanjiRow {
  id: number;
  literal: string;
  meanings: string;
}

const firstMeaning = (json: string): string | null => {
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) && typeof list[0] === 'string' ? list[0] : null;
  } catch {
    return null;
  }
};

/** The kanji the learner is writing, the latest written (or set) first. */
async function getWritingKanji(limit: number): Promise<WritingKanjiRow[]> {
  return getDatabase().getAllAsync<WritingKanjiRow>(
    `SELECT k.id, k.literal, k.meanings
       FROM writing_progress wp
       JOIN kanji k ON k.id = wp.kanji_id
      ORDER BY COALESCE(
                 (SELECT MAX(r.reviewed_at) FROM review_log r WHERE r.kanji_id = wp.kanji_id AND r.mode = 'writing'),
                 wp.updated_at) DESC,
               wp.kanji_id
      LIMIT ?`,
    limit,
  );
}

const kanjiWords = async (kanjiId: number): Promise<KanjiWord[]> => (await getWordsForKanji(kanjiId)).slice(0, KANJI_SET_WORDS);

/** The hub's sets, in order: My words, the lists with words (by name), the kanji being written, Saved lines. Empty ones are left out. */
export async function getSpeakSets(): Promise<SpeakSet[]> {
  const [mine, lists, writing, lines] = await Promise.all([
    countMyWords(),
    getCustomLists(),
    getWritingKanji(SPEAK_KANJI_SETS),
    countSavedLines(),
  ]);
  const set = (ref: SpeakSetRef, title: string, count: number, detail: string | null = null): SpeakSet => ({
    key: speakSetKey(ref),
    ref,
    title,
    detail,
    count,
  });
  const sets: SpeakSet[] = [];
  if (mine > 0) sets.push(set({ kind: 'mine' }, 'My words', mine));
  for (const list of lists) if (list.wordCount > 0) sets.push(set({ kind: 'list', listId: list.id }, list.name, list.wordCount));
  const counts = await Promise.all(writing.map(async (k) => (await kanjiWords(k.id)).length));
  writing.forEach((k, i) => {
    if (counts[i] > 0) sets.push(set({ kind: 'kanji', kanjiId: k.id }, k.literal, counts[i], firstMeaning(k.meanings)));
  });
  if (lines > 0) sets.push(set({ kind: 'lines' }, 'Saved lines', lines));
  return sets;
}

/** A set's title and items in the order they are said; null when the set is gone (a deleted list). */
export async function getRepeatSet(ref: SpeakSetRef): Promise<{ title: string; items: RepeatItem[] } | null> {
  switch (ref.kind) {
    case 'mine':
      return { title: 'My words', items: (await getMyWords()).map(wordItem) };
    case 'list': {
      const list = await getCustomList(ref.listId);
      return list ? { title: list.name, items: (await getWordsInList(ref.listId)).map(wordItem) } : null;
    }
    case 'kanji': {
      const row = await getDatabase().getFirstAsync<{ literal: string }>('SELECT literal FROM kanji WHERE id = ?', ref.kanjiId);
      return row ? { title: row.literal, items: (await kanjiWords(ref.kanjiId)).map(wordItem) } : null;
    }
    case 'lines': {
      const lines = await getSavedLines();
      return { title: 'Saved lines', items: lines.map((line) => ({ kind: 'line', key: `l${line.key}`, text: line.text })) };
    }
  }
}

/**
 * The line said after a word, or a saved line itself, with furigana. A word's line is the one its card's back shows
 * (`getCardExample`: a line saved for the word, else the shared choice of `services/db/examples.ts`) among the
 * human-written sentences: an AI-written line (flag 256) is only ever a word's example, marked ✦, never one to repeat.
 * Null when it has none.
 */
export async function getRepeatLine(item: RepeatItem, now: Date = new Date()): Promise<RepeatLine | null> {
  if (item.kind === 'line') {
    const { pieces } = await breakDownText(item.text);
    return { text: item.text, segments: pieces.length > 0 ? lineFurigana(item.text, pieces) : [{ text: item.text }] };
  }
  const example = await getCardExample(
    await getSentencesForWord(item.wordId, undefined, { humanOnly: true }),
    item.wordId,
    now,
  );
  if (!example) return null;
  const text = example.sentence.japanese;
  return { text, segments: example.pieces.length > 0 ? lineFurigana(text, example.pieces) : [{ text }] };
}
