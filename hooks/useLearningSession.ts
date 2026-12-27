import { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  finishLearningSession,
  recordLearningAnswer,
  startLearningQuestion,
  startLearningSession,
  type LearningKind,
  type LearningOutcome,
} from '@/services/learningSessions';

/** Local, best effort practice tracking. Call `start` when the first prompt is visible. */
export function useLearningSession(kind: LearningKind) {
  const token = useRef<string | null>(null);
  const start = useCallback(() => {
    if (!token.current) token.current = startLearningSession(kind);
    return token.current;
  }, [kind]);
  const startQuestion = useCallback(() => {
    const id = token.current ?? start();
    startLearningQuestion(id);
  }, [start]);
  const answer = useCallback((feature: string, correct: boolean) => {
    if (token.current) recordLearningAnswer(token.current, feature, correct);
  }, []);
  const finish = useCallback((outcome: LearningOutcome = 'completed') => {
    if (token.current) finishLearningSession(token.current, outcome);
    token.current = null;
  }, []);
  useEffect(
    () => () => {
      if (token.current) finishLearningSession(token.current, 'abandoned');
      token.current = null;
    },
    [],
  );
  return useMemo(() => ({ start, startQuestion, answer, finish }), [start, startQuestion, answer, finish]);
}
