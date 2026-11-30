import { useCallback } from 'react';

import type { QuestionAnswer } from '@/components/drills/question';
import { useSessionAnswers } from '@/hooks/useSessionAnswers';
import { savePracticeAnswer, type PracticeAnswerExtra } from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import type { PracticeItem } from '@/types/practice';

/**
 * A practice session's answers (`useSessionAnswers`), each saved by `savePracticeAnswer` (docs/practice.md 4: a
 * practice review for the card formats, a `practice_log` row for the others, a missed compound kanji back to Starting,
 * which tells the browser its progress changed).
 */
export function usePracticeAnswers() {
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);

  const save = useCallback(
    async (item: PracticeItem, answer: QuestionAnswer, extra: AnswerExtra | undefined) => {
      const { reset } = await savePracticeAnswer(item, answer, extra ?? {});
      if (reset) notifyProgressChanged();
    },
    [notifyProgressChanged],
  );

  return useSessionAnswers<PracticeItem, AnswerExtra>(save);
}

/** Cards: the style the card was asked in, and how long it was shown before it was rated. */
export type AnswerExtra = PracticeAnswerExtra;
