import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getDashboardStats } from '@/services/db';
import type { DashboardStats } from '@/types/kanji';

/** Loads dashboard stats and refetches each time the screen gains focus (e.g. after a backup restore). */
export function useDashboardStats(): { stats: DashboardStats | null; error: string | null } {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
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
    }, []),
  );

  return { stats, error };
}
