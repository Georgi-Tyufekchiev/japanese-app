import { isLeitnerBox, type LeitnerBox, type ReviewMode } from '@/types/kanji';

/**
 * Backups reference kanji by literal rather than id, so they stay readable and portable.
 * Version 1 (Stage 1) had no review log or timestamps; it is still accepted.
 */
export const BACKUP_FORMAT = 'kanjiapp-backup';
export const BACKUP_VERSION = 2;

export interface BackupSnapshot {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  /** Every practised kanji; kanji not listed are New (never practised). */
  leitner: { literal: string; box: LeitnerBox; updatedAt: string }[];
  srsItems: { literal: string; interval: number; repetition: number; easeFactor: number; dueDate: string }[];
  reviewLog: {
    literal: string;
    mode: ReviewMode;
    grade: number;
    reviewedAt: string;
    durationMs: number | null;
    /** Writing review where the ghost outline or stroke replay was used before revealing; absent = false. */
    hintUsed: boolean;
  }[];
  customSentences: { literal: string; sentenceJa: string; sentenceEn: string; createdAt: string; updatedAt: string }[];
  customLists: { name: string; createdAt: string; kanji: string[] }[];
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

/** Validates untrusted JSON into a BackupSnapshot, throwing a descriptive error on the first problem. */
export function parseBackupSnapshot(jsonString: string): BackupSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  const root = requireObject(parsed, 'backup');
  if (root.format !== BACKUP_FORMAT) throw new Error('This file is not a KanjiApp backup.');
  if (root.version !== 1 && root.version !== BACKUP_VERSION) {
    throw new Error(`Unsupported backup version ${String(root.version)} (expected 1-${BACKUP_VERSION}).`);
  }
  const exportedAt = requireString(root, 'exportedAt', 'backup');

  return {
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
        updatedAt: optionalString(entry, 'updatedAt', context, exportedAt),
      };
    }),
    srsItems: requireArray(root, 'srsItems').map((item, i) => {
      const context = `srsItems[${i}]`;
      const entry = requireObject(item, context);
      return {
        literal: requireString(entry, 'literal', context),
        interval: requireNumber(entry, 'interval', context),
        repetition: requireNumber(entry, 'repetition', context),
        easeFactor: requireNumber(entry, 'easeFactor', context),
        dueDate: requireString(entry, 'dueDate', context),
      };
    }),
    reviewLog: requireArray(root, 'reviewLog', true).map((item, i) => {
      const context = `reviewLog[${i}]`;
      const entry = requireObject(item, context);
      const mode = requireString(entry, 'mode', context);
      if (mode !== 'writing' && mode !== 'flashcard') {
        throw new Error(`Invalid backup: ${context}.mode must be "writing" or "flashcard".`);
      }
      const durationMs = entry.durationMs;
      if (durationMs !== null && durationMs !== undefined && typeof durationMs !== 'number') {
        throw new Error(`Invalid backup: ${context}.durationMs must be a number or null.`);
      }
      return {
        literal: requireString(entry, 'literal', context),
        mode,
        grade: requireNumber(entry, 'grade', context),
        reviewedAt: requireString(entry, 'reviewedAt', context),
        durationMs: durationMs ?? null,
        hintUsed: entry.hintUsed === true,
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
      return {
        name: requireString(entry, 'name', context),
        createdAt: requireString(entry, 'createdAt', context),
        kanji,
      };
    }),
  };
}
