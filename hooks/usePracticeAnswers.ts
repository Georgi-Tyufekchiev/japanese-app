import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { nextBurst, type Burst } from '@/components/Celebrate';
import type { QuestionAnswer } from '@/components/drills/question';
import { savePracticeAnswer, type PracticeAnswerExtra } from '@/services/db';
import { holdSync } from '@/services/sync';
import { useBrowserStore } from '@/store/browserStore';
import type { PracticeItem } from '@/types/practice';

/**
 * A practice session's answers, each saved as it is given (`savePracticeAnswer`, docs/practice.md 4: a practice review
 * for the card formats, a `practice_log` row for the others, a missed compound kanji back to Starting). Writes run
 * one after another, so a quick next answer never meets an open transaction. A sync from the other device waits while the session is open (`holdSync`), and until the last write is in after it closes, so ✕ loses nothing.
 * Each answer also gets its haptic and its burst (`burst`, for `FeedbackBurst`).
 */
export function usePracticeAnswers() {
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);
  const [burst, setBurst] = useState<Burst | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const release = holdSync();
    return () => {
      void writes.current.finally(release);
    };
  }, []);

  const save = useCallback(
    async (item: PracticeItem, answer: QuestionAnswer, extra: AnswerExtra) => {
      const { reset } = await savePracticeAnswer(item, answer, extra);
      if (reset) notifyProgressChanged();
    },
    [notifyProgressChanged],
  );

  const answer = useCallback(
    (item: PracticeItem, given: QuestionAnswer, extra: AnswerExtra = {}) => {
      void Haptics.notificationAsync(
        given.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
      );
      setBurst((b) => nextBurst(b, given.correct, b?.id ?? 0));
      writes.current = writes.current
        .then(() => save(item, given, extra))
        .catch((e: unknown) => {
          Alert.alert('Could not save this answer', e instanceof Error ? e.message : String(e));
        });
    },
    [save],
  );

  return { answer, burst };
}

/** Cards: the style the card was asked in, and how long it was shown before it was rated. */
export type AnswerExtra = PracticeAnswerExtra;
