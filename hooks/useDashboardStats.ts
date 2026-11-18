import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getDashboardStats } from '@/services/db';
import type { DashboardStats } from '@/types/kanji';

/**
 * Loads the kanji totals (JLPT levels, writing boxes, kanji started) and refetches each time the screen gains focus
 * (e.g. after a backup restore) and whenever `revision` changes; `reload` fetches again on demand (a Retry button).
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

  useFocusEffect(load);
  // A change made on this screen (e.g. kanji moved to another box) or a retry: load again without waiting for focus.
  // The first run is the focus effect's.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return undefined;
    }
    return load();
  }, [load, revision, attempt]);

  const reload = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  return { stats, error, reload };
}
