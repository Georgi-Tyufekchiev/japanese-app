import { useEffect, useRef, useState, type RefObject } from 'react';

import { myWordIdsAmong } from '@/services/db/myWords';
import type { ReelSong } from '@/services/db/songImport';
import { bumpMeet, saveSongWord, undoSongWord, type SaveDestination, type SongWordReceipt } from '@/services/db/songs';
import { getWordKnowledge } from '@/services/db/wordStates';
import { type FeedCard, type WordKnowledge } from '@/utils/reelsFeed';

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
  showToast: ShowToast;
}

/** The words of the songs: what the learner knows of them, how often they were met, and saving them from a card. */
export function useReelsWords({ songs, boot, alive, showToast }: WordsOptions) {
  const [knowledge, setKnowledge] = useState(boot.knowledge);
  const [mine, setMine] = useState(boot.mine);
  /** The card each word saved in this session came from (its key), by word id. */
  const [savedFromView, setSavedFromView] = useState<Record<number, string>>({});

  // The same, for code that runs after an await or a timer
  const live = useRef({ knowledge });
  useEffect(() => {
    live.current = { knowledge };
  });
  const savedFrom = useRef<Record<number, string>>({});
  const memory = useRef(new WeakMap<FeedCard, CardMemory>());
  const saving = useRef(new Set<number>());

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
    const theirs = await myWordIdsAmong(ids);
    if (alive.current) {
      setMine(theirs);
    }
    return next;
  };

  /**
   * One more meeting for each word (the card gives at most one per word: `mem.met`), counted in the app's own table; the
   * learner is not shown it.
   */
  const award = async (ids: readonly number[], mem: CardMemory) => {
    if (ids.length === 0) return;
    for (const id of ids) mem.met.add(id);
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

  /** What is known now, and which card each saved word came from: for the feed and for handlers. */
  const knownNow = (): Map<number, WordKnowledge> => live.current.knowledge;
  const savedFromNow = (): Record<number, string> => savedFrom.current;

  return { knowledge, mine, savedFromView, knownNow, savedFromNow, memoryOf, refreshKnowledge, award, save, takeBack };
}

export type ReelsWords = ReturnType<typeof useReelsWords>;
