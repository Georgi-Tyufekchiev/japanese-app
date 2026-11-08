import { MAX_FILE_CHARS } from '../subtitles/types';

/**
 * What the learner has set for one song or video, kept on this PC only (docs/pc-reader.md 4.6): the search they
 * corrected, the timing they adjusted, the `.lrc` file they dropped. Pure here; `memoryStore.ts` keeps it in storage.
 * The list-keeping (`readEntriesWith`, `patchEntries`) is shared with the subtitle files' memory.
 */
export interface SongMemory {
  offsetMs?: number;
  fix?: { artist: string; title: string };
  lrc?: string;
}

export type MemoryEntries<T extends object = SongMemory> = [string, T][];

/** Songs remembered (least recently used go first). A dropped file is a few KB, so this stays well under the quota. */
export const MEMORY_MAX = 80;
export const MAX_OFFSET_MS = 60_000;

const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null);

/** One remembered song as stored, checked: anything of the wrong shape is dropped, never trusted. */
export function readSongMemory(raw: unknown): SongMemory {
  const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: SongMemory = {};
  if (typeof m.offsetMs === 'number' && Number.isFinite(m.offsetMs) && Math.abs(m.offsetMs) <= MAX_OFFSET_MS) out.offsetMs = Math.round(m.offsetMs);
  const fix = m.fix as { artist?: unknown; title?: unknown } | undefined;
  const title = text(fix?.title, 300);
  const artist = text(fix?.artist, 300);
  if (title && title.trim() && artist !== null) out.fix = { artist, title };
  const lrc = text(m.lrc, MAX_FILE_CHARS);
  if (lrc && lrc.trim()) out.lrc = lrc;
  return out;
}

/** The entries as stored (a list of [key, value]), each value checked by `read`; the latest `max` are kept. */
export function readEntriesWith<T extends object>(stored: unknown, read: (raw: unknown) => T, max: number): MemoryEntries<T> {
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((e): e is [string, unknown] => Array.isArray(e) && typeof e[0] === 'string' && e[0].length <= 100)
    .map(([k, v]) => [k, read(v)] as [string, T])
    .slice(-max);
}

export const readEntries = (stored: unknown): MemoryEntries => readEntriesWith(stored, readSongMemory, MEMORY_MAX);

/** A field set to null is forgotten; the song moves to the end of the list. */
export type MemoryPatch<T extends object = SongMemory> = { [K in keyof T]?: T[K] | null };

export function patchEntries<T extends object>(
  entries: MemoryEntries<T>,
  key: string,
  patch: MemoryPatch<T>,
  read: (raw: unknown) => T,
  max: number,
): MemoryEntries<T> {
  const before = entries.find(([k]) => k === key)?.[1] ?? {};
  const next: Record<string, unknown> = { ...before };
  for (const [field, value] of Object.entries(patch)) {
    if (value === null || value === undefined) delete next[field];
    else next[field] = value;
  }
  const merged = read(next);
  const rest = entries.filter(([k]) => k !== key);
  return (Object.keys(merged).length ? [...rest, [key, merged] as [string, T]] : rest).slice(-max);
}

export const patchMemory = (entries: MemoryEntries, key: string, patch: MemoryPatch, max = MEMORY_MAX): MemoryEntries =>
  patchEntries(entries, key, patch, readSongMemory, max);

/** The timing correction that makes the line sung now start at the player's time (the "this line starts now" tool). */
export const offsetToStartAt = (playerMs: number, lineStartMs: number) =>
  Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, Math.round(playerMs - lineStartMs)));

/** Timing only matters for lyrics that were timed by someone else's recording: Apple's own match the song exactly. */
export const offsetApplies = (source: 'apple' | 'lrclib' | 'youtube' | 'file') => source === 'lrclib' || source === 'file';
