import { BACKUP_VERSION } from './backupFormat';
import { USER_SCHEMA_VERSION } from './userSchema';

/**
 * What decides whether KanjiApp and Onigi Reader may merge each other's data (docs/pc-reader.md 5.5). The reader
 * is rebuilt whenever the learner likes and KanjiApp only when re-sideloaded, so their app versions rarely match:
 * compare what matters instead. iPhone ↔ iPad keeps its same-version rule.
 */
export interface SyncCompat {
  backup: number;
  schema: number;
  /** dict-version.json's `version`. */
  dictionary: string;
}

export function localCompat(dictionary: string): SyncCompat {
  return { backup: BACKUP_VERSION, schema: USER_SCHEMA_VERSION, dictionary };
}

export function isSyncCompat(value: unknown): value is SyncCompat {
  const c = value as Partial<SyncCompat> | null;
  return !!c && Number.isInteger(c.backup) && Number.isInteger(c.schema) && typeof c.dictionary === 'string';
}

export type CompatResult = { ok: true; note: string | null } | { ok: false; message: string };

/**
 * Refuses when the backup format or the user schema differs (one side can't read the other's newer data), naming
 * the app to update; a different dictionary only gets a note (ids are stable across rebuilds, constraint 2).
 */
export function checkCompat(
  mine: SyncCompat,
  theirs: SyncCompat,
  names: { mine: string; theirs: string },
): CompatResult {
  const theirsOlder = theirs.backup < mine.backup || (theirs.backup === mine.backup && theirs.schema < mine.schema);
  if (theirs.backup !== mine.backup || theirs.schema !== mine.schema) {
    return { ok: false, message: `Update ${theirsOlder ? names.theirs : names.mine}: the two can't read each other's data yet.` };
  }
  if (theirs.dictionary !== mine.dictionary) {
    return { ok: true, note: `${names.theirs} has a different dictionary build; words it lacks are kept.` };
  }
  return { ok: true, note: null };
}
