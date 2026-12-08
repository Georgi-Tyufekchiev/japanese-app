import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { loadStatsPage, type StatsPageData } from '@/services/db/statsPage';

/**
 * Loads the Stats page's figures each time the screen gains focus and when `revision` changes while it has focus (a
 * sync, a restore or a new day; a change made away from the screen is read on its next focus); `reload` fetches again
 * on demand (the Retry button). Same shape as `useDashboardStats`.
 */
export function useStatsPage(revision = 0): { data: StatsPageData | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<StatsPageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(() => {
    let active = true;
    loadStatsPage()
      .then((result) => {
        if (!active) return;
        setData(result);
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
  // A retry or a change while the screen is open: the first run is the focus effect's.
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

  return { data, error, reload };
}
