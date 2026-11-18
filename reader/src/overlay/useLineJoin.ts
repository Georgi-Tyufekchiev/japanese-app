import { useEffect, useMemo, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { joinLines, type LineTiming } from '@/utils/lineJoin';

import { canExtend, joinedEnglish, joinRange, NO_JOIN_EXTRA, type JoinExtra } from './lineJoin';
import { breakDownText } from './track';

/** What a line's card knows about the sentence the line is part of (docs/breakdown.md 7.7). */
export interface LineJoin {
  /** The line is part of a longer sentence: the card offers "Show the whole sentence". */
  offered: boolean;
  /** The learner asked for the whole sentence. */
  shown: boolean;
  /** The joined lines' texts, in order: the card marks where each line ends. */
  texts: string[];
  /** The joined text broken down; null while it is read, or when it could not be. */
  joined: SentenceBreakdown | null;
  failed: boolean;
  /** The joined lines' English (null when a line has none). */
  english: string | null;
  show: () => void;
  hide: () => void;
  /** Lyrics only: add the line before or after by hand (null when it can't be added, or not a song). */
  addBefore: (() => void) | null;
  addAfter: (() => void) | null;
}

/** The learner's choices for one card: they belong to the line whose card is open, and go when another opens. */
interface Asked {
  index: number | null;
  shown: boolean;
  extra: JoinExtra;
}

/**
 * The whole sentence across lines for the open card (`index`, the panel's explained line): an offer, never an automatic
 * join (a bare て-request reads as half a sentence). On "Show the whole sentence" the joined text (`joinLines`) is broken
 * down through the same `breakdown` call and cache as the track. `byHand` (lyrics) adds "＋ previous line" / "＋ next
 * line". Saved and mined lines stay single lines.
 */
export function useLineJoin(
  index: number | null,
  lines: readonly (SentenceBreakdown | null)[],
  timings: readonly LineTiming[],
  english: readonly (string | null | undefined)[],
  byHand = false,
): LineJoin {
  const [asked, setAsked] = useState<Asked>({ index: null, shown: false, extra: NO_JOIN_EXTRA });
  const [joined, setJoined] = useState<{ text: string; line: SentenceBreakdown | null } | null>(null);
  const mine = asked.index === index ? asked : { index, shown: false, extra: NO_JOIN_EXTRA };

  const range = useMemo(() => (index === null ? null : joinRange(lines, timings, index, mine.extra)), [index, lines, timings, mine.extra]);
  const texts = useMemo(() => (range ? lines.slice(range.start, range.end).map((line) => line?.text ?? '') : []), [lines, range]);
  const text = texts.length > 1 ? joinLines(texts) : '';
  const shown = mine.shown && text !== '';

  useEffect(() => {
    if (!shown || joined?.text === text) return;
    let live = true;
    breakDownText(text)
      .then((line) => live && setJoined({ text, line }))
      .catch(() => live && setJoined({ text, line: null }));
    return () => {
      live = false;
    };
  }, [shown, text, joined]);

  const room = range ? canExtend(lines, timings, range) : { before: false, after: false };
  const ready = joined?.text === text ? joined : null;
  const add = (side: keyof JoinExtra) => () =>
    setAsked({ index, shown: true, extra: { ...mine.extra, [side]: mine.extra[side] + 1 } });
  return {
    offered: texts.length > 1,
    shown,
    texts,
    joined: shown ? (ready?.line ?? null) : null,
    failed: shown && !!ready && !ready.line,
    english: range ? joinedEnglish(english, range) : null,
    show: () => setAsked({ index, shown: true, extra: mine.extra }),
    hide: () => setAsked({ index, shown: false, extra: NO_JOIN_EXTRA }),
    addBefore: byHand && room.before ? add('before') : null,
    addAfter: byHand && room.after ? add('after') : null,
  };
}
