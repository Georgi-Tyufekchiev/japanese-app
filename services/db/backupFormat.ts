import { isLeitnerBox, type LeitnerBox, type ReviewMode } from '@/types/kanji';
import { isDailyGame, isDailyLevel, type DailyResult } from '@/types/daily';
import type { StoredCardKind } from '@/types/review';
import { readTeachingExtras, type ExplainPair, type FollowKind, type FollowUp, type LineExplanation } from '@/utils/explain';
import { isPracticeLogKind, type PracticeLogEntry } from '@/types/practice';
import { isLessonNoteKind, type LessonNote } from '@/utils/lessonNotes';
import { likedKey, isSavedLineSource, type SavedLine, type LikedLine } from '@/utils/savedLines';
import { isClipFile, type SongClip } from '@/utils/songClips';
import { isYouTubeId } from '@/utils/youtubeId';

import { upgradeTombstoneKey } from './tombstones';

/**
 * Backups reference kanji by literal rather than id, so they stay readable and portable; words by their
 * JMdict-derived id, which is stable across dictionary builds.
 * Older versions are still accepted: v1 (Stage 1) had no review log or timestamps; v1-v2 had per-kanji
 * `srsItems` instead of `srsCards`, and no settings; v1-v3 had no kanji notes; v1-v4 had no word notes; v1-v5 had no breakdown history; v1-v6 lists had no words; v1-v7 had no FSRS memory for cards and kanji (rebuilt from the review log after restoring); v1-v8 had no My words or known words; v1-v9 had no sync data (deletions, when settings and list items changed). v1-v11 had no English -> Japanese cards (card kind `wordprod`, review mode `produce`, KanjiApp 2.8.0); an older app can't read v12. v1-v12 saved lines had no `translationBy` (who wrote the English: null = the video's track, `ai:<model>` = the local AI, KanjiApp 2.10.0); an older app would show the AI's English as a human one, so it can't read v13. v1-v13 had no daily game results (`dailyResults`, KanjiApp 2.12.0); an older app would drop them on a restore or a sync, so it can't read v14. v1-v14 had no lesson notes (`lessonNotes`, KanjiApp 2.15.0: a course lesson's words and lines from the learner's own notes, merged in from a partial backup holding only them); an older app would drop them, so it can't read v15. v1-v15 had no practice log (`practiceLog`, docs/practice.md 5: Practice's answers in Readings, Listening, Fill the gap and Compounds, which count for the streak and the journey); an older app would drop the rows, so it can't read v16. v1-v16 had no grammar drill answers (practice log rows of format `grammar` with a `patternId`, docs/grammar-drill.md; other rows carry no `patternId`); an older app would refuse or drop them, so it can't read v17. v1-v17 had no words answered in songs (practice log rows of format `song`, docs/songs.md 13.7); an older app would refuse them, so it can't read v18. A kanji's `manualMemory` (KanjiApp 2.5.0) is optional and needs no new version: an app that doesn't know it ignores it, and a file without it replays from the first review. So is a list's `namedAt` (user.db migration 23: when it got its name, by a rename; a file without it uses `createdAt`), and tombstone keys joined by NUL in older files are read with today's separator (services/db/tombstones.ts). So are `explanations`, `followUps`, `likedLines` (25 Dec 2026), `songClips` and `hiddenClips` (26 Dec 2026): an app that doesn't know them leaves its own alone, and a new version would only have stopped the sync with Onigi Reader until both were updated.
 */
export const BACKUP_FORMAT = 'kanjiapp-backup';
export const BACKUP_VERSION = 19;

const incompleteRestoreSnapshots = new WeakSet<object>();

/** True when the file omitted collections that existed in its declared format version. */
export function isCompleteRestoreSnapshot(snapshot: BackupSnapshot): boolean {
  return !incompleteRestoreSnapshots.has(snapshot);
}

export interface BackupSrsCard {
  kind: StoredCardKind;
  /** Kanji cards. */
  literal: string | null;
  /** Word cards. */
  wordId: number | null;
  repetition: number;
  interval: number;
  easeFactor: number;
  /** Local date YYYY-MM-DD. */
  dueDate: string;
  lapses: number;
  createdAt: string;
  lastReviewedAt: string | null;
  /** FSRS memory (v8+); null in older backups, rebuilt from the review log after restoring. */
  memory: { stability: number; difficulty: number; state: number } | null;
}

export interface BackupWritingMemory {
  stability: number;
  difficulty: number;
  state: number;
  reps: number;
  lapses: number;
  lastReview: string;
  /** Local date YYYY-MM-DD. */
  dueDate: string;
}

export type BackupManualMemory = Omit<BackupWritingMemory, 'dueDate'>;

export interface BackupSnapshot {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  /** Every practised kanji; kanji not listed are New (never practised). */
  leitner: {
    literal: string;
    box: LeitnerBox;
    updatedAt: string;
    /** FSRS memory of the kanji's writing (v8+); null in older backups, rebuilt after restoring. */
    memory: BackupWritingMemory | null;
    /** The memory last given by hand (optional, from 2.5.0; lastReview = when), where replaying the review log starts. */
    manualMemory: BackupManualMemory | null;
  }[];
  srsCards: BackupSrsCard[];
  reviewLog: {
    /** Exactly one of literal (kanji) and wordId (word flashcard) is set. */
    literal: string | null;
    wordId: number | null;
    mode: ReviewMode;
    grade: number;
    reviewedAt: string;
    durationMs: number | null;
    /** Writing review where the ghost outline or stroke replay was used before revealing; absent = false. */
    hintUsed: boolean;
    /** A practice-round review (v8+; false in older backups). */
    practice: boolean;
    /** The style a flashcard review was asked in (read, listen, produce, context); null in older backups and for writing. */
    style: string | null;
  }[];
  customSentences: { literal: string; sentenceJa: string; sentenceEn: string; createdAt: string; updatedAt: string }[];
  /**
   * Each list's kanji (by literal) and words (by JMdict word id), with when each was added (v10+; the
   * list's createdAt in older backups).
   */
  customLists: {
    name: string;
    createdAt: string;
    /**
     * When the list got this name: `createdAt`, or its last rename. A sync compares it with a tombstone of the name (a
     * deletion, or a rename away), so a list renamed back, or to a name deleted before, stays. Optional in a file.
     */
    namedAt: string;
    kanji: string[];
    words: number[];
    kanjiAddedAt: string[];
    wordsAddedAt: string[];
  }[];
  kanjiNotes: { literal: string; note: string; updatedAt: string }[];
  wordNotes: { wordId: number; note: string; updatedAt: string }[];
  /** Sentences broken down in the Words tab, most recent first (at most `BREAKDOWN_HISTORY_LIMIT`). */
  breakdownHistory: { text: string; createdAt: string; viewedAt: string }[];
  /** Words picked for flashcards (v9+), in the order they were added. */
  myWords: { wordId: number; addedAt: string }[];
  /** Words the learner marked known or not known (v9+). */
  wordStates: { wordId: number; state: 'known' | 'unknown'; updatedAt: string }[];
  /** Lines from videos kept with a word (v11+; utils/savedLines.ts), newest first. */
  minedSentences: SavedLine[];
  /** Results of the daily games (v14+; types/daily.ts), by game, day and level. Never deleted. */
  dailyResults: DailyResult[];
  /** The learner's lesson notes (v15+; utils/lessonNotes.ts), by preset, lesson and key. */
  lessonNotes: LessonNote[];
  /** Practice's answers with no card (v16+; grammar drill answers v17+; types/practice.ts), oldest first. Never deleted but by a restore. */
  practiceLog: PracticeLogEntry[];
  /** App settings by key (writing, flashcards, speech). */
  settings: Record<string, unknown>;
  /** When each settings area last changed (v10+), so a sync keeps the newer one. */
  settingsUpdatedAt: Record<string, string>;
  /** What was deleted and when (v10+), so a sync doesn't bring it back (services/db/tombstones.ts). */
  tombstones: { entity: string; key: string; deletedAt: string }[];
  /**
   * What the learner paid an AI for (docs/ai-explanations.md): in a backup file and a safety copy (`createBackup`), never in
   * a sync. Only ever added to what a device has. Absent where the file has none.
   */
  explanations?: LineExplanation[];
  followUps?: FollowUp[];
  /** Liked song lines, kept and added back as the AI's answers are. */
  likedLines?: LikedLine[];
  /** The videos put on songs for Reels (never the video files) and the app's own clips turned off, kept and added back the same way. */
  songClips?: SongClip[];
  hiddenClips?: string[];
  /** Learner-owned song wording choices. Local source snapshots and undo history are intentionally excluded. */
  translationDecisions?: BackupTranslationDecision[];
}

export interface BackupTranslationDecision {
  key: string; revision: string; parentRevision: string | null;
  kind: 'manual' | 'accepted' | 'reset'; text: string | null; basis: string; dismissed: string | null;
  conflict: boolean; alternative: string | null;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireObject(value: unknown, context: string): JsonObject {
  if (!isObject(value)) throw new Error(`Invalid backup: ${context} must be an object.`);
  return value;
}

function requireArray(source: JsonObject, key: string, optional = false): unknown[] {
  const value = source[key];
  if (value === undefined && optional) return [];
  if (!Array.isArray(value)) throw new Error(`Invalid backup: "${key}" must be an array.`);
  return value;
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * A timestamp as `toISOString()` writes it. The daily rules count a review or card on a local day with a range over
 * these strings (`inLocalDay`), which only holds for that exact shape; everything the app writes has it, and a value
 * from an older file or app is converted here, so both sides of a merge or sync see the same string. A zone-less
 * value is UTC, as SQLite's `date()` read it before. Something that is no date is left as it is.
 */
export function normalizeTimestamp(value: string): string {
  if (ISO_INSTANT.test(value)) return value;
  const spaced = value.trim().replace(' ', 'T');
  const time = Date.parse(/(Z|[+-]\d{2}:?\d{2})$/i.test(spaced) || !spaced.includes('T') ? spaced : `${spaced}Z`);
  return Number.isNaN(time) ? value : new Date(time).toISOString();
}

function requireString(source: JsonObject, key: string, context: string): string {
  const value = source[key];
  if (typeof value !== 'string') throw new Error(`Invalid backup: ${context}.${key} must be a string.`);
  return value;
}

function optionalString(source: JsonObject, key: string, context: string, fallback: string): string {
  return source[key] === undefined ? fallback : requireString(source, key, context);
}

function requireNumber(source: JsonObject, key: string, context: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid backup: ${context}.${key} must be a number.`);
  }
  return value;
}

/** The breakdown history keeps the newest this many sentences, on a device and in a merge (services/db/syncMerge.ts). */
export const BREAKDOWN_HISTORY_LIMIT = 100;

/** Validates untrusted JSON into a BackupSnapshot, throwing a descriptive error on the first problem. */
export function parseBackupSnapshot(jsonString: string): BackupSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  return parseBackupData(parsed);
}

/** `parseBackupSnapshot` for a value already parsed from JSON (a sync message's snapshot): checked the same way. */
export function parseBackupData(parsed: unknown): BackupSnapshot {
  const root = requireObject(parsed, 'backup');
  if (root.format !== BACKUP_FORMAT) throw new Error('This file is not a KanjiApp backup.');
  if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, BACKUP_VERSION].includes(Number(root.version)) || typeof root.version !== 'number') {
    throw new Error(`Unsupported backup version ${String(root.version)} (expected 1-${BACKUP_VERSION}).`);
  }
  const exportedAt = requireString(root, 'exportedAt', 'backup');

  const snapshot: BackupSnapshot = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    leitner: requireArray(root, 'leitner').map((item, i) => {
      const context = `leitner[${i}]`;
      const entry = requireObject(item, context);
      const box = requireNumber(entry, 'box', context);
      if (!isLeitnerBox(box)) throw new Error(`Invalid backup: ${context}.box must be 1-5.`);
      return {
        literal: requireString(entry, 'literal', context),
        box,
        updatedAt: normalizeTimestamp(optionalString(entry, 'updatedAt', context, exportedAt)),
        memory: parseWritingMemory(entry.memory, context),
        manualMemory: parseManualMemory(entry.manualMemory, context),
      };
    }),
    srsCards: Number(root.version) >= 3 ? parseSrsCards(root) : upgradeSrsItems(root, exportedAt),
    reviewLog: requireArray(root, 'reviewLog', true).map((item, i) => {
      const context = `reviewLog[${i}]`;
      const entry = requireObject(item, context);
      const mode = requireString(entry, 'mode', context);
      if (mode !== 'writing' && mode !== 'flashcard' && mode !== 'produce') {
        throw new Error(`Invalid backup: ${context}.mode must be "writing", "flashcard" or "produce".`);
      }
      const durationMs = entry.durationMs;
      if (durationMs !== null && durationMs !== undefined && typeof durationMs !== 'number') {
        throw new Error(`Invalid backup: ${context}.durationMs must be a number or null.`);
      }
      const ref = parseCardRef(entry, context, Number(root.version) >= 3);
      return {
        literal: ref.literal,
        wordId: ref.wordId,
        mode,
        grade: requireNumber(entry, 'grade', context),
        reviewedAt: normalizeTimestamp(requireString(entry, 'reviewedAt', context)),
        durationMs: durationMs ?? null,
        hintUsed: entry.hintUsed === true,
        practice: entry.practice === true,
        style: typeof entry.style === 'string' ? entry.style : null,
      };
    }),
    customSentences: requireArray(root, 'customSentences').map((item, i) => {
      const context = `customSentences[${i}]`;
      const entry = requireObject(item, context);
      const createdAt = optionalString(entry, 'createdAt', context, exportedAt);
      return {
        literal: requireString(entry, 'literal', context),
        sentenceJa: requireString(entry, 'sentenceJa', context),
        sentenceEn: requireString(entry, 'sentenceEn', context),
        createdAt,
        updatedAt: optionalString(entry, 'updatedAt', context, createdAt),
      };
    }),
    customLists: requireArray(root, 'customLists').map((item, i) => {
      const context = `customLists[${i}]`;
      const entry = requireObject(item, context);
      const kanji = requireArray(entry, 'kanji');
      if (!kanji.every((k): k is string => typeof k === 'string')) {
        throw new Error(`Invalid backup: ${context}.kanji must contain strings.`);
      }
      const words = requireArray(entry, 'words', true);
      if (!words.every((w): w is number => typeof w === 'number')) {
        throw new Error(`Invalid backup: ${context}.words must contain numbers.`);
      }
      const createdAt = requireString(entry, 'createdAt', context);
      const addedAt = (key: string, count: number) => {
        const times = requireArray(entry, key, true);
        return Array.from({ length: count }, (_, i) => (typeof times[i] === 'string' ? (times[i] as string) : createdAt));
      };
      return {
        name: requireString(entry, 'name', context),
        createdAt,
        namedAt: optionalString(entry, 'namedAt', context, createdAt),
        kanji,
        words,
        kanjiAddedAt: addedAt('kanjiAddedAt', kanji.length),
        wordsAddedAt: addedAt('wordsAddedAt', words.length),
      };
    }),
    kanjiNotes: requireArray(root, 'kanjiNotes', true).map((item, i) => {
      const context = `kanjiNotes[${i}]`;
      const entry = requireObject(item, context);
      return {
        literal: requireString(entry, 'literal', context),
        note: requireString(entry, 'note', context),
        updatedAt: optionalString(entry, 'updatedAt', context, exportedAt),
      };
    }),
    wordNotes: requireArray(root, 'wordNotes', true).map((item, i) => {
      const context = `wordNotes[${i}]`;
      const entry = requireObject(item, context);
      return {
        wordId: requireNumber(entry, 'wordId', context),
        note: requireString(entry, 'note', context),
        updatedAt: optionalString(entry, 'updatedAt', context, exportedAt),
      };
    }),
    breakdownHistory: requireArray(root, 'breakdownHistory', true).map((item, i) => {
      const context = `breakdownHistory[${i}]`;
      const entry = requireObject(item, context);
      const createdAt = optionalString(entry, 'createdAt', context, exportedAt);
      return {
        text: requireString(entry, 'text', context),
        createdAt,
        viewedAt: optionalString(entry, 'viewedAt', context, createdAt),
      };
    }),
    myWords: requireArray(root, 'myWords', true).map((item, i) => {
      const context = `myWords[${i}]`;
      const entry = requireObject(item, context);
      return {
        wordId: requireNumber(entry, 'wordId', context),
        addedAt: optionalString(entry, 'addedAt', context, exportedAt),
      };
    }),
    wordStates: requireArray(root, 'wordStates', true).map((item, i) => {
      const context = `wordStates[${i}]`;
      const entry = requireObject(item, context);
      const state = requireString(entry, 'state', context);
      if (state !== 'known' && state !== 'unknown') {
        throw new Error(`Invalid backup: ${context}.state must be known or unknown.`);
      }
      return {
        wordId: requireNumber(entry, 'wordId', context),
        state,
        updatedAt: optionalString(entry, 'updatedAt', context, exportedAt),
      } as const;
    }),
    minedSentences: requireArray(root, 'minedSentences', true).map((item, i) => {
      const context = `minedSentences[${i}]`;
      const entry = requireObject(item, context);
      const sourceKind = requireString(entry, 'sourceKind', context);
      if (!isSavedLineSource(sourceKind)) throw new Error(`Invalid backup: ${context}.sourceKind is not a known source.`);
      const nullableNumber = (key: string) => (entry[key] === null || entry[key] === undefined ? null : requireNumber(entry, key, context));
      const card = entry.card;
      if (card !== null && card !== undefined && typeof card !== 'string') throw new Error(`Invalid backup: ${context}.card must be a string or null.`);
      const createdAt = requireString(entry, 'createdAt', context);
      return {
        key: requireString(entry, 'key', context),
        text: requireString(entry, 'text', context),
        translation: optionalString(entry, 'translation', context, ''),
        translationBy: entry.translationBy === null || entry.translationBy === undefined ? null : requireString(entry, 'translationBy', context),
        card: card ?? null,
        wordId: nullableNumber('wordId'),
        sourceKind,
        sourceRef: requireString(entry, 'sourceRef', context),
        sourceTitle: optionalString(entry, 'sourceTitle', context, ''),
        startMs: nullableNumber('startMs'),
        endMs: nullableNumber('endMs'),
        createdAt,
        updatedAt: optionalString(entry, 'updatedAt', context, createdAt),
      };
    }),
    dailyResults: requireArray(root, 'dailyResults', true).map((item, i) => {
      const context = `dailyResults[${i}]`;
      const entry = requireObject(item, context);
      const game = entry.game;
      if (!isDailyGame(game)) throw new Error(`Invalid backup: ${context}.game is not a known game.`);
      const day = requireString(entry, 'day', context);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Invalid backup: ${context}.day must be YYYY-MM-DD.`);
      const level = requireNumber(entry, 'level', context);
      if (!isDailyLevel(level)) throw new Error(`Invalid backup: ${context}.level must be 1-5.`);
      const finishedAt = entry.finishedAt === null || entry.finishedAt === undefined ? null : requireString(entry, 'finishedAt', context);
      return {
        game,
        day,
        level,
        solved: entry.solved === true,
        score: entry.score === null || entry.score === undefined ? null : requireNumber(entry, 'score', context),
        result: requireString(entry, 'result', context),
        finishedAt,
        updatedAt: optionalString(entry, 'updatedAt', context, finishedAt ?? exportedAt),
      };
    }),
    lessonNotes: requireArray(root, 'lessonNotes', true).map((item, i) => {
      const context = `lessonNotes[${i}]`;
      const entry = requireObject(item, context);
      const kind = entry.kind;
      if (!isLessonNoteKind(kind)) throw new Error(`Invalid backup: ${context}.kind must be "word" or "line".`);
      const lesson = requireNumber(entry, 'lesson', context);
      if (!Number.isInteger(lesson) || lesson < 1) throw new Error(`Invalid backup: ${context}.lesson must be a lesson number.`);
      const wordId = entry.wordId === null || entry.wordId === undefined ? null : requireNumber(entry, 'wordId', context);
      if ((kind === 'word') !== (wordId !== null)) throw new Error(`Invalid backup: ${context} needs a wordId for a word and none for a line.`);
      const example = entry.example === null || entry.example === undefined ? null : requireString(entry, 'example', context);
      return {
        preset: requireString(entry, 'preset', context),
        lesson,
        key: requireString(entry, 'key', context),
        kind,
        position: Math.round(requireNumber(entry, 'position', context)),
        wordId,
        text: requireString(entry, 'text', context),
        example: kind === 'word' && example !== '' ? example : null,
        updatedAt: normalizeTimestamp(optionalString(entry, 'updatedAt', context, exportedAt)),
      };
    }),
    practiceLog: requireArray(root, 'practiceLog', true)
      .map((item, i) => {
        const context = `practiceLog[${i}]`;
        const entry = requireObject(item, context);
        const format = entry.format;
        if (!isPracticeLogKind(format)) throw new Error(`Invalid backup: ${context}.format is not a known practice format.`);
        const literal = entry.literal === null || entry.literal === undefined ? null : requireString(entry, 'literal', context);
        const wordId = entry.wordId === null || entry.wordId === undefined ? null : requireNumber(entry, 'wordId', context);
        // v17: grammar rows name their pattern, and only they do.
        const patternId = entry.patternId === null || entry.patternId === undefined ? null : requireString(entry, 'patternId', context);
        if ((format === 'grammar') !== (patternId !== null)) {
          throw new Error(`Invalid backup: ${context} has a patternId exactly when its format is grammar.`);
        }
        if (literal === null && wordId === null && patternId === null) throw new Error(`Invalid backup: ${context} needs a literal or a wordId.`);
        if (typeof entry.correct !== 'boolean') throw new Error(`Invalid backup: ${context}.correct must be true or false.`);
        return {
          format,
          literal,
          wordId,
          ...(patternId === null ? {} : { patternId }),
          correct: entry.correct,
          answeredAt: normalizeTimestamp(requireString(entry, 'answeredAt', context)),
        };
      })
      .sort((a, b) => (a.answeredAt < b.answeredAt ? -1 : a.answeredAt > b.answeredAt ? 1 : 0)),
    settings: root.settings === undefined ? {} : requireObject(root.settings, 'settings'),
    settingsUpdatedAt: Object.fromEntries(
      Object.entries(root.settingsUpdatedAt === undefined ? {} : requireObject(root.settingsUpdatedAt, 'settingsUpdatedAt'))
        .filter((pair): pair is [string, string] => typeof pair[1] === 'string'),
    ),
    tombstones: requireArray(root, 'tombstones', true).map((item, i) => {
      const context = `tombstones[${i}]`;
      const entry = requireObject(item, context);
      return {
        entity: requireString(entry, 'entity', context),
        key: upgradeTombstoneKey(requireString(entry, 'key', context)),
        deletedAt: requireString(entry, 'deletedAt', context),
      };
    }),
    ...(root.explanations === undefined ? {} : { explanations: requireArray(root, 'explanations').flatMap(parseExplanation) }),
    ...(root.followUps === undefined ? {} : { followUps: requireArray(root, 'followUps').flatMap(parseFollowUp) }),
    ...(root.likedLines === undefined ? {} : { likedLines: requireArray(root, 'likedLines').flatMap(parseLikedLine) }),
    ...(root.songClips === undefined ? {} : { songClips: requireArray(root, 'songClips').flatMap(parseSongClip) }),
    ...(root.hiddenClips === undefined ? {} : { hiddenClips: requireArray(root, 'hiddenClips').filter(isYouTubeId) }),
    ...(root.translationDecisions === undefined ? {} : { translationDecisions: parseTranslationDecisions(requireArray(root, 'translationDecisions')) }),
  };
  const version = Number(root.version);
  const required: [number, string][] = [
    [1, 'leitner'], [1, 'customSentences'], [1, 'customLists'],
    [2, 'reviewLog'], [4, 'kanjiNotes'], [5, 'wordNotes'],
    [6, 'breakdownHistory'], [9, 'myWords'], [9, 'wordStates'], [10, 'tombstones'],
    [11, 'minedSentences'],
    [14, 'dailyResults'], [15, 'lessonNotes'], [16, 'practiceLog'], [19, 'translationDecisions'],
  ];
  if ((version < 3 ? !Array.isArray(root.srsItems) : !Array.isArray(root.srsCards)) ||
      (version >= 3 && !isObject(root.settings)) ||
      (version >= 10 && !isObject(root.settingsUpdatedAt)) ||
      required.some(([since, key]) => version >= since && !Array.isArray(root[key]))) {
    incompleteRestoreSnapshots.add(snapshot);
  }
  return snapshot;
}

// An explanation that can't be read is left out: it must never keep the learner's own data from coming back.

const FOLLOW_KINDS: readonly FollowKind[] = ['simpler', 'example', 'similar', 'particle', 'question'];

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
const pairsOf = (value: unknown): ExplainPair[] =>
  (Array.isArray(value) ? value : []).flatMap((p: unknown) =>
    isObject(p) && typeof p.japanese === 'string' && typeof p.says === 'string' ? [{ japanese: p.japanese, says: p.says }] : [],
  );

/** What both kinds have, or null. */
function parseAnswer(item: unknown) {
  if (!isObject(item)) return null;
  const { key, model, createdAt } = item;
  if (typeof key !== 'string' || !key || typeof model !== 'string' || typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null;
  return { item, common: { key, body: strings(item.body), model, createdAt: normalizeTimestamp(createdAt) } };
}

function parseExplanation(value: unknown): LineExplanation[] {
  const answer = parseAnswer(value);
  if (!answer || typeof answer.item.text !== 'string') return [];
  const { text, compare, remember, unsure } = answer.item;
  return [{ ...answer.common, text, compare: pairsOf(compare), remember: typeof remember === 'string' ? remember : '', unsure: unsure === true, ...readTeachingExtras(answer.item) }];
}

function parseFollowUp(value: unknown): FollowUp[] {
  const answer = parseAnswer(value);
  const kind = FOLLOW_KINDS.find((k) => k === answer?.item.kind);
  if (!answer || !kind || typeof answer.item.about !== 'string') return [];
  return [{ ...answer.common, kind, about: answer.item.about, lines: pairsOf(answer.item.lines) }];
}

function parseLikedLine(value: unknown): LikedLine[] {
  if (!isObject(value)) return [];
  const { text, sourceKind, sourceRef, sourceTitle, startMs, endMs, likedAt } = value;
  if (typeof text !== 'string' || !text || !isSavedLineSource(sourceKind) || typeof sourceRef !== 'string' || !sourceRef) return [];
  if (typeof likedAt !== 'string' || Number.isNaN(Date.parse(likedAt))) return [];
  return [
    {
      key: likedKey(sourceRef, text),
      text,
      sourceKind,
      sourceRef,
      sourceTitle: typeof sourceTitle === 'string' ? sourceTitle : '',
      startMs: typeof startMs === 'number' ? startMs : null,
      endMs: typeof endMs === 'number' ? endMs : null,
      likedAt: normalizeTimestamp(likedAt),
    },
  ];
}

function parseTranslationDecisions(values: unknown[]): BackupTranslationDecision[] {
  const parsed = values.map((value, i) => parseTranslationDecision(value, `translationDecisions[${i}]`));
  if (new Set(parsed.map(d => d.key)).size !== parsed.length) throw new Error('Invalid backup: translationDecisions has duplicate keys.');
  return parsed;
}

function parseTranslationDecision(value: unknown, context: string): BackupTranslationDecision {
  if (!isObject(value)) throw new Error(`Invalid backup: ${context} must be an object.`);
  const { key, revision, parentRevision, kind, text, basis, dismissed, conflict, alternative } = value;
  if (typeof key !== 'string' || !key || typeof revision !== 'string' || !revision || typeof basis !== 'string' ||
      (kind !== 'manual' && kind !== 'accepted' && kind !== 'reset') ||
      !(text === null || typeof text === 'string') || !(dismissed === null || typeof dismissed === 'string') ||
      !(parentRevision === null || typeof parentRevision === 'string') || !(alternative === null || typeof alternative === 'string') ||
      (conflict !== undefined && typeof conflict !== 'boolean') ||
      (kind === 'reset' ? text !== null : typeof text !== 'string' || !text.trim())) {
    throw new Error(`Invalid backup: ${context} has invalid fields.`);
  }
  if ('original' in value) throw new Error(`Invalid backup: ${context} includes a device-local source snapshot.`);
  let checkedAlternative: string | null = null;
  if (alternative !== null) {
    if (alternative.length > 65536) throw new Error(`Invalid backup: ${context}.alternative is too large.`);
    let rows: unknown;
    try { rows = JSON.parse(alternative); } catch { throw new Error(`Invalid backup: ${context}.alternative is not valid JSON.`); }
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 256) throw new Error(`Invalid backup: ${context}.alternative must contain 1-256 choices.`);
    const revisions = new Set<string>();
    for (const [i, row] of rows.entries()) {
      const at = `${context}.alternative[${i}]`;
      if (!isObject(row) || 'original' in row || row.key !== key || typeof row.revision !== 'string' || !row.revision ||
          !(row.parentRevision === null || typeof row.parentRevision === 'string') ||
          (row.kind !== 'manual' && row.kind !== 'accepted' && row.kind !== 'reset') ||
          !(row.text === null || typeof row.text === 'string') || !(row.kind === 'reset' ? row.text === null : typeof row.text === 'string' && !!row.text.trim()) ||
          typeof row.basis !== 'string' || !row.basis || !(row.dismissed === null || typeof row.dismissed === 'string') ||
          revisions.has(row.revision)) throw new Error(`Invalid backup: ${at} has invalid fields.`);
      revisions.add(row.revision);
    }
    checkedAlternative = JSON.stringify(rows);
  }
  if (conflict === true && checkedAlternative === null) throw new Error(`Invalid backup: ${context} is marked conflicted without alternatives.`);
  if (conflict !== true && checkedAlternative !== null) throw new Error(`Invalid backup: ${context} has hidden alternatives without a conflict.`);
  return { key, revision, parentRevision, kind, text, basis, dismissed,
    conflict: conflict === true,
    alternative: checkedAlternative };
}

const pixels = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : null);

function parseSongClip(value: unknown): SongClip[] {
  if (!isObject(value)) return [];
  const { id, lrclibId, songTitle, name, videoId, file, width, height, fill, addedAt } = value;
  if (typeof id !== 'string' || !id || typeof lrclibId !== 'number' || !Number.isSafeInteger(lrclibId)) return [];
  if (typeof addedAt !== 'string' || Number.isNaN(Date.parse(addedAt)) || (!isYouTubeId(videoId) && !isClipFile(file))) return [];
  return [
    {
      id,
      lrclibId,
      songTitle: typeof songTitle === 'string' ? songTitle : '',
      name: typeof name === 'string' ? name : '',
      videoId: isYouTubeId(videoId) ? videoId : null,
      file: !isYouTubeId(videoId) && isClipFile(file) ? file : null,
      width: pixels(width),
      height: pixels(height),
      fill: fill === true,
      addedAt: normalizeTimestamp(addedAt),
    },
  ];
}

/** A kanji literal or a word id: exactly one must be present (v1-v2 only had literals). */
function parseCardRef(
  entry: JsonObject,
  context: string,
  allowWords: boolean,
): { literal: string | null; wordId: number | null } {
  if (allowWords && entry.wordId !== undefined && entry.wordId !== null) {
    if (entry.literal !== undefined && entry.literal !== null) {
      throw new Error(`Invalid backup: ${context} has both literal and wordId.`);
    }
    return { literal: null, wordId: requireNumber(entry, 'wordId', context) };
  }
  return { literal: requireString(entry, 'literal', context), wordId: null };
}

function parseSrsCards(root: JsonObject): BackupSrsCard[] {
  return requireArray(root, 'srsCards').map((item, i) => {
    const context = `srsCards[${i}]`;
    const entry = requireObject(item, context);
    const kind = requireString(entry, 'kind', context);
    if (kind !== 'kanji' && kind !== 'word' && kind !== 'wordprod') {
      throw new Error(`Invalid backup: ${context}.kind must be "kanji", "word" or "wordprod".`);
    }
    const ref = parseCardRef(entry, context, true);
    if ((kind === 'kanji') !== (ref.literal !== null)) {
      throw new Error(`Invalid backup: ${context} needs a literal for kanji cards and a wordId for word cards.`);
    }
    const lastReviewedAt = entry.lastReviewedAt;
    if (lastReviewedAt !== null && lastReviewedAt !== undefined && typeof lastReviewedAt !== 'string') {
      throw new Error(`Invalid backup: ${context}.lastReviewedAt must be a string or null.`);
    }
    const dueDate = requireString(entry, 'dueDate', context);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error(`Invalid backup: ${context}.dueDate must be YYYY-MM-DD.`);
    return {
      kind,
      ...ref,
      repetition: requireNumber(entry, 'repetition', context),
      interval: requireNumber(entry, 'interval', context),
      easeFactor: requireNumber(entry, 'easeFactor', context),
      dueDate,
      lapses: requireNumber(entry, 'lapses', context),
      createdAt: normalizeTimestamp(requireString(entry, 'createdAt', context)),
      lastReviewedAt: lastReviewedAt === null || lastReviewedAt === undefined ? null : normalizeTimestamp(lastReviewedAt),
      memory: parseMemory(entry.memory, context),
    };
  });
}

/** A kanji's writing memory, when the backup has one (v8+). */
function parseWritingMemory(value: unknown, context: string): BackupWritingMemory | null {
  if (value === null || value === undefined) return null;
  const memory = requireObject(value, `${context}.memory`);
  const at = `${context}.memory`;
  const dueDate = requireString(memory, 'dueDate', at);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error(`Invalid backup: ${at}.dueDate must be YYYY-MM-DD.`);
  return {
    stability: requireNumber(memory, 'stability', at),
    difficulty: requireNumber(memory, 'difficulty', at),
    state: requireNumber(memory, 'state', at),
    reps: requireNumber(memory, 'reps', at),
    lapses: requireNumber(memory, 'lapses', at),
    lastReview: normalizeTimestamp(requireString(memory, 'lastReview', at)),
    dueDate,
  };
}

/** A kanji's memory given by hand (optional, from 2.5.0); null when it has none. */
function parseManualMemory(value: unknown, context: string): BackupManualMemory | null {
  if (value === null || value === undefined) return null;
  const at = `${context}.manualMemory`;
  const memory = requireObject(value, at);
  return {
    stability: requireNumber(memory, 'stability', at),
    difficulty: requireNumber(memory, 'difficulty', at),
    state: requireNumber(memory, 'state', at),
    reps: requireNumber(memory, 'reps', at),
    lapses: requireNumber(memory, 'lapses', at),
    lastReview: normalizeTimestamp(requireString(memory, 'lastReview', at)),
  };
}

/** A card's FSRS memory, when the backup has one (v8+) and it is complete. */
function parseMemory(value: unknown, context: string): BackupSrsCard['memory'] {
  if (value === null || value === undefined) return null;
  const memory = requireObject(value, `${context}.memory`);
  return {
    stability: requireNumber(memory, 'stability', `${context}.memory`),
    difficulty: requireNumber(memory, 'difficulty', `${context}.memory`),
    state: requireNumber(memory, 'state', `${context}.memory`),
  };
}

/** v1-v2 per-kanji SRS items become kanji cards (their ISO due timestamp becomes a date). */
function upgradeSrsItems(root: JsonObject, exportedAt: string): BackupSrsCard[] {
  return requireArray(root, 'srsItems', true).map((item, i) => {
    const context = `srsItems[${i}]`;
    const entry = requireObject(item, context);
    return {
      kind: 'kanji',
      literal: requireString(entry, 'literal', context),
      wordId: null,
      repetition: requireNumber(entry, 'repetition', context),
      interval: requireNumber(entry, 'interval', context),
      easeFactor: requireNumber(entry, 'easeFactor', context),
      dueDate: requireString(entry, 'dueDate', context).slice(0, 10),
      lapses: 0,
      createdAt: exportedAt,
      lastReviewedAt: null,
      memory: null,
    };
  });
}

/** Whether a snapshot holds any learner data (everything but settings and tombstones; lesson notes alone don't count). */
export function snapshotHasLearnerData(s: BackupSnapshot): boolean {
  return [
    s.leitner, s.srsCards, s.reviewLog, s.customSentences, s.customLists, s.kanjiNotes, s.wordNotes,
    s.breakdownHistory, s.myWords, s.wordStates, s.minedSentences, s.dailyResults, s.practiceLog,
    s.translationDecisions ?? [],
  ].some((part) => part.length > 0);
}

/**
 * Restore replaces everything, so a file with no learner data (only lesson notes, or nothing) must not replace data
 * that exists. A real empty backup onto an empty app is fine.
 */
export function restoreWouldWipe(incoming: BackupSnapshot, local: BackupSnapshot): boolean {
  return snapshotHasLearnerData(local) && (!isCompleteRestoreSnapshot(incoming) || !snapshotHasLearnerData(incoming));
}

export const RESTORE_REFUSED_MESSAGE =
  'This file is incomplete or has no learner data that this app can restore, so restoring it would erase your data. Nothing was changed. ' +
  'Use Merge a backup file to add it.';
