import { useCallback, useEffect, useRef } from 'react';

import { savePracticeAnswer, type PracticeAnswerGiven } from '@/services/db/practice';
import type { PracticeItem } from '@/types/practice';
import type { PracticeSource } from '@/types/review';

import { holdLinkSync } from '../../link/hold';
import { useDataStore } from '../dataStore';

/**
 * A drill's answers, each saved as it is given, as the phone's Practice saves them (`savePracticeAnswer`,
 * docs/practice.md 4): a `practice_log` row (the day counts for the streak and Tama's journey, a miss comes first next
 * time), and a missed compound kanji back to Starting. Writes run one after another; a link sync from KanjiApp waits
 * while the drill is open and until the last write is in (the phone's holdSync), so Esc loses nothing. `onError`
 * should be stable (a state setter).
 */
export function usePracticeWrites(onError: (message: string) => void): (item: PracticeItem, answer: PracticeAnswerGiven) => void {
  const changed = useDataStore((s) => s.changed);
  const writes = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const release = holdLinkSync();
    return () => void writes.current.finally(release);
  }, []);

  return useCallback(
    (item, answer) => {
      writes.current = writes.current
        .then(async () => {
          const { reset } = await savePracticeAnswer(item, answer);
          if (reset) changed();
        })
        .catch((e: unknown) => onError(`This answer couldn’t be saved: ${e instanceof Error ? e.message : String(e)}`));
    },
    [changed, onError],
  );
}

/** What an empty round says: the started kanji's words need a kanji written first; My words and lists need words. */
export const emptyDrillText = (source: PracticeSource | null): string =>
  !source || source.kind === 'started' ? 'Review some kanji first.' : 'No words to practise here yet.';
