import { create } from 'zustand';

import type { RoundId } from '../actions';

/**
 * Ctrl+K's "Start flashcards" and the like (docs/pc-redesign.md P8). A round is started by the page that holds the
 * queues' facts (Today or Practice, `useRounds`), so the palette leaves a request here and opens that page, which
 * starts the round once its facts are read. A request that nobody took within a few seconds is stale and ignored.
 */
export const REQUEST_TTL_MS = 10_000;

export interface RoundRequest {
  round: RoundId;
  /** What the round is called, for the message when there is nothing to start. */
  what: string;
  at: number;
}

interface RequestStore {
  pending: RoundRequest | null;
  /** A short message about a request that could not start. */
  notice: string | null;
  ask: (round: RoundId, what: string) => void;
  /** Takes the request, if it is still fresh. */
  take: (now?: number) => RoundRequest | null;
  say: (message: string | null) => void;
}

export const useRoundRequest = create<RequestStore>((set, get) => ({
  pending: null,
  notice: null,
  ask: (round, what) => set({ pending: { round, what, at: Date.now() }, notice: null }),
  take: (now = Date.now()) => {
    const request = get().pending;
    if (!request) return null;
    set({ pending: null });
    return now - request.at <= REQUEST_TTL_MS ? request : null;
  },
  say: (notice) => set({ notice }),
}));
