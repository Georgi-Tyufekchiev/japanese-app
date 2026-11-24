import { BACKUP_VERSION, parseBackupData, type BackupSnapshot } from './backupFormat';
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

// ---------------------------------------------------------------------------
// The link's messages (pc-reader 5.4): the plain JSON inside the frames of utils/link.ts
// ---------------------------------------------------------------------------

/**
 * `snapshot`: here is my data, merge it and send the result; `merged`: the result, apply it; `refused`: the
 * compat rule failed (each side words its own message from the other's `compat`).
 */
export interface LinkMessage {
  type: 'snapshot' | 'merged' | 'refused';
  /** "Onigi Reader", "iPhone", "iPad". */
  device: string;
  compat: SyncCompat;
  snapshot?: BackupSnapshot;
}

export function encodeLinkMessage(message: LinkMessage): string {
  return JSON.stringify(message);
}

/** A received message, its snapshot not read yet: `checkCompat` first, then `parseLinkSnapshot`. A side with an older
 * backup format must be able to refuse a newer snapshot (and say which app to update) rather than fail parsing it. */
export interface ReceivedLinkMessage {
  type: LinkMessage['type'];
  device: string;
  compat: SyncCompat;
  snapshot: unknown;
}

/** Checks a received message's envelope; throws if it isn't one. */
export function decodeLinkMessage(text: string): ReceivedLinkMessage {
  const raw = JSON.parse(text) as Partial<Record<keyof LinkMessage, unknown>> | null;
  if (!raw || (raw.type !== 'snapshot' && raw.type !== 'merged' && raw.type !== 'refused')) {
    throw new Error('Not a link message.');
  }
  if (typeof raw.device !== 'string' || !isSyncCompat(raw.compat)) throw new Error('Not a link message.');
  return { type: raw.type, device: raw.device.slice(0, 40), compat: raw.compat, snapshot: raw.snapshot };
}

/**
 * The snapshot of a message that passed `checkCompat`, through the backup parser (10.2). It came out of `JSON.parse`
 * (`decodeLinkMessage`), so it is plain JSON already: checked as it is, not written out and read again.
 */
export function parseLinkSnapshot(message: ReceivedLinkMessage): BackupSnapshot {
  return parseBackupData(message.snapshot);
}
