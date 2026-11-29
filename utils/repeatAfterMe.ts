import type { FuriganaSegment } from '@/types/kanji';
import { adjectiveLinker } from '@/utils/conjugation';

/**
 * Repeat after me (docs/speaking.md 4.1, 7 "V4 as built"), the pure part: which sets there are, how a set is named in a
 * route, and the order the screen goes through a set. Hands-free: each word is played, the learner says it, the take
 * plays back; then its example line the same way; then the next item. Nothing is graded, logged or kept.
 */

/** A set to repeat: My words, one list, one kanji's words, or the saved lines. */
export type SpeakSetRef =
  | { kind: 'mine' }
  | { kind: 'list'; listId: number }
  | { kind: 'kanji'; kanjiId: number }
  | { kind: 'lines' };

/** The set's key in the route (`/speak/repeat?set=…`): `mine`, `list:3`, `kanji:39135`, `lines`. */
export function speakSetKey(ref: SpeakSetRef): string {
  switch (ref.kind) {
    case 'list':
      return `list:${ref.listId}`;
    case 'kanji':
      return `kanji:${ref.kanjiId}`;
    default:
      return ref.kind;
  }
}

/** The set a key names; null for anything else. */
export function parseSpeakSetKey(key: string | null | undefined): SpeakSetRef | null {
  if (key === 'mine' || key === 'lines') return { kind: key };
  const match = /^(list|kanji):(\d+)$/.exec(key ?? '');
  if (!match) return null;
  const id = Number(match[2]);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return match[1] === 'list' ? { kind: 'list', listId: id } : { kind: 'kanji', kanjiId: id };
}

/** A set on the Speak hub: what it is called, and how many items it holds. */
export interface SpeakSet {
  key: string;
  ref: SpeakSetRef;
  /** "My words", the list's name, the kanji itself, "Saved lines". */
  title: string;
  /** A kanji's first meaning; null otherwise. */
  detail: string | null;
  count: number;
}

/** Something to say: a word (then its example line) or a line on its own (a saved line). */
export type RepeatItem =
  | {
      kind: 'word';
      key: string;
      wordId: number;
      /** What the voice says: the reading. */
      spoken: string;
      /** As shown: kana when usually written in kana, else with furigana. */
      segments: FuriganaSegment[];
      /** For the な of a な-adjective (`RubyWord`). */
      conjugation: string | null;
      meaning: string;
    }
  | { kind: 'line'; key: string; text: string };

/** A line ready to say: its text and furigana from the breakdown. */
export interface RepeatLine {
  text: string;
  segments: FuriganaSegment[];
}

/** Where the screen is in a set: an item, and its word or its line. */
export interface RepeatCursor {
  index: number;
  part: 'word' | 'line';
}

/** The first prompt of an item: a word starts with the word, a saved line is its line. */
export const firstPart = (item: RepeatItem): RepeatCursor['part'] => (item.kind === 'word' ? 'word' : 'line');

/**
 * The prompt after this one: a word's line when it has one (`hasLine`, known once its example has loaded), else the
 * next item's first part; null after the last.
 */
export function nextCursor(items: readonly RepeatItem[], cursor: RepeatCursor, hasLine: boolean): RepeatCursor | null {
  const item = items[cursor.index];
  if (item?.kind === 'word' && cursor.part === 'word' && hasLine) return { index: cursor.index, part: 'line' };
  return skipCursor(items, cursor);
}

/** Skip: the next item's first prompt (a word's line is skipped with its word); null after the last. */
export function skipCursor(items: readonly RepeatItem[], cursor: RepeatCursor): RepeatCursor | null {
  const next = items[cursor.index + 1];
  return next ? { index: cursor.index + 1, part: firstPart(next) } : null;
}

/** After this many prompts in a row with nothing heard, the screen pauses: the learner has stopped. */
export const QUIET_PAUSE = 2;

/** The run of prompts with nothing heard, after a take (`heard`) or a silence; pause once it reaches `QUIET_PAUSE`. */
export function afterTake(quiet: number, heard: boolean): { quiet: number; pause: boolean } {
  const run = heard ? 0 : quiet + 1;
  return { quiet: run, pause: run >= QUIET_PAUSE };
}

/** A take kept until the screen goes: the trimmed recording of one prompt. */
export interface RepeatTake {
  /** `${item key}:${part}`: one take per prompt, the latest. */
  key: string;
  index: number;
  part: RepeatCursor['part'];
  /** What was said, as shown (the word in its full form, or the line). */
  text: string;
  uri: string;
  durationMs: number;
}

/** A word as plain text in the form shown: kana or the spelling, with the な / の of an adjective. */
export function wordText(item: Extract<RepeatItem, { kind: 'word' }>): string {
  const text = item.segments.map((s) => s.text).join('');
  return `${text}${adjectiveLinker(item.conjugation)}`;
}

export const takeKey = (items: readonly RepeatItem[], cursor: RepeatCursor): string =>
  `${items[cursor.index]?.key ?? cursor.index}:${cursor.part}`;

/** Keeps the latest take of each prompt, in the order of the set; returns the list and the files it replaced. */
export function keepTake(takes: readonly RepeatTake[], take: RepeatTake): { takes: RepeatTake[]; replaced: string[] } {
  const replaced = takes.filter((t) => t.key === take.key).map((t) => t.uri);
  const kept = [...takes.filter((t) => t.key !== take.key), take];
  kept.sort((a, b) => a.index - b.index || (a.part === b.part ? 0 : a.part === 'word' ? -1 : 1));
  return { takes: kept, replaced };
}

/** "3 / 12": the item showing, of the set. */
export const repeatProgress = (index: number, total: number): string => `${Math.min(index + 1, total)} / ${total}`;

/** A word set's item for a word, in the form shown elsewhere (kana when usually written in kana). */
export function wordItem(word: {
  id: number;
  word: string;
  reading: string;
  furigana: FuriganaSegment[];
  meaning: string;
  conjugation: string | null;
  senses: { misc: string[] }[];
}): RepeatItem {
  const kana = word.senses[0]?.misc.includes('uk') ?? false;
  return {
    kind: 'word',
    key: `w${word.id}`,
    wordId: word.id,
    spoken: word.reading,
    segments: kana || word.furigana.length === 0 ? [{ text: kana ? word.reading : word.word }] : word.furigana,
    conjugation: word.conjugation,
    meaning: word.meaning,
  };
}
