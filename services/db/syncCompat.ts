import { SONG_WIRE, type SongsFromPc, type SongsFromPhone } from '@/utils/songWire';

import { BACKUP_VERSION, parseBackupData, type BackupSnapshot } from './backupFormat';
import { MEMORY_RULE } from './memoryRule';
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
  /**
   * `MEMORY_RULE`: the scheduling rule this device replays cards under. Two devices on different rules would each
   * replay the same reviews to different memories, so the older one is told to update. Absent from a message of an
   * app older than this field: unknown, allowed.
   */
  memoryRule?: number;
  /**
   * `SONG_WIRE`: this side understands `songs` messages (docs/songs.md 18). Absent from an older app, which must never be sent
   * one. It decides nothing about merging.
   */
  songs?: number;
}

export function localCompat(dictionary: string): SyncCompat {
  return { backup: BACKUP_VERSION, schema: USER_SCHEMA_VERSION, dictionary, memoryRule: MEMORY_RULE, songs: SONG_WIRE };
}

export function isSyncCompat(value: unknown): value is SyncCompat {
  const c = value as Partial<SyncCompat> | null;
  return (
    !!c &&
    Number.isInteger(c.backup) &&
    Number.isInteger(c.schema) &&
    typeof c.dictionary === 'string' &&
    (c.memoryRule === undefined || Number.isInteger(c.memoryRule)) &&
    (c.songs === undefined || Number.isInteger(c.songs))
  );
}

export type CompatResult = { ok: true; note: string | null } | { ok: false; message: string };

/**
 * Refuses when the backup format or the user schema differs (one side can't read the other's newer data), naming
 * the app to update; likewise when both sides state a memory rule and the rules differ (the one with the lower rule
 * updates); a different dictionary only gets a note (ids are stable across rebuilds, constraint 2).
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
  if (theirs.memoryRule !== undefined && mine.memoryRule !== undefined && theirs.memoryRule !== mine.memoryRule) {
    const older = theirs.memoryRule < mine.memoryRule ? names.theirs : names.mine;
    return { ok: false, message: `Update ${older}: the two schedule cards by different rules yet.` };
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
 * compat rule failed (each side words its own message from the other's `compat`); `songs`: about songs' English, only to a
 * side that said it understands (`takesSongs`), and only after the first sync of the connection.
 */
export interface LinkMessage {
  type: 'snapshot' | 'merged' | 'refused' | 'songs';
  /** "Onigi Reader", "iPhone", "iPad". */
  device: string;
  compat: SyncCompat;
  snapshot?: BackupSnapshot;
  songs?: SongsFromPhone | SongsFromPc;
}

/** Whether the other side may be sent `songs` messages. */
export const takesSongs = (theirs: SyncCompat): boolean => (theirs.songs ?? 0) >= 1;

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
  /** Not read yet: `readFromPhone` / `readFromPc` (utils/songWire.ts). */
  songs: unknown;
}

/** Checks a received message's envelope; throws if it isn't one. */
export function decodeLinkMessage(text: string): ReceivedLinkMessage {
  const raw = JSON.parse(text) as Partial<Record<keyof LinkMessage, unknown>> | null;
  if (!raw || (raw.type !== 'snapshot' && raw.type !== 'merged' && raw.type !== 'refused' && raw.type !== 'songs')) {
    throw new Error('Not a link message.');
  }
  if (typeof raw.device !== 'string' || !isSyncCompat(raw.compat)) throw new Error('Not a link message.');
  return { type: raw.type, device: raw.device.slice(0, 40), compat: raw.compat, snapshot: raw.snapshot, songs: raw.songs };
}

/**
 * The snapshot of a message that passed `checkCompat`, through the backup parser (10.2). It came out of `JSON.parse`
 * (`decodeLinkMessage`), so it is plain JSON already: checked as it is, not written out and read again.
 */
export function parseLinkSnapshot(message: ReceivedLinkMessage): BackupSnapshot {
  return parseBackupData(message.snapshot);
}
