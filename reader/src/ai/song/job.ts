import { writeHintFile } from '@/utils/songHints';

import type { Ollama } from '../ollama';
import type { AiSettings } from '../translate';
import { sha256Json } from './keys';
import type { SongPrepMode, SongPrepStatus, SongRequest } from './messages';
import { ALIGNMENT_VERSION, planSong, type SongPlan, type SongWindow } from './plan';
import { resolveProfile, stillPinned } from './profile';
import { generationKey, songChatBody, songContent } from './request';
import { StoreError, Superseded, type Generation, type Job, type JobItem, type JobState, type Revision, type SongStore, type StoredSong } from './store';
import { CHECKS_VERSION, checkEnglish, leakedRows, readReply, type LeakItem, type Reply } from './validate';

/**
 * Preparing one song (docs/batch-c-song-translation.md C3): one run at a time, only when asked. Each result is stored
 * with the lines it answers before it is reported, a finished set is published in one step, and a run that was stopped,
 * replaced or outlived by its page writes nothing more. Pure of the browser: everything comes in through `deps`.
 */

const CONFIRM_MS = 5_000;

export interface SongJobDeps {
  store: SongStore;
  ollama: Pick<Ollama, 'run' | 'cancel' | 'post' | 'get'>;
  loadSettings: () => Promise<AiSettings>;
  now: () => number;
  uuid: () => string;
  confirmMs?: number;
}

/** The page that asked. */
export interface SongPage {
  status(status: SongPrepStatus): void;
  /** Asks for its rows again before publishing; it answers with `SongRun.confirm`. */
  confirm(token: string): void;
}

export interface SongRun {
  /** The status the run ended with. */
  readonly done: Promise<SongPrepStatus>;
  readonly stopped: boolean;
  stop(): void;
  confirm(token: string, request: SongRequest): void;
}

interface Run {
  token: string;
  owner: string;
  source: string;
  stopped: boolean;
  answer: ((request: SongRequest | null) => void) | null;
}

/** How a run ended, when storage may not say so. */
interface End {
  state: SongPrepStatus['state'];
  reason: string | null;
}

const NOTHING: StoredSong = { song: null, revision: null, english: new Map() };
const storageReason = (error: unknown) => (error instanceof StoreError && error.kind === 'full' ? 'storage-full' : 'storage');

/** What the cross-row check compares: the source's own English, and the generated English by row. */
function leakItems(plan: SongPlan, rows: SongRequest['rows'], made: ReadonlyMap<number, string>): LeakItem[] {
  return plan.occurrences.flatMap((o): LeakItem[] => {
    const human = rows[o.index].english?.trim();
    if (o.skip === 'covered' && human) return [{ index: o.index, target: o.window.target, english: human, human: true }];
    const english = made.get(o.index);
    return english === undefined ? [] : [{ index: o.index, target: o.window.target, english }];
  });
}

const resultOf = (item: { index: number; generation: string | null }) => `${item.index} ${item.generation}`;

/** The page's view: the counts for its rows now, and the published English that still holds for them. */
function statusOf(plan: SongPlan, request: SongRequest['rows'], stored: StoredSong, enabled: boolean, liveToken: string | null): SongPrepStatus {
  const wanted = new Map(plan.occurrences.filter((o) => o.skip === null).map((o) => [o.index, o]));
  const current = <T extends { index: number; context: string }>(items: readonly T[]) => items.filter((i) => wanted.get(i.index)?.context === i.context);
  const published = current(stored.revision?.rows ?? []);
  const job = stored.song?.job ?? null;

  // Stored English is held to today's checks and today's lines, whatever was true when it was published.
  const passing = new Map<number, string>();
  for (const row of published) {
    const english = row.status === 'ready' && row.generation ? stored.english.get(row.generation) : null;
    if (typeof english === 'string' && checkEnglish(english, wanted.get(row.index)!.window).status === 'ready') passing.set(row.index, english);
  }
  const leaked = leakedRows(leakItems(plan, request, passing));
  // The latest run's verdict on the very same result, if it was reached over the same source English.
  const judged = job && job.coverage === plan.coverage ? job.items : [];
  const refused = new Set(judged.filter((i) => i.status === 'unresolved' || i.status === 'failed').map(resultOf));
  const rows: SongPrepStatus['rows'] = [];
  const withheld = new Set<string>();
  for (const row of published) {
    if (row.status !== 'ready') continue;
    const english = passing.get(row.index);
    if (english === undefined || leaked.has(row.index) || refused.has(resultOf(row))) withheld.add(resultOf(row));
    else rows.push({ index: row.index, english });
  }
  const running = job !== null && job.token === liveToken;
  // Until the job has published, its own items say how far it got.
  const counted = (job && job.state !== 'ready' ? current(job.items) : published).map((i) =>
    i.status === 'ready' && withheld.has(resultOf(i)) ? 'unresolved' : i.status,
  );
  const count = (status: string) => counted.filter((s) => s === status).length;
  const base = {
    missing: wanted.size,
    covered: plan.occurrences.filter((o) => o.skip === 'covered').length,
    done: job && job.state !== 'ready' ? count('ready') : rows.length,
    failed: count('failed'),
    unresolved: count('unresolved'),
    model: running ? job.model : (stored.revision?.model ?? null),
    rows,
  };
  const as = (state: SongPrepStatus['state'], reason: string | null = null): SongPrepStatus => ({ state, reason, ...base });
  if (!enabled) return { ...as('off'), done: rows.length, rows: [] };
  if (running) return as('running');
  if (!wanted.size) return as('covered');
  if (job && (job.state === 'queued' || job.state === 'running' || job.state === 'staged')) return as('interrupted');
  if (job?.state === 'cancelled' || job?.state === 'stale') return as(job.state, job.reason);
  if (job?.state === 'failed' || job?.state === 'unresolved') return as('failed', job.reason);
  if (!stored.revision) return as('none');
  return as(rows.length === wanted.size ? 'ready' : 'partial');
}

export function createSongJobs(deps: SongJobDeps) {
  const { store, ollama } = deps;
  let current: Run | null = null;
  /** The latest run, for a removal to wait on. */
  let finishing: Promise<unknown> = Promise.resolve();

  const live = (run: Run) => !run.stopped && current === run;

  function stop(run: Run): void {
    if (run.stopped) return;
    run.stopped = true;
    ollama.cancel(run.owner);
    run.answer?.(null);
  }

  /** Reads only: asking how a song stands writes nothing and asks Ollama nothing. */
  async function status(request: SongRequest): Promise<SongPrepStatus> {
    const plan = await planSong(request.source, request.rows);
    const enabled = (await deps.loadSettings()).enabled;
    try {
      return statusOf(plan, request.rows, await store.read(plan.songKey), enabled, current?.token ?? null);
    } catch (error) {
      return { ...statusOf(plan, request.rows, NOTHING, enabled, null), state: enabled ? 'failed' : 'off', reason: storageReason(error) };
    }
  }

  /**
   * The file that takes the shown English to the phone (utils/songHints.ts): exactly a status read's rows, with the
   * profile of the revision they come from. Reads only. Null: nothing to send, or it can't be read.
   */
  async function exportFile(request: SongRequest): Promise<string | null> {
    try {
      const plan = await planSong(request.source, request.rows);
      if (!(await deps.loadSettings()).enabled) return null;
      const stored = await store.read(plan.songKey);
      const { rows } = statusOf(plan, request.rows, stored, true, null);
      if (!rows.length || !stored.revision) return null;
      const profile = await store.profile(stored.revision.profile);
      if (!profile) return null;
      return writeHintFile(request.source, request.rows.map((r) => r.text), { ...profile, think: false }, rows);
    } catch {
      return null;
    }
  }

  /** One window: asked once, and once more when the reply or the connection broke. Null: the run was stopped. */
  async function ask(run: Run, settings: AiSettings, window: SongWindow): Promise<Reply | { problem: string } | null> {
    for (let attempt = 0; ; attempt++) {
      if (!(await deps.loadSettings()).enabled) return { problem: 'off' };
      if (!live(run)) return null;
      const posted = await ollama.run('/api/chat', songChatBody(settings, window), run.owner);
      if (!live(run)) return null;
      if ('problem' in posted) {
        if (attempt === 0 && (posted.problem === 'unreachable' || posted.problem === 'timeout' || posted.problem === 'failed')) continue;
        return { problem: posted.problem };
      }
      const reply = readReply(posted.json, window);
      if (attempt === 0 && reply.status === 'failed' && reply.retry) continue;
      return reply;
    }
  }

  /** The page's rows again, or null when it doesn't answer (closed, or the run was stopped). */
  function confirmed(run: Run, page: SongPage): Promise<SongRequest | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => run.answer?.(null), deps.confirmMs ?? CONFIRM_MS);
      run.answer = (request) => {
        clearTimeout(timer);
        run.answer = null;
        resolve(request);
      };
      page.confirm(run.token);
    });
  }

  async function execute(run: Run, request: SongRequest, mode: SongPrepMode, page: SongPage): Promise<SongPrepStatus> {
    const settings = await deps.loadSettings();
    const plan = await planSong(request.source, request.rows);
    let stored = NOTHING;
    let job: Job | null = null;

    /** The status now, with how the run ended laid over it when there was one. */
    const report = (end?: End): SongPrepStatus => {
      const song = job ? { songKey: plan.songKey, source: run.source, active: stored.song?.active ?? null, job } : stored.song;
      const now = statusOf(plan, request.rows, { ...stored, song }, settings.enabled && end?.state !== 'off', end ? null : run.token);
      return end && end.state !== 'off' ? { ...now, ...end } : now;
    };

    const change = (state: JobState, reason: string | null = null): Job => (job = { ...job!, state, reason, updatedAt: deps.now() });

    /** Ends the job: what was running goes back to the queue, committed work stays. */
    async function finish(state: 'failed' | 'unresolved' | 'cancelled' | 'stale', reason: string | null): Promise<SongPrepStatus> {
      job = { ...job!, items: job!.items.map((i) => (i.status === 'running' ? { ...i, status: 'queued' } : i)) };
      await store.updateJob(plan.songKey, change(state, reason));
      return report({ state: reason === 'off' ? 'off' : state === 'unresolved' ? 'failed' : state, reason });
    }

    try {
      stored = await store.read(plan.songKey);
      if (!settings.enabled) return report({ state: 'off', reason: null });
      if (!live(run)) return report({ state: 'cancelled', reason: null });
      const wanted = plan.occurrences.filter((o) => o.skip === null);
      if (!wanted.length) return report({ state: 'covered', reason: null });

      const resolved = await resolveProfile(settings, ollama, deps.now());
      if (!live(run)) return report({ state: 'cancelled', reason: null });
      if ('problem' in resolved) return report({ state: 'failed', reason: resolved.problem });
      const { profile } = resolved;

      // Equal windows share one key, so one request answers each of them.
      const windows = new Map<string, SongWindow>();
      const items: JobItem[] = [];
      for (const { index, context, window } of wanted) {
        const key = await generationKey(profile.key, songContent(window));
        windows.set(key, window);
        items.push({ index, context, status: 'queued', generation: key, reason: null });
      }
      if (!live(run)) return report({ state: 'cancelled', reason: null });
      const startedAt = deps.now();
      job = { token: run.token, state: 'queued', reason: null, profile: profile.key, model: profile.model, coverage: plan.coverage, items, startedAt, updatedAt: startedAt };
      await store.claim(plan.songKey, run.source, job, profile);

      const english = new Map<string, string>();
      const mark = (key: string, status: JobItem['status'], reason: string | null) => {
        job = { ...job!, items: job!.items.map((i) => (i.generation === key ? { ...i, status, reason } : i)) };
        change('running');
      };
      for (const [key, window] of windows) {
        if (!live(run)) return await finish('cancelled', null);
        const kept = await store.generation(key);
        let result: Generation;
        // Ready English is checked again below; a refusal by other checks may no longer hold, so it is asked again.
        if (kept && (kept.status === 'ready' || (kept.checksVersion === CHECKS_VERSION && (kept.status !== 'failed' || mode !== 'retry')))) {
          result = kept;
          const again = kept.status === 'ready' && kept.english !== null ? checkEnglish(kept.english, window) : null;
          // Refused now: for this job only. The stored record stays as it was.
          if (again && again.status !== 'ready') result = { ...kept, status: again.status, english: null, reason: again.reason };
          mark(key, result.status, result.reason);
          await store.updateJob(plan.songKey, job);
        } else {
          mark(key, 'running', null);
          await store.updateJob(plan.songKey, job);
          page.status(report());
          const reply = await ask(run, settings, window);
          if (!reply || !live(run)) return await finish('cancelled', null);
          if ('problem' in reply) {
            const off = reply.problem === 'off';
            return await finish(off || reply.problem === 'cancelled' ? 'cancelled' : 'failed', reply.problem === 'cancelled' ? null : reply.problem);
          }
          // Nothing of a reply is kept until the model that gave it is confirmed.
          const pinned = await stillPinned(profile, ollama);
          if (!live(run)) return await finish('cancelled', null);
          if (pinned === 'changed') return await finish('stale', 'profile');
          if (pinned !== 'ok') return await finish('failed', pinned.problem);
          result = {
            key,
            profile: profile.key,
            status: reply.status,
            english: reply.status === 'ready' ? reply.english : null,
            reason: reply.status === 'ready' ? null : reply.reason,
            checks: reply.status === 'failed' ? {} : reply.checks,
            checksVersion: CHECKS_VERSION,
            createdAt: deps.now(),
            verified: true,
          };
          mark(key, result.status, result.reason);
          await store.commitItem(plan.songKey, job, result);
        }
        if (result.status === 'ready' && result.english !== null) english.set(key, result.english);
        page.status(report());
      }
      if (!live(run)) return await finish('cancelled', null);

      // Across rows: English that looks like the line beside it is withheld.
      const byIndex = new Map(job.items.map((i) => [i.index, i]));
      const made = new Map(job.items.flatMap((i): [number, string][] => (english.has(i.generation ?? '') ? [[i.index, english.get(i.generation!)!]] : [])));
      const leaked = leakedRows(leakItems(plan, request.rows, made));
      job = { ...job, items: job.items.map((i) => (leaked.has(i.index) ? { ...i, status: 'unresolved', reason: 'neighbour-english' } : i)) };
      if (!job.items.some((i) => i.status === 'ready')) {
        return await finish(job.items.some((i) => i.status === 'failed') ? 'failed' : 'unresolved', 'no-english');
      }

      const revision: Revision = {
        key: await sha256Json(['jp-revision-v1', plan.songKey, profile.key, plan.coverage, ALIGNMENT_VERSION, CHECKS_VERSION]),
        songKey: plan.songKey,
        source: run.source,
        profile: profile.key,
        model: profile.model,
        coverage: plan.coverage,
        alignmentVersion: ALIGNMENT_VERSION,
        checksVersion: CHECKS_VERSION,
        parse: 'lrc-v1',
        state: 'staged',
        rows: plan.occurrences.map((o) => {
          const item = byIndex.has(o.index) ? job!.items.find((i) => i.index === o.index)! : null;
          return item
            ? { index: o.index, context: o.context, status: item.status as 'ready' | 'unresolved' | 'failed', generation: item.generation, reason: item.reason }
            : { index: o.index, context: o.context, status: o.skip!, generation: null, reason: null };
        }),
        createdAt: deps.now(),
        publishedAt: null,
      };
      if (!live(run)) return await finish('cancelled', null);
      await store.stage(plan.songKey, change('staged'), revision);

      if (!live(run)) return await finish('cancelled', null);

      // The world may have moved while the model worked: the lyrics, their English, the model.
      const again = await confirmed(run, page);
      if (!live(run)) return await finish('cancelled', null);
      if (!again) return await finish('cancelled', 'interrupted');
      const now = await planSong(again.source, again.rows);
      if (now.songKey !== plan.songKey || now.coverage !== plan.coverage) return await finish('stale', 'source');
      const latest = await deps.loadSettings();
      if (!latest.enabled) return await finish('cancelled', 'off');
      const pinned = await resolveProfile(latest, ollama, deps.now());
      if (!live(run)) return await finish('cancelled', null);
      if ('problem' in pinned) return await finish('failed', pinned.problem);
      if (pinned.profile.key !== profile.key) return await finish('stale', 'profile');
      await store.publish(plan.songKey, change('ready'), deps.now());
      job = null;
      stored = await store.read(plan.songKey);
      return statusOf(plan, request.rows, stored, true, null);
    } catch (error) {
      ollama.cancel(run.owner);
      if (error instanceof Superseded) {
        job = null;
        return report({ state: 'cancelled', reason: null });
      }
      if (!(error instanceof StoreError)) return report({ state: 'failed', reason: 'failed' });
      const reason = storageReason(error);
      // Said in the store too, if it still takes a write; if not, only this reply knows.
      return job ? finish('failed', reason).catch(() => report({ state: 'failed', reason })) : report({ state: 'failed', reason });
    }
  }

  return {
    status,
    exportFile,
    /** Null when another run holds the slot. The slot is taken before anything is awaited. */
    run(request: SongRequest, mode: SongPrepMode, page: SongPage): SongRun | null {
      if (current && !current.stopped) return null;
      const token = deps.uuid();
      const run: Run = { token, owner: `song:${token}`, source: request.source, stopped: false, answer: null };
      current = run;
      const ended = execute(run, request, mode, page).finally(() => {
        if (current === run) current = null;
      });
      finishing = ended.catch(() => undefined);
      return {
        done: ended,
        get stopped() {
          return run.stopped;
        },
        stop: () => stop(run),
        confirm: (answered, again) => {
          if (answered === run.token) run.answer?.(again);
        },
      };
    },
    /** Takes a song's prepared English away. A run on it is stopped and waited for first. */
    async remove(request: SongRequest): Promise<SongPrepStatus> {
      if (current?.source === request.source) {
        stop(current);
        await finishing;
      }
      const plan = await planSong(request.source, request.rows);
      try {
        await store.removeSong(plan.songKey);
      } catch (error) {
        return { ...(await status(request)), state: 'failed', reason: storageReason(error) };
      }
      return status(request);
    },
    async cleanup(): Promise<boolean> {
      try {
        await store.cleanup();
        return true;
      } catch {
        return false;
      }
    },
  };
}

export type SongJobs = ReturnType<typeof createSongJobs>;
