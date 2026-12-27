import type { Database } from './dbTypes';

/**
 * Deletions, remembered so a sync with the other device doesn't bring the deleted thing back
 * (services/db/syncMerge.ts): something deleted at `deleted_at` stays deleted unless the other device
 * has it with a later timestamp (added again after the deletion). Keys use literals and names, not row
 * ids, which differ between devices.
 */
export type TombstoneEntity =
  | 'list'
  /** Not a deletion: what a list was renamed to, keyed tombstoneKey(from, to, createdAt, at) (listRenames.ts). */
  | 'listRename'
  /** A list deleted (not renamed away), keyed tombstoneKey(name, at, createdAt): a later list of the name is another one. */
  | 'listGone'
  /** Not a deletion: the newest addition of a My word or card, keyed tombstoneKey(entity, key) (syncMerge.ts). */
  | 'readded'
  | 'listKanji'
  | 'listWord'
  | 'kanjiNote'
  | 'wordNote'
  | 'sentence'
  | 'history'
  | 'myWord'
  /** The learner's own Known / Not known mark on a word, taken back (services/db/wordStates.ts), keyed by the word id. */
  | 'wordState'
  | 'card'
  | 'writing'
  | 'savedLine'
  /** A lesson note (utils/lessonNotes.ts), keyed tombstoneKey(preset, lesson, key). */
  | 'lessonNote'
  /**
   * Not a deletion: the newest tombstone pruning removed (services/db/tombstonePruning.ts), key `PRUNED_KEY`. It travels
   * and merges as any tombstone (the latest wins), and no item has this entity.
   */
  | 'pruned';

/**
 * Between the parts of a composite key: the unit separator. It was NUL until user.db migration 23, but the SQLite drivers
 * cut a string at a NUL (expo-sqlite when it binds and reads one, sqlite-wasm and node:sqlite when they read one), so
 * every composite tombstone was stored or exported as its first part and matched nothing. Files that still have NULs are
 * converted when parsed (`parseBackupSnapshot`), stored keys by the migration.
 */
export const TOMBSTONE_KEY_SEPARATOR = '\u001f';

/** Joins the parts of a composite key (a list's name and one of its items). */
export const tombstoneKey = (...parts: (string | number)[]): string => parts.join(TOMBSTONE_KEY_SEPARATOR);

/** A key as an older file wrote it (parts joined by NUL), in today's form. */
export const upgradeTombstoneKey = (key: string): string => key.split('\u0000').join(TOMBSTONE_KEY_SEPARATOR);

/**
 * SQL: when the kanji whose id is `kanjiId` (an SQL expression) was last sent back to New, or '' if never.
 * Its reviews before then belong to the writing memory it lost (a kanji id is its code point: char() is its literal).
 */
export const writingResetAtSql = (kanjiId: string): string =>
  `COALESCE((SELECT t.deleted_at FROM sync_tombstones t WHERE t.entity = 'writing' AND t.key = char(${kanjiId})), '')`;

type Runner = Pick<Database, 'runAsync'>;

export async function recordDeletion(
  db: Runner,
  entity: TombstoneEntity,
  key: string,
  at: string = new Date().toISOString(),
): Promise<void> {
  await db.runAsync(
    `INSERT INTO sync_tombstones (entity, key, deleted_at) VALUES (?, ?, ?)
     ON CONFLICT (entity, key) DO UPDATE SET deleted_at = MAX(deleted_at, excluded.deleted_at)`,
    entity,
    key,
    at,
  );
}
