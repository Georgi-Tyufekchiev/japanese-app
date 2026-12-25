import { done } from '../../data/idb';
import type { Checks } from './validate';
import type { SkipReason } from './plan';

/**
 * What a prepared song leaves on this PC (docs/batch-c-song-translation.md C3): the model's English, hashes, where each
 * line stands and short reason codes. Never a lyric line, a window, a prompt or a title. A cache: in no file, backup or
 * sync. Background script only. Every write is one transaction, resolved only once it has committed.
 */

const DB = 'onigi-reader-song-prep';
const STORES = ['profiles', 'generations', 'revisions', 'songs'] as const;
type StoreName = (typeof STORES)[number];

/** What the English was made with. A change of any of it is another profile, so nothing is reused across it. */
export interface Profile {
  key: string;
  model: string;
  digest: string;
  ollama: string;
  template: string;
  prompt: string;
  schema: string;
  options: Record<string, number>;
  think: boolean;
  language: 'en';
  normalization: 'nfc-v1';
  createdAt: number;
}

export type ResultStatus = 'ready' | 'unresolved' | 'failed';

export interface Generation {
  key: string;
  profile: string;
  status: ResultStatus;
  english: string | null;
  reason: string | null;
  checks: Checks;
  checksVersion: number;
  createdAt: number;
  /** The model was confirmed after the reply. Missing on records of the first version. */
  verified?: boolean;
}

export interface RevisionRow {
  index: number;
  context: string;
  status: ResultStatus | SkipReason;
  generation: string | null;
  reason: string | null;
}

export interface Revision {
  key: string;
  songKey: string;
  source: string;
  profile: string;
  model: string;
  coverage: string;
  alignmentVersion: number;
  checksVersion: number;
  parse: 'lrc-v1';
  state: 'staged' | 'ready';
  rows: RevisionRow[];
  createdAt: number;
  publishedAt: number | null;
}

export type JobState = 'queued' | 'running' | 'staged' | 'ready' | 'failed' | 'unresolved' | 'cancelled' | 'stale';

export interface JobItem {
  index: number;
  context: string;
  status: 'queued' | 'running' | ResultStatus;
  generation: string | null;
  reason: string | null;
}

export interface Job {
  token: string;
  state: JobState;
  reason: string | null;
  profile: string;
  model: string;
  coverage: string;
  items: JobItem[];
  startedAt: number;
  updatedAt: number;
}

export interface SongRecord {
  songKey: string;
  source: string;
  active: string | null;
  job: Job | null;
}

/** A song as stored: its record, the published revision, and the English that revision points at. */
export interface StoredSong {
  song: SongRecord | null;
  revision: Revision | null;
  english: Map<string, string | null>;
}

export class StoreError extends Error {
  constructor(readonly kind: 'full' | 'unavailable') {
    super(`song store: ${kind}`);
  }
}

/** The song's job is no longer this run's: it was replaced or removed, so nothing of this run is written. */
export class Superseded extends Error {}

/** A revision waiting to be published is kept beside the published one, never over it. */
const stagedKey = (songKey: string) => `staged:${songKey}`;
type Staged = Revision & { publishAs: string };

const finished = (state: JobState) => state !== 'queued' && state !== 'running' && state !== 'staged';

const storeError = (error: unknown) =>
  error instanceof StoreError ? error : new StoreError((error as { name?: unknown } | null)?.name === 'QuotaExceededError' ? 'full' : 'unavailable');

type Get = (name: StoreName) => IDBObjectStore;

export interface SongStore {
  read(songKey: string): Promise<StoredSong>;
  /** The profile stored under a key, or null. */
  profile(key: string): Promise<Profile | null>;
  /** A result that may be reused: confirmed, or one a published song already holds. */
  generation(key: string): Promise<Generation | null>;
  /** Starts a job: its token is from now on the only one that may write this song. */
  claim(songKey: string, source: string, job: Job, profile: Profile): Promise<void>;
  updateJob(songKey: string, job: Job): Promise<void>;
  /** A result and the lines it answers, together. */
  commitItem(songKey: string, job: Job, generation: Generation): Promise<void>;
  stage(songKey: string, job: Job, revision: Revision): Promise<void>;
  /** Makes the staged revision the song's, all of it or nothing. */
  publish(songKey: string, job: Job, now: number): Promise<void>;
  removeSong(songKey: string): Promise<void>;
  /** Deletes results and profiles that no song points at. */
  cleanup(): Promise<void>;
}

export function createSongStore(factory: IDBFactory = indexedDB): SongStore {
  let opened: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DB, 1);
      request.onupgradeneeded = () => {
        for (const name of STORES) request.result.createObjectStore(name, { keyPath: name === 'songs' ? 'songKey' : 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error: unknown) => {
      opened = null;
      throw error;
    });
    return opened;
  }

  /**
   * One transaction. `work` may await only this transaction's own requests: awaiting anything else would let it commit
   * half done. A quota error shows up when it commits, as the transaction's error.
   */
  async function transact<T>(mode: IDBTransactionMode, work: (store: Get) => Promise<T>): Promise<T> {
    let tx: IDBTransaction;
    try {
      tx = (await open()).transaction([...STORES], mode);
    } catch (error) {
      throw storeError(error);
    }
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
    committed.catch(() => undefined);
    try {
      const result = await work((name) => tx.objectStore(name));
      await committed;
      return result;
    } catch (error) {
      try {
        tx.abort();
      } catch {
        // Already over.
      }
      if (error instanceof Superseded) throw error;
      throw storeError(tx.error ?? error);
    }
  }

  const get = async <T>(store: IDBObjectStore, key: string): Promise<T | null> => ((await done(store.get(key))) as T | undefined) ?? null;
  const all = async <T>(store: IDBObjectStore): Promise<T[]> => (await done(store.getAll())) as T[];

  /** A write for a running job: only while the song's job is still its own. */
  async function own(store: Get, songKey: string, job: Job): Promise<SongRecord> {
    const song = await get<SongRecord>(store('songs'), songKey);
    if (!song || song.job?.token !== job.token) throw new Superseded();
    return song;
  }

  async function writeJob(store: Get, songKey: string, job: Job): Promise<void> {
    const song = await own(store, songKey, job);
    await done(store('songs').put({ ...song, job }));
    if (finished(job.state)) await done(store('revisions').delete(stagedKey(songKey)));
  }

  /** The result keys that a revision or a job still points at. */
  async function referenced(store: Get): Promise<Set<string>> {
    const revisions = await all<Revision>(store('revisions'));
    const songs = await all<SongRecord>(store('songs'));
    const items = [...revisions.flatMap((r) => r.rows), ...songs.flatMap((s) => s.job?.items ?? [])];
    return new Set(items.flatMap((item) => (item.generation ? [item.generation] : [])));
  }

  /** Deletes a song and its revisions, and says which results they pointed at. */
  async function drop(store: Get, song: SongRecord | null, songKey: string): Promise<string[]> {
    const revisions = (await all<Revision>(store('revisions'))).filter((r) => r.songKey === songKey);
    for (const revision of revisions) await done(store('revisions').delete(revision.key));
    await done(store('songs').delete(songKey));
    const items = [...revisions.flatMap((r) => r.rows), ...(song?.job?.items ?? [])];
    return items.flatMap((item) => (item.generation ? [item.generation] : []));
  }

  return {
    read: (songKey) =>
      transact('readonly', async (store) => {
        const song = await get<SongRecord>(store('songs'), songKey);
        const revision = song?.active ? await get<Revision>(store('revisions'), song.active) : null;
        const english = new Map<string, string | null>();
        for (const row of revision?.rows ?? []) {
          if (row.status !== 'ready' || !row.generation || english.has(row.generation)) continue;
          english.set(row.generation, (await get<Generation>(store('generations'), row.generation))?.english ?? null);
        }
        return { song, revision, english };
      }),
    profile: (key) => transact('readonly', (store) => get<Profile>(store('profiles'), key)),
    generation: (key) =>
      transact('readonly', async (store) => {
        const found = await get<Generation>(store('generations'), key);
        if (!found || found.verified) return found;
        const revisions = await all<Revision>(store('revisions'));
        return revisions.some((r) => r.state === 'ready' && r.rows.some((row) => row.generation === key)) ? found : null;
      }),
    claim: (songKey, source, job, profile) =>
      transact('readwrite', async (store) => {
        const song = await get<SongRecord>(store('songs'), songKey);
        if (!(await get(store('profiles'), profile.key))) await done(store('profiles').put(profile));
        await done(store('revisions').delete(stagedKey(songKey)));
        await done(store('songs').put({ songKey, source, active: song?.active ?? null, job }));
      }),
    updateJob: (songKey, job) => transact('readwrite', (store) => writeJob(store, songKey, job)),
    commitItem: (songKey, job, generation) =>
      transact('readwrite', async (store) => {
        await writeJob(store, songKey, job);
        await done(store('generations').put(generation));
      }),
    stage: (songKey, job, revision) =>
      transact('readwrite', async (store) => {
        await writeJob(store, songKey, job);
        const staged: Staged = { ...revision, key: stagedKey(songKey), publishAs: revision.key, state: 'staged', publishedAt: null };
        await done(store('revisions').put(staged));
      }),
    publish: (songKey, job, now) =>
      transact('readwrite', async (store) => {
        const song = await own(store, songKey, job);
        const staged = await get<Staged>(store('revisions'), stagedKey(songKey));
        if (!staged) throw new Superseded();
        const { publishAs, ...revision } = staged;
        for (const other of await all<Revision>(store('revisions'))) {
          if (other.songKey === songKey) await done(store('revisions').delete(other.key));
        }
        await done(store('revisions').put({ ...revision, key: publishAs, state: 'ready', publishedAt: now }));
        await done(store('songs').put({ ...song, active: publishAs, job }));
        // The same song's earlier lyrics: replaced now that these are published (their results stay for reuse).
        for (const other of await all<SongRecord>(store('songs'))) {
          if (other.source === song.source && other.songKey !== songKey) await drop(store, other, other.songKey);
        }
      }),
    removeSong: (songKey) =>
      transact('readwrite', async (store) => {
        const mine = await drop(store, await get<SongRecord>(store('songs'), songKey), songKey);
        const kept = await referenced(store);
        for (const key of new Set(mine)) if (!kept.has(key)) await done(store('generations').delete(key));
      }),
    cleanup: () =>
      transact('readwrite', async (store) => {
        const kept = await referenced(store);
        const profiles = new Set<string>();
        for (const generation of await all<Generation>(store('generations'))) {
          if (kept.has(generation.key)) profiles.add(generation.profile);
          else await done(store('generations').delete(generation.key));
        }
        for (const revision of await all<Revision>(store('revisions'))) profiles.add(revision.profile);
        for (const song of await all<SongRecord>(store('songs'))) if (song.job) profiles.add(song.job.profile);
        for (const profile of await all<Profile>(store('profiles'))) {
          if (!profiles.has(profile.key)) await done(store('profiles').delete(profile.key));
        }
      }),
  };
}
