import { useEffect, useState } from 'react';

import { useExplain } from '@/services/explain';
import { getSongReviewEntries, useReviewVersion, type TranslationEntry } from '@/services/songReviews';

/** One bulk lookup for the playing song. Swiping between its lyrics needs no database calls. */
export function useSongReviewEntries(songId: number | undefined, source?: unknown) {
  const version = useReviewVersion();
  const answers = useExplain((state) => state.version);
  const [rows, setRows] = useState<ReadonlyMap<number, TranslationEntry>>(new Map());
  useEffect(() => {
    let active = true;
    if (songId !== undefined) {
      getSongReviewEntries(songId).then((entries) => {
        if (active) setRows(new Map(entries.map((entry) => [entry.i, entry])));
      }).catch(() => { if (active) setRows(new Map()); });
    }
    return () => { active = false; };
  }, [songId, source, version, answers]);
  return (i: number, text: string) => {
    const row = rows.get(i);
    return row && row.songId === songId && row.text === text ? row : undefined;
  };
}
