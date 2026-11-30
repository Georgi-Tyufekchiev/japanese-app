import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { nextBurst, type Burst } from '@/components/Celebrate';
import type { QuestionAnswer } from '@/components/drills/question';
import { holdSync } from '@/services/sync';

/**
 * A session's answers, each saved as it is given by `save` (a practice session's `savePracticeAnswer`, the grammar
 * drill's `practice_log` row). Writes run one after another, so a quick next answer never meets an open transaction. A
 * sync from the other device waits while the session is open (`holdSync`), and until the last write is in after it
 * closes, so ✕ loses nothing. Each answer also gets its haptic and its burst (`burst`, for `FeedbackBurst`).
 */
export function useSessionAnswers<T, E = undefined>(save: (item: T, answer: QuestionAnswer, extra: E | undefined) => Promise<void>) {
  const [burst, setBurst] = useState<Burst | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  // The latest `save`, so a screen may pass a new function on every render.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    const release = holdSync();
    return () => {
      void writes.current.finally(release);
    };
  }, []);

  const answer = useCallback((item: T, given: QuestionAnswer, extra?: E) => {
    void Haptics.notificationAsync(
      given.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
    setBurst((b) => nextBurst(b, given.correct, b?.id ?? 0));
    writes.current = writes.current
      .then(() => saveRef.current(item, given, extra))
      .catch((e: unknown) => {
        Alert.alert('Could not save this answer', e instanceof Error ? e.message : String(e));
      });
  }, []);

  return { answer, burst };
}
