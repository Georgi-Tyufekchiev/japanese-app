import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { nextBurst, type Burst } from '@/components/Celebrate';
import type { QuestionAnswer } from '@/components/drills/question';
import { recordFlashcardReview, recordPracticeAnswer, setLeitnerStatus } from '@/services/db';
import { holdSync } from '@/services/sync';
import { useBrowserStore } from '@/store/browserStore';
import type { PracticeItem } from '@/types/practice';
import type { CardStyle } from '@/types/review';

/**
 * A practice session's answers, each saved as it is given (docs/practice.md 4):
 * - Flashcards and English → Japanese: a practice review (`review_log.practice = 1`; only a card's first rating of the
 *   day moves its memory, `holdSameDay`), Fine = Good, Forgot = Again.
 * - Readings, Listening, Fill the gap and Compounds: a `practice_log` row (Compounds one per kanji written); a missed
 *   compound kanji also goes back to Starting, as the Compounds drill always did.
 * Writes run one after another, so a quick next answer never meets an open transaction. A sync from the other device
 * waits while the session is open (`holdSync`), and until the last write is in after it closes, so ✕ loses nothing.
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

  const save = useCallback(async (item: PracticeItem, answer: QuestionAnswer, extra: AnswerExtra) => {
    switch (item.format) {
      case 'flashcards':
      case 'produce':
        await recordFlashcardReview(item.card.kind, item.card.refId, answer.correct ? 'good' : 'again', {
          practice: true,
          produce: item.card.produce,
          style: extra.style,
          durationMs: extra.durationMs,
        });
        return;
      case 'reading':
      case 'listening':
        await recordPracticeAnswer({ format: item.format, wordId: item.item.word.id, correct: answer.correct });
        return;
      case 'cloze':
        await recordPracticeAnswer({
          format: 'cloze',
          wordId: item.item.word.id,
          kanjiId: item.item.target.id,
          correct: answer.correct,
        });
        return;
      case 'compounds': {
        const kanji = item.item.kanji.find((k) => k.id === answer.kanjiId);
        await recordPracticeAnswer({
          format: 'compounds',
          wordId: item.item.word.id,
          kanjiId: kanji?.id ?? null,
          correct: answer.correct,
        });
        if (!answer.correct && kanji && kanji.leitnerBox !== 1) {
          await setLeitnerStatus(kanji.id, 1);
          notifyProgressChanged();
        }
        return;
      }
    }
  }, [notifyProgressChanged]);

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

export interface AnswerExtra {
  /** Cards: the style the card was asked in. */
  style?: CardStyle;
  /** Cards: how long the card was shown before it was rated. */
  durationMs?: number;
}
