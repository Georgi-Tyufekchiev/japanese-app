import { useRef, useState } from 'react';

import { setReelsCues } from '@/services/db/deviceState';
import type { FeedCard } from '@/utils/reelsFeed';
import { cueDone, cueShown, pickCue, type Cue, type CueKind, type CueState } from '@/utils/reelsCues';

/** The first-time cue of the card on screen (`utils/reelsCues.ts`); what was seen is kept on this phone. */
export function useReelsCues(initial: CueState) {
  const [shown, setShown] = useState<{ card: FeedCard; cue: Cue } | null>(null);
  const state = useRef(initial);

  const keep = (next: CueState) => {
    if (next === state.current) return;
    state.current = next;
    void setReelsCues(JSON.stringify(next)).catch(() => undefined);
  };

  /** Card `card` is on screen: its cue, if one is due. A question never has one. */
  const show = (card: FeedCard | undefined, line: Parameters<typeof pickCue>[1]) => {
    const cue = card?.type === 'line' ? pickCue(state.current, line) : null;
    setShown(card && cue ? { card, cue } : null);
    if (cue) keep(cueShown(state.current, cue.kind));
  };

  /** The learner did it: never again, and the one on screen goes. */
  const done = (kind: CueKind) => {
    keep(cueDone(state.current, kind));
    setShown((now) => (now?.cue.kind === kind ? null : now));
  };

  return { shown, show, done };
}
