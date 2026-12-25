import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { describeMet, hasSongs, loadSongCounts, type MetDetail, type SongCountsData } from '@/services/db/songCounts';
import type { MetKind } from '@/utils/songCounts';

export type SongCountsState =
  /** Not yet known whether there are songs. */
  | { status: 'checking' }
  | { status: 'none' }
  | { status: 'reading' }
  | { status: 'ready'; data: SongCountsData }
  | { status: 'failed' };

/**
 * The songs' figures, read on focus and when `revision` changes while focused. What is already shown stays while it is
 * read again.
 */
export function useSongCounts(revision = 0): { state: SongCountsState; reload: () => void } {
  const [state, setState] = useState<SongCountsState>({ status: 'checking' });
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const show = (next: SongCountsState) => {
        if (active) setState(next);
      };
      hasSongs()
        .then(async (any) => {
          if (!any) return show({ status: 'none' });
          if (active) setState((now) => (now.status === 'ready' ? now : { status: 'reading' }));
          const data = await loadSongCounts();
          show(data ? { status: 'ready', data } : { status: 'none' });
        })
        .catch((e: unknown) => {
          console.warn('The songs were not counted', e);
          show({ status: 'failed' });
        });
      return () => {
        active = false;
      };
      // A retry or a change while the screen is open reads again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [revision, attempt]),
  );

  return { state, reload: useCallback(() => setAttempt((n) => n + 1), []) };
}

export type MetDetails = Partial<Record<MetKind, Map<string, MetDetail>>>;

/**
 * What the rows show of the items asked for, by kind. A kind asked before keeps its rows while it is read again; null
 * until the first answer.
 */
export function useMetDetails(wanted: Partial<Record<MetKind, readonly string[]>>): MetDetails | null {
  const [details, setDetails] = useState<MetDetails | null>(null);
  const request = JSON.stringify(wanted);

  useEffect(() => {
    let active = true;
    const kinds = Object.entries(JSON.parse(request) as Partial<Record<MetKind, string[]>>) as [MetKind, string[]][];
    if (kinds.length === 0) return undefined;
    Promise.all(kinds.map(async ([kind, keys]) => [kind, await describeMet(kind, keys)] as const))
      .then((found) => {
        if (active) setDetails((now) => ({ ...now, ...(Object.fromEntries(found) as MetDetails) }));
      })
      .catch((e: unknown) => console.warn('The rows could not be read', e));
    return () => {
      active = false;
    };
  }, [request]);

  return details;
}
