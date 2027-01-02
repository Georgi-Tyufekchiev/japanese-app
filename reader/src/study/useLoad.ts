import { useEffect, useRef, useState } from 'react';

import { localDateString } from '@/services/srs/dates';

import { useDataStore } from './dataStore';

export type Loaded<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'failed'; message: string; retry?: () => void };

/** A tab hidden this long loads again when it comes back, whatever else happened (a safety net). */
export const STALE_AFTER_MS = 30 * 60_000;

/**
 * Whether a page coming back to the front loads again: the day turned since it loaded (the queues are per day), or it
 * was hidden for STALE_AFTER_MS. Changes to the data are not this rule's business: they bump the revision (a merge,
 * a link sync, the overlay's writes: dataChanges.ts).
 */
export function reloadOnReturn(loadedDay: string | null, hiddenAt: number | null, now: Date): boolean {
  if (loadedDay === null || loadedDay !== localDateString(now)) return true;
  return hiddenAt !== null && now.getTime() - hiddenAt >= STALE_AFTER_MS;
}

/**
 * Runs `load` when the view opens, when the data changes (a merge, a link sync, the overlay) and when the tab comes
 * back to the front on another day or after a long while (`reloadOnReturn`).
 */
export function useLoad<T>(load: () => Promise<T>): Loaded<T> {
  const revision = useDataStore((s) => s.revision);
  const [visible, setVisible] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: 'loading' });
  const loadedDay = useRef<string | null>(null);

  useEffect(() => {
    let hiddenAt: number | null = null;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt = Date.now();
        return;
      }
      if (reloadOnReturn(loadedDay.current, hiddenAt, new Date())) setVisible((v) => v + 1);
      hiddenAt = null;
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useEffect(() => {
    let active = true;
    loadedDay.current = localDateString(new Date());
    load().then(
      (value) => active && setLoaded({ state: 'ready', value }),
      (error: unknown) =>
        active &&
        setLoaded({ state: 'failed', message: error instanceof Error ? error.message : String(error), retry: () => setVisible((v) => v + 1) }),
    );
    return () => {
      active = false;
    };
    // `load` is a fresh closure each render; reload on the triggers above only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, visible]);

  return loaded;
}

/** A part of what a page loaded, for a hook that takes it (Today's queues for `useRounds`). */
export function loadedPart<T, U>(loaded: Loaded<T>, part: (value: T) => U): Loaded<U> {
  return loaded.state === 'ready' ? { state: 'ready', value: part(loaded.value) } : loaded;
}
