import type { Database } from './dbTypes';

/**
 * Deletions, remembered so a sync with the other device doesn't bring the deleted thing back
 * (services/db/syncMerge.ts): something deleted at `deleted_at` stays deleted unless the other device
 * has it with a later timestamp (added again after the deletion). Keys use literals and names, not row
 * ids, which differ between devices.
 */
export type TombstoneEntity =
  | 'list'
  | 'listKanji'
  | 'listWord'
  | 'kanjiNote'
  | 'wordNote'
  | 'sentence'
  | 'history'
  | 'myWord'
  | 'card'
  | 'writing'
  | 'savedLine';

/** Joins the parts of a composite key (a list's name and one of its items). */
export const tombstoneKey = (...parts: (string | number)[]): string => parts.join('\u0000');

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
