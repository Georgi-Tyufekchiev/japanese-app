/**
 * Practice answers kept in user.db `practice_log` (docs/practice.md 5): the formats with no card of their own.
 * Flashcards and English -> Japanese are cards, so their practice answers stay in review_log (`practice = 1`).
 */
export type PracticeLogFormat = 'reading' | 'listening' | 'cloze' | 'compounds';

export const PRACTICE_LOG_FORMATS: readonly PracticeLogFormat[] = ['reading', 'listening', 'cloze', 'compounds'];

export function isPracticeLogFormat(value: unknown): value is PracticeLogFormat {
  return typeof value === 'string' && (PRACTICE_LOG_FORMATS as readonly string[]).includes(value);
}

/** One answer as backups and syncs carry it: the kanji by literal, like the review log. */
export interface PracticeLogEntry {
  format: PracticeLogFormat;
  /** Fill the gap: the hidden kanji; Compounds: the kanji written. */
  literal: string | null;
  /** The word asked. */
  wordId: number | null;
  correct: boolean;
  /** ISO 8601 UTC, as `toISOString()` writes it. */
  answeredAt: string;
}
