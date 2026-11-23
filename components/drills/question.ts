import type { ReactNode } from 'react';

/** One graded answer from a question: Compounds give one per kanji written (`kanjiId`), the others one per item. */
export interface QuestionAnswer {
  correct: boolean;
  /** Compounds: the kanji just written. */
  kanjiId?: number;
}

/**
 * What every practice question takes (docs/practice.md 4). Questions are UI only: they report each answer and when
 * the learner moves on, and the screen saves (`usePracticeAnswers`). A screen remounts the question for each item
 * (a `key`), so nothing carries over. `header` is drawn at the top of the question, so a question with a canvas can
 * measure it (`useCanvasFit`).
 */
export interface QuestionProps<T> {
  item: T;
  header: ReactNode;
  /** The session's last item: Next reads Finish. */
  last: boolean;
  onAnswer: (answer: QuestionAnswer) => void;
  onNext: () => void;
}
