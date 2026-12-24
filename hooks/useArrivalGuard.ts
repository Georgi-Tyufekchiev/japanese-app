import { useCallback, useEffect, useRef } from 'react';

/** How long after a card arrives its answer can't be asked for: the second half of a double tap on the button before. */
export const ARRIVAL_GUARD_MS = 350;

/**
 * Next, or a rating, sits where the next card's Reveal or Show answer comes, so a double tap would answer for the
 * learner. Returns "did this card only just arrive?", to ignore that press. `card` names the card (null: none yet).
 * Nothing is drawn differently and no timer runs.
 */
export function useArrivalGuard(card: unknown): () => boolean {
  const arrivedAt = useRef(0);
  useEffect(() => {
    if (card !== null) arrivedAt.current = Date.now();
  }, [card]);
  return useCallback(() => Date.now() - arrivedAt.current < ARRIVAL_GUARD_MS, []);
}
