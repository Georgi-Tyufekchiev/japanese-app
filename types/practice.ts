import type { ClozeItem, CompoundItem, Flashcard, ListeningItem, ReadingItem } from '@/types/review';

/**
 * Practice answers kept in user.db `practice_log` (docs/practice.md 5): the formats with no card of their own.
 * Flashcards and English -> Japanese are cards, so their practice answers stay in review_log (`practice = 1`).
 */
export type PracticeLogFormat = 'reading' | 'listening' | 'cloze' | 'compounds';

export const PRACTICE_LOG_FORMATS: readonly PracticeLogFormat[] = ['reading', 'listening', 'cloze', 'compounds'];

export function isPracticeLogFormat(value: unknown): value is PracticeLogFormat {
  return typeof value === 'string' && (PRACTICE_LOG_FORMATS as readonly string[]).includes(value);
}

/**
 * What a `practice_log` row records: a Practice format, or `'grammar'`, the lesson grammar drill (docs/grammar-drill.md),
 * whose rows name a grammar pattern instead of a word or kanji. Grammar is not a Practice format: the Practice sheet and
 * the reader's drills never see it. `'song'`: a word answered in Reels or the gap game (docs/songs.md 13.7), only so that
 * the day counts: Practice and its misses never see it either.
 */
export type PracticeLogKind = PracticeLogFormat | 'grammar' | 'song';

export function isPracticeLogKind(value: unknown): value is PracticeLogKind {
  return value === 'grammar' || value === 'song' || isPracticeLogFormat(value);
}

/** One answer as backups and syncs carry it: the kanji by literal, like the review log. */
export interface PracticeLogEntry {
  format: PracticeLogKind;
  /** Fill the gap: the hidden kanji; Compounds: the kanji written. */
  literal: string | null;
  /** The word asked. */
  wordId: number | null;
  /** Grammar rows only (backup v17+): the pattern drilled (`utils/grammarPatterns.ts` id). Absent on every other row. */
  patternId?: string;
  correct: boolean;
  /** ISO 8601 UTC, as `toISOString()` writes it. */
  answeredAt: string;
}

/** One item of a built practice session (`buildPracticeSession`), tagged by its format. */
export type PracticeItem =
  | { format: 'flashcards'; card: Flashcard }
  | { format: 'produce'; card: Flashcard }
  | { format: 'reading'; item: ReadingItem }
  | { format: 'listening'; item: ListeningItem }
  | { format: 'cloze'; item: ClozeItem }
  | { format: 'compounds'; item: CompoundItem };
