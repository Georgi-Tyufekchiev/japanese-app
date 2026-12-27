import { useEffect, useMemo, useRef, useState } from 'react';

import type { ReelSong } from '@/services/db/songImport';
import { recordSongAnswer } from '@/services/db/practiceLog';
import { trace } from '@/services/problemLog';
import { markGroupsSeen, recordWordQuiz, setRecentKeys } from '@/services/db/songs';
import type { FeedCard } from '@/utils/reelsFeed';
import { answerQuiz, FRESH_UI, quizUsable, type CardUi } from '@/utils/reelsQuiz';
import {
  lastKeysOf,
  markReviewed,
  markShown,
  moreCards,
  needsMore,
  recordQuizResult,
  replaceHearing,
  scheduleReturn,
  withoutQuestions,
  withQuestions,
  type FeedSession,
} from '@/utils/reelsSession';

import { NO_HEARING, videoSlugs, type Boot } from './reelsBoot';
import type { ReelsWords } from './useReelsWords';
import type { SongTiming } from './useSongTiming';

interface FeedOptions {
  songs: readonly ReelSong[];
  boot: Boot;
  timing: SongTiming;
  words: ReelsWords;
}

/** The cards: which one is shown, how its quiz stands, and what the session (`utils/reelsSession.ts`) puts after it. */
export function useReelsFeed({ songs, boot, timing, words }: FeedOptions) {
  const songBySlug = useMemo(() => new Map(songs.map((s) => [s.slug, s])), [songs]);
  const [cards, setCards] = useState<FeedCard[]>(boot.session.cards);
  const [index, setIndex] = useState(0);
  const [ui, setUi] = useState<ReadonlyMap<FeedCard, CardUi>>(() => new Map());

  // The same, for code that runs after an await or a timer
  const live = useRef({ cards, index, ui });
  useEffect(() => {
    live.current = { cards, index, ui };
  });
  const session = useRef(boot.session);
  /** The furthest card reached: the groups up to it are what the next session keeps away from its start. */
  const reached = useRef(0);
  const started = useRef(false);
  /** Settings › Questions, for this session only; off, the learner only gets lines. */
  const [questions, setQuestionsShown] = useState(true);
  const asking = useRef(true);

  const indexNow = (): number => live.current.index;
  const cardAt = (i: number): FeedCard | undefined => live.current.cards[i];
  const uiOf = (card: FeedCard): CardUi | undefined => live.current.ui.get(card);
  const songOf = (i: number): ReelSong | null => {
    const card = live.current.cards[i];
    return card ? (songBySlug.get(card.slug) ?? null) : null;
  };

  const keep = (next: FeedSession) => {
    session.current = next;
    live.current.cards = next.cards;
    setCards(next.cards);
  };

  /** While listening, the unanswered questions from card `from` on are their lines. */
  const quieten = (next: FeedSession, from: number): FeedSession =>
    asking.current ? next : withoutQuestions(next, from, (card) => !!live.current.ui.get(card)?.open);

  const appendMore = () => {
    // The liked lines go round: from the first again, as new cards.
    if (boot.liked) {
      keep({ ...session.current, cards: [...session.current.cards, ...boot.liked.map((card) => ({ ...card }))] });
      return;
    }
    const next = moreCards(session.current, { knowledge: words.knownNow(), video: videoSlugs(songs), hearing: NO_HEARING, savedFrom: words.savedFromNow() });
    if (next.cards.length === session.current.cards.length) return;
    keep(quieten(next, session.current.cards.length));
  };
  const appendIfNeeded = (i: number) => {
    if (needsMore(i, live.current.cards.length)) appendMore();
  };

  /** Hearing questions not answered yet, from card `from` on, of songs whose timing is unsure are asked another way. */
  const dropUnsureHearing = (from: number) => {
    const unsure = new Set(songs.filter(timing.unsureOf).map((s) => s.slug));
    const next = replaceHearing(session.current, from, unsure, (card) => live.current.ui.has(card), Math.random);
    if (next === session.current) return;
    keep(next);
  };

  /** What was saved or met on a card counts on the card that takes its place. */
  const carryMemory = (before: readonly FeedCard[], after: readonly FeedCard[]) => {
    after.forEach((card, n) => {
      if (card === before[n]) return;
      const from = words.memoryOf(before[n]);
      const to = words.memoryOf(card);
      from.savedHere.forEach((id) => to.savedHere.add(id));
      from.met.forEach((id) => to.met.add(id));
    });
  };

  /** Off: every unanswered question is its line, also on a swipe back. On: the ones after the card on screen are the questions they were. */
  const setQuestions = (on: boolean) => {
    asking.current = on;
    setQuestionsShown(on);
    const before = session.current;
    const next = on ? withQuestions(before, live.current.index) : quieten(before, 0);
    if (next === before) return;
    carryMemory(before.cards, next.cards);
    keep(next);
    if (on) dropUnsureHearing(live.current.index + 1); // a timing may have turned out unsure meanwhile
  };

  /** Card `i` is the one on screen now; false when it already was, or is not there. */
  const show = (i: number): boolean => {
    if (i < 0 || i >= live.current.cards.length) return false;
    if (started.current && i === live.current.index) return false;
    started.current = true;
    live.current.index = i;
    reached.current = Math.max(reached.current, i);
    const shown = live.current.cards[i];
    const at = Date.now();
    session.current = markShown(session.current, [shown.key], at);
    void markGroupsSeen([shown.key], at).catch(() => undefined);
    setIndex(i);
    trace(`reel ${i + 1} ${shown.type}`);
    return true;
  };

  /** Choice `choice` of card `i`; null when it changes nothing (a line, an answered card, a choice already tried). */
  const answer = (i: number, choice: number) => {
    const card = live.current.cards[i];
    // a doubtful word is never graded: nothing is picked, logged or brought back
    if (!card || card.type === 'line' || !quizUsable(card)) return null;
    const result = answerQuiz(card, live.current.ui.get(card) ?? FRESH_UI, choice);
    if (!result) return null;
    const map = new Map(live.current.ui);
    map.set(card, result.ui);
    live.current.ui = map;
    setUi(map);
    if (result.first) {
      // The first answer decides (a right second try still counts as a miss): remember it, and bring a miss back soon.
      const at = Date.now();
      const wordId = card.answerPiece.wordId;
      if (wordId != null) {
        void recordWordQuiz(wordId, result.right, at).catch(() => undefined);
        void recordSongAnswer(wordId, result.right, new Date(at));
        session.current = recordQuizResult(session.current, wordId, result.right, at);
        if (card.type === 'remember') session.current = markReviewed(session.current, wordId, at);
      }
      if (!result.right) {
        keep(scheduleReturn(session.current, i, card, Math.random));
        dropUnsureHearing(i + 1); // the copy of a card passed before the video's length was known
      }
    }
    return { card, ...result };
  };

  /** The session's end (leaving, another screen over it, the app in the background): what it showed stays away next time. */
  const saveRecent = () => {
    const { cards: all } = live.current;
    if (all.length === 0 || !started.current) return;
    void setRecentKeys(lastKeysOf(all, reached.current)).catch(() => undefined);
  };

  return { songBySlug, cards, index, ui, indexNow, cardAt, uiOf, songOf, appendMore, appendIfNeeded, dropUnsureHearing, questions, setQuestions, show, answer, saveRecent };
}

export type ReelsFeed = ReturnType<typeof useReelsFeed>;
