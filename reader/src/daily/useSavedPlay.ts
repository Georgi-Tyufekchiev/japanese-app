import { useCallback, useEffect, useRef, useState } from 'react';

import { getDailyResults, saveDailyResult } from '@/services/db/daily';
import type { DailyGame, DailyLevel } from '@/types/daily';

import { useDataStore } from '../study/dataStore';

export interface SavedPlay {
  solved: boolean;
  finished: boolean;
  score: number;
  result: string;
}

export type PlayState<P> =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  /** The level has no puzzle today. */
  | { kind: 'none' }
  | { kind: 'ready'; play: P; update: (next: P) => void };

/**
 * A game's play for one day and level: the saved result if there is one (it holds the puzzle, so it shows as it was),
 * else a new puzzle. Every move is saved at once (`daily_results`, docs/daily-games.md 7); open views reload when a game
 * finishes or is won, so the coins and the tiles follow.
 */
export function useSavedPlay<P>(options: {
  game: DailyGame;
  day: string;
  level: DailyLevel;
  parse: (json: string) => P | null;
  create: () => Promise<P | null>;
  toResult: (play: P) => SavedPlay;
}): PlayState<P> {
  const { game, day, level } = options;
  const changed = useDataStore((s) => s.changed);
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'failed'; message: string } | { kind: 'none' } | { kind: 'ready'; play: P }>({ kind: 'loading' });
  const latest = useRef(options);
  latest.current = options;
  const last = useRef<{ solved: boolean; finished: boolean } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    (async () => {
      const [saved] = (await getDailyResults(day, day)).filter((r) => r.game === game && r.level === level);
      const play = (saved && latest.current.parse(saved.result)) ?? (await latest.current.create());
      if (!active) return;
      if (saved) last.current = { solved: saved.solved, finished: saved.finishedAt !== null };
      setState(play === null ? { kind: 'none' } : { kind: 'ready', play });
    })().catch((e: unknown) => active && setState({ kind: 'failed', message: e instanceof Error ? e.message : String(e) }));
    return () => {
      active = false;
    };
  }, [game, day, level]);

  const update = useCallback(
    (next: P) => {
      setState({ kind: 'ready', play: next });
      const saved = latest.current.toResult(next);
      const before = last.current;
      last.current = { solved: saved.solved, finished: saved.finished };
      // One save after another, so a quick run of moves is stored in the order it was played.
      queue.current = queue.current
        .then(() => saveDailyResult({ game, day, level, solved: saved.solved, score: saved.score, result: saved.result, finished: saved.finished }))
        .then(() => {
          if (!before || before.solved !== saved.solved || before.finished !== saved.finished) changed();
        })
        .catch(() => undefined);
    },
    [game, day, level, changed],
  );

  return state.kind === 'ready' ? { kind: 'ready', play: state.play, update } : state;
}
