import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getDashboardStats } from '@/services/db';
import type { DashboardStats } from '@/types/kanji';

/**
 * Loads the kanji totals (JLPT levels, writing boxes, kanji started) and refetches each time the screen gains focus
 * (e.g. after a backup restore) and when `revision` changes while it has focus (a change made away from the screen
 * is read on its next focus, which loads anyway); `reload` fetches again on demand (a Retry button).
 */
export function useDashboardStats(revision = 0): {
  stats: DashboardStats | null;
  error: string | null;
  reload: () => void;
} {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(() => {
    let active = true;
    getDashboardStats()
      .then((result) => {
        if (!active) return;
        setStats(result);
        setError(null);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, []);

  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      const cancel = load();
      return () => {
        focused.current = false;
        cancel();
      };
    }, [load]),
  );
  // A change made on this screen (e.g. kanji moved to another box) or a retry: load again without waiting for focus.
  // The first run is the focus effect's; a change while the screen is away waits for its focus.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return undefined;
    }
    if (!focused.current) return undefined;
    return load();
  }, [load, revision, attempt]);

  const reload = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  return { stats, error, reload };
}
