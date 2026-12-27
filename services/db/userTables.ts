import { kanjiIdFromLiteral } from '@/types/kanji';

import type { BackupSnapshot } from './backupFormat';
import type { BindValue } from './dbTypes';
import { DEVICE_LOCAL_SETTINGS } from './syncMerge';

/**
 * The rows a snapshot stores in user.db, table by table: what a restore inserts (`importUserDataSnapshot`) and what a
 * sync's diff compares the tables with (`syncDiff.ts`), so the two can never store a snapshot differently.
 */

/** A table's columns, in the order of its rows below. */
export const TABLE_COLUMNS = {
  writing_progress: ['kanji_id', 'box', 'updated_at', 'stability', 'difficulty', 'state', 'reps', 'lapses', 'last_review', 'due_date', 'manual_memory'],
  srs_cards: ['kind', 'ref_id', 'repetition', 'interval', 'ease_factor', 'due_date', 'lapses', 'created_at', 'last_reviewed_at', 'stability', 'difficulty', 'state'],
  review_log: ['kanji_id', 'word_id', 'mode', 'grade', 'reviewed_at', 'duration_ms', 'hint_used', 'practice', 'style'],
  custom_sentences: ['kanji_id', 'sentence_ja', 'sentence_en', 'created_at', 'updated_at'],
  kanji_notes: ['kanji_id', 'note', 'updated_at'],
  word_notes: ['word_id', 'note', 'updated_at'],
  breakdown_history: ['text', 'created_at', 'viewed_at'],
  mined_sentences: [
    'key',
    'text',
    'translation',
    'translation_by',
    'card',
    'word_id',
    'source_kind',
    'source_ref',
    'source_title',
    'start_ms',
    'end_ms',
    'created_at',
    'updated_at',
  ],
  daily_results: ['game', 'day', 'level', 'solved', 'score', 'result', 'finished_at', 'updated_at'],
  lesson_notes: ['preset', 'lesson', 'key', 'kind', 'position', 'word_id', 'text', 'example', 'updated_at'],
  practice_log: ['format', 'word_id', 'kanji_id', 'pattern_id', 'correct', 'answered_at'],
  my_words: ['word_id', 'added_at'],
  word_states: ['word_id', 'state', 'updated_at'],
  settings: ['key', 'value', 'updated_at'],
  sync_tombstones: ['entity', 'key', 'deleted_at'],
  translation_decisions: ['key', 'revision', 'parent_revision', 'kind', 'text', 'basis', 'dismissed', 'original', 'conflict', 'alternative'],
} as const;

export type UserTable = keyof typeof TABLE_COLUMNS;
export type Row = BindValue[];

/** A list as stored: its row (the id is the device's) and its items, `[kanji_id | word_id, added_at]`. */
export interface ListRows {
  name: string;
  createdAt: string;
  /** Null when the list has kept the name it was made with. */
  namedAt: string | null;
  kanji: Row[];
  words: Row[];
}

export type TableRows = Record<UserTable, Row[]> & { lists: ListRows[] };

/**
 * How a snapshot's references become ids: a kanji's literal and a word id, each null when this dictionary lacks it
 * (its records are skipped, as a restore skips them).
 */
export interface RefResolver {
  kanji(literal: string): number | null;
  word(wordId: number): number | null;
}

/** Every reference as it is (the rows a device already holds, read back: nothing to skip). */
export const KEEP_REFS: RefResolver = { kanji: kanjiIdFromLiteral, word: (wordId) => wordId };

/** A backed-up reference: kanji literal or word id. */
function refResolver(refs: RefResolver) {
  return (entry: { literal: string | null; wordId: number | null }) =>
    entry.literal !== null
      ? { kanjiId: refs.kanji(entry.literal), wordId: null }
      : { kanjiId: null, wordId: entry.wordId === null ? null : refs.word(entry.wordId) };
}

/** The `writing_progress` and `srs_cards` rows of `snapshot` alone (`snapshotRows` makes them the same way). */
export function memoryRows(snapshot: Pick<BackupSnapshot, 'leitner' | 'srsCards'>, refs: RefResolver): { writing: Row[]; cards: Row[] } {
  const resolveRef = refResolver(refs);
  const writing: Row[] = [];
  for (const entry of snapshot.leitner) {
    const id = refs.kanji(entry.literal);
    if (id === null) continue;
    writing.push([
      id,
      entry.box,
      entry.updatedAt,
      entry.memory?.stability ?? null,
      entry.memory?.difficulty ?? null,
      entry.memory?.state ?? null,
      entry.memory?.reps ?? 0,
      entry.memory?.lapses ?? 0,
      entry.memory?.lastReview ?? null,
      entry.memory?.dueDate ?? null,
      entry.manualMemory ? JSON.stringify(entry.manualMemory) : null,
    ]);
  }

  const cards: Row[] = [];
  for (const card of snapshot.srsCards) {
    const ref = resolveRef(card);
    const refId = ref.kanjiId ?? ref.wordId;
    if (refId === null) continue;
    cards.push([
      card.kind,
      refId,
      Math.round(card.repetition),
      Math.round(card.interval),
      card.easeFactor,
      card.dueDate,
      Math.round(card.lapses),
      card.createdAt,
      card.lastReviewedAt,
      card.memory?.stability ?? null,
      card.memory?.difficulty ?? null,
      card.memory?.state ?? null,
    ]);
  }

  return { writing, cards };
}

/** The rows `snapshot` stores, as `importUserDataSnapshot` inserts them (the settings that stay per device left out). */
export function snapshotRows(snapshot: BackupSnapshot, refs: RefResolver): TableRows {
  const resolveRef = refResolver(refs);
  const { writing, cards } = memoryRows(snapshot, refs);

  const reviews: Row[] = [];
  for (const entry of snapshot.reviewLog) {
    const ref = resolveRef(entry);
    if (ref.kanjiId === null && ref.wordId === null) continue;
    reviews.push([
      ref.kanjiId,
      ref.wordId,
      entry.mode,
      Math.round(entry.grade),
      entry.reviewedAt,
      entry.durationMs,
      entry.hintUsed ? 1 : 0,
      entry.practice ? 1 : 0,
      entry.style,
    ]);
  }

  const sentences: Row[] = [];
  for (const sentence of snapshot.customSentences) {
    const id = refs.kanji(sentence.literal);
    if (id === null) continue;
    sentences.push([id, sentence.sentenceJa, sentence.sentenceEn, sentence.createdAt, sentence.updatedAt]);
  }

  const lists: ListRows[] = snapshot.customLists.map((list) => {
    const kanji: Row[] = [];
    for (const [i, literal] of list.kanji.entries()) {
      const id = refs.kanji(literal);
      if (id !== null) kanji.push([id, list.kanjiAddedAt[i] ?? list.createdAt]);
    }
    const words: Row[] = [];
    for (const [i, wordId] of list.words.entries()) {
      const id = refs.word(wordId);
      if (id !== null) words.push([id, list.wordsAddedAt[i] ?? list.createdAt]);
    }
    return { name: list.name, createdAt: list.createdAt, namedAt: list.namedAt === list.createdAt ? null : list.namedAt, kanji, words };
  });

  const kanjiNotes: Row[] = [];
  for (const entry of snapshot.kanjiNotes) {
    const id = refs.kanji(entry.literal);
    if (id !== null) kanjiNotes.push([id, entry.note, entry.updatedAt]);
  }
  const wordNotes: Row[] = [];
  for (const entry of snapshot.wordNotes) {
    const id = refs.word(entry.wordId);
    if (id !== null) wordNotes.push([id, entry.note, entry.updatedAt]);
  }
  const myWords: Row[] = [];
  for (const entry of snapshot.myWords) {
    const id = refs.word(entry.wordId);
    if (id !== null) myWords.push([id, entry.addedAt]);
  }
  const wordStates: Row[] = [];
  for (const entry of snapshot.wordStates) {
    const id = refs.word(entry.wordId);
    if (id !== null) wordStates.push([id, entry.state, entry.updatedAt]);
  }

  return {
    writing_progress: writing,
    srs_cards: cards,
    review_log: reviews,
    custom_sentences: sentences,
    lists,
    kanji_notes: kanjiNotes,
    word_notes: wordNotes,
    breakdown_history: snapshot.breakdownHistory.map((entry) => [entry.text, entry.createdAt, entry.viewedAt]),
    // A line stays even if its word isn't in this dictionary: it's the learner's own. It keeps its word id too
    // (ids are stable and nothing references them by key), so a sync with a newer dictionary doesn't lose it.
    mined_sentences: snapshot.minedSentences.map((line) => [
      line.key,
      line.text,
      line.translation,
      line.translationBy,
      line.card,
      line.wordId,
      line.sourceKind,
      line.sourceRef,
      line.sourceTitle,
      line.startMs,
      line.endMs,
      line.createdAt,
      line.updatedAt,
    ]),
    daily_results: snapshot.dailyResults.map((r) => [
      r.game,
      r.day,
      r.level,
      r.solved ? 1 : 0,
      r.score === null ? null : Math.round(r.score),
      r.result,
      r.finishedAt,
      r.updatedAt,
    ]),
    // Like saved lines, a notes word keeps its id even if this dictionary lacks it (the page then leaves it out).
    lesson_notes: snapshot.lessonNotes.map((n) => [n.preset, n.lesson, n.key, n.kind, n.position, n.wordId, n.text, n.example, n.updatedAt]),
    // Practice answers keep their ids even if this dictionary lacks the word or kanji: they only count days and misses,
    // and kanji ids are code points (constraint 2), so a sync with a newer dictionary loses none.
    practice_log: snapshot.practiceLog.map((p) => [
      p.format,
      p.wordId,
      p.literal === null ? null : kanjiIdFromLiteral(p.literal),
      p.patternId ?? null,
      p.correct ? 1 : 0,
      p.answeredAt,
    ]),
    my_words: myWords,
    word_states: wordStates,
    settings: Object.entries(snapshot.settings)
      .filter(([key]) => !DEVICE_LOCAL_SETTINGS.includes(key))
      .map(([key, value]) => [key, JSON.stringify(value), snapshot.settingsUpdatedAt[key] ?? null]),
    sync_tombstones: snapshot.tombstones.map((t) => [t.entity, t.key, t.deletedAt]),
    translation_decisions: (snapshot.translationDecisions ?? []).map((d) => [d.key, d.revision, d.parentRevision, d.kind, d.text, d.basis, d.dismissed, null, d.conflict ? 1 : 0, d.alternative]),
  };
}
