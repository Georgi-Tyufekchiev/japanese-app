import { useEffect, useRef, useState, type RefObject } from 'react';

import { myWordIdsAmong } from '@/services/db/myWords';
import type { ReelSong } from '@/services/db/songImport';
import { bumpMeet, getMeets, saveSongWord, undoSongWord, type SaveDestination, type SongWordReceipt } from '@/services/db/songs';
import { getWordKnowledge } from '@/services/db/wordStates';
import { bumpMeets, type FeedCard, type WordKnowledge } from '@/utils/reelsFeed';

import { learningIds, wordIdsOf, type Boot } from './reelsBoot';
import type { ShowToast } from './useToast';

/** What one card remembers while it is in the list (kept by the card itself, so cards put in the list do not shift it). */
export interface CardMemory {
  /** Words saved on this very card: this card is not "met again" for them. */
  savedHere: Set<number>;
  /** Words that already got their pip from this card. */
  met: Set<number>;
}

interface WordsOptions {
  songs: readonly ReelSong[];
  boot: Boot;
  alive: RefObject<boolean>;
  reduced: boolean;
  showToast: ShowToast;
}

/** The words of the songs: what the learner knows of them, their pips, and saving them from a card. */
export function useReelsWords({ songs, boot, alive, reduced, showToast }: WordsOptions) {
  const [knowledge, setKnowledge] = useState(boot.knowledge);
  const [meets, setMeets] = useState(boot.meets);
  const [mine, setMine] = useState(boot.mine);
  const [recognised, setRecognised] = useState(boot.recognised);
  const [pulse, setPulse] = useState<ReadonlySet<number>>(() => new Set());
  /** The card each word saved in this session came from (its key), by word id. */
  const [savedFromView, setSavedFromView] = useState<Record<number, string>>({});

  // The same, for code that runs after an await or a timer
  const live = useRef({ knowledge, meets });
  useEffect(() => {
    live.current = { knowledge, meets };
  });
  const savedFrom = useRef<Record<number, string>>({});
  const memory = useRef(new WeakMap<FeedCard, CardMemory>());
  const saving = useRef(new Set<number>());
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pulseTimer.current) clearTimeout(pulseTimer.current);
    },
    [],
  );

  const memoryOf = (card: FeedCard): CardMemory => {
    let m = memory.current.get(card);
    if (!m) {
      m = { savedHere: new Set(), met: new Set() };
      memory.current.set(card, m);
    }
    return m;
  };

  const refreshKnowledge = async (): Promise<Map<number, WordKnowledge>> => {
    const next = await getWordKnowledge(wordIdsOf(songs));
    if (!alive.current) return next;
    live.current.knowledge = next;
    setKnowledge(next);
    const ids = learningIds(next);
    const [m, theirs] = await Promise.all([getMeets(ids), myWordIdsAmong(ids)]);
    if (alive.current) {
      live.current.meets = m;
      setMeets(m);
      setMine(theirs);
    }
    return next;
  };

  const pulseWords = (ids: readonly number[]) => {
    setPulse(new Set(ids));
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setPulse(new Set()), 1400);
  };

  /**
   * A pip for each word (the card gives at most one per word: `mem.met`), a pulse when a word's three are full. The
   * counts are kept in the app's own table; what is shown moves at once.
   */
  const award = async (ids: readonly number[], mem: CardMemory) => {
    if (ids.length === 0) return;
    for (const id of ids) mem.met.add(id);
    const { meets: next, bumped, full } = bumpMeets(Object.fromEntries(live.current.meets), ids);
    if (bumped.length > 0) {
      const map = new Map<number, number>(Object.entries(next).map(([id, n]) => [Number(id), n]));
      live.current.meets = map;
      setMeets(map);
    }
    if (full.length > 0 && !reduced) pulseWords(full);
    for (const id of ids) await bumpMeet(id).catch(() => undefined);
  };

  /** Saves words of a card's line; `span` is the clip's times as they are kept with the word. */
  const save = async (
    wordIds: readonly number[],
    { card, song, span }: { card: FeedCard; song: ReelSong; span: { startMs: number; endMs: number } },
    to: SaveDestination,
  ): Promise<SongWordReceipt[]> => {
    const receipts: SongWordReceipt[] = [];
    for (const wordId of wordIds) {
      if (saving.current.has(wordId)) continue;
      saving.current.add(wordId);
      try {
        receipts.push(await saveSongWord({ songId: song.songId, wordId, lineText: card.line.text, startMs: span.startMs, endMs: span.endMs, to }));
        savedFrom.current[wordId] = card.key;
        setSavedFromView({ ...savedFrom.current });
        memoryOf(card).savedHere.add(wordId);
      } catch {
        showToast('Could not save');
      } finally {
        saving.current.delete(wordId);
      }
    }
    if (receipts.length > 0) await refreshKnowledge();
    return receipts;
  };

  const takeBack = async (receipts: readonly SongWordReceipt[]) => {
    for (const receipt of [...receipts].reverse()) await undoSongWord(receipt).catch(() => undefined);
    await refreshKnowledge();
  };

  /** A question's first answer: the last one decides (as `reel_word_quiz`). */
  const markAsked = (wordId: number, right: boolean) =>
    setRecognised((ids) => {
      if (ids.has(wordId) === right) return ids;
      const next = new Set(ids);
      if (right) next.add(wordId);
      else next.delete(wordId);
      return next;
    });

  /** What is known now, and which card each saved word came from: for the feed and for handlers. */
  const knownNow = (): Map<number, WordKnowledge> => live.current.knowledge;
  const savedFromNow = (): Record<number, string> => savedFrom.current;

  return { knowledge, meets, recognised, markAsked, mine, pulse, savedFromView, knownNow, savedFromNow, memoryOf, refreshKnowledge, award, save, takeBack };
}

export type ReelsWords = ReturnType<typeof useReelsWords>;
