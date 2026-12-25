import { IDBObjectStore as ObjectStore } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dump, ENGLISH, LINES, prepare, records, row, song, start, world } from './fakes';
import type { SongRequest } from '../messages';

afterEach(async () => {
  // A finished world's unload (100 ms after its last call) must not land in the next test's pretend server.
  await new Promise((resolve) => setTimeout(resolve, 150));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 200));
const asked = (w: ReturnType<typeof world>, n: number) => vi.waitFor(() => expect(w.server.asked).toHaveLength(n));
const unloads = (w: ReturnType<typeof world>) => w.server.paths.filter((p) => p === '/api/generate').length;
const english = (rows: { index: number; english: string }[]) => rows.map((r) => [r.index, r.english]);

describe('preparing a song', () => {
  it('asks only for unique eligible windows and keeps the source’s own English out of it', async () => {
    const w = world();
    const chorus = ['青い鳥が空を飛ぶ', '白い雲を見ていた', '赤い靴で歩こう'];
    const request: SongRequest = {
      source: 'lrclib:7',
      rows: [
        ...chorus.map((t) => row(t)),
        ...chorus.map((t) => row(t)),
        row('夜の海はしずかだ', 'Given English.'),
        row('山の上で歌う', null, 'uncertain'),
        row(''),
        row('la la la'),
      ],
    };
    const status = await prepare(w.jobs, request);
    // Rows 1 and 4 have the same neighbours; 0, 2, 3 and 5 do not.
    expect(w.server.asked).toHaveLength(5);
    expect(status).toMatchObject({ state: 'ready', missing: 6, covered: 1, done: 6, failed: 0, unresolved: 0, model: 'gemma4:26b' });
    expect(status.rows.map((r) => r.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(request.rows[6].english).toBe('Given English.');
    const stored = await dump(w.factory);
    for (const { text } of request.rows) if (text) expect(stored).not.toContain(text);
  });

  it('a finished song again: no request, no unload', async () => {
    const w = world();
    await prepare(w.jobs, song());
    // Let the first run's unload (and any left over from the test before) go by.
    await settle();
    expect(unloads(w)).toBeGreaterThan(0);
    w.server.paths.length = 0;
    const status = await prepare(w.jobs, song());
    await settle();
    expect(status.state).toBe('ready');
    expect(w.server.asked).toHaveLength(LINES.length);
    expect(unloads(w)).toBe(0);
  });

  it('writes nothing for a reply that comes after Stop, and resume asks only for the rest', async () => {
    const w = world();
    w.server.answer = (t) => (t === LINES[2] ? 'hang' : ENGLISH[t]);
    // A transport that answers even though the run was stopped.
    const deaf = w.boot({ ollama: { get: w.ollama.get, post: w.ollama.post, run: w.ollama.run, cancel: () => undefined } });
    const first = start(deaf, song());
    await asked(w, 3);
    expect((await deaf.status(song())).state).toBe('running');
    first.run.stop();
    w.server.release('Too late.');
    expect(await first.run.done).toMatchObject({ state: 'cancelled', done: 2, rows: [] });
    expect(await dump(w.factory)).not.toContain('Too late.');
    w.server.answer = (t) => ENGLISH[t];
    w.server.asked.length = 0;
    expect((await prepare(w.jobs, song(), 'resume')).state).toBe('ready');
    expect(w.server.asked).toEqual(LINES.slice(2));
  });

  it('after a worker restart it is interrupted, asks nothing until started, then reuses what was committed', async () => {
    const w = world();
    w.server.answer = (t) => (t === LINES[2] ? 'hang' : ENGLISH[t]);
    start(w.jobs, song());
    await asked(w, 3);
    const after = w.boot();
    w.server.paths.length = 0;
    expect(await after.status(song())).toMatchObject({ state: 'interrupted', done: 2 });
    expect(w.server.paths).toEqual([]);
    w.server.answer = (t) => ENGLISH[t];
    w.server.asked.length = 0;
    // The old worker is gone: its hanging call never answers. A new transport stands in for the new worker's.
    w.ollama.cancel();
    expect((await prepare(after, song(), 'resume')).state).toBe('ready');
    expect(w.server.asked).toEqual(LINES.slice(2));
  });

  it('one run at a time: another tab is busy', async () => {
    const w = world();
    const a = start(w.jobs, song());
    const b = start(w.jobs, song(LINES, 'lrclib:8'));
    expect(b.busy).toBe(true);
    await a.run.done;
    expect(w.server.asked).toHaveLength(LINES.length);
  });

  it('stopping the song leaves another request alone, and the other way round', async () => {
    const w = world();
    w.server.answer = () => 'hang';
    const first = start(w.jobs, song());
    await asked(w, 1);
    const other = w.ollama.run('/api/chat', { model: 'gemma4:26b', messages: [{}, { content: '{"target":"x"}' }] } as { model: string });
    first.run.stop();
    await first.run.done;
    await asked(w, 2);
    const second = start(w.jobs, song());
    await settle();
    w.ollama.cancel('reader');
    expect(await other).toEqual({ problem: 'cancelled' });
    await asked(w, 3);
    expect(second.run.stopped).toBe(false);
    w.server.answer = (t) => ENGLISH[t];
    w.server.release(ENGLISH[LINES[0]]);
    expect((await second.run.done).state).toBe('ready');
  });

  it('lyrics or their English changed by the confirm: stale, and the published result still reads', async () => {
    const w = world();
    await prepare(w.jobs, song());
    w.settings.threads = 8;
    const changed = { ...song(), rows: song().rows.map((r, i) => (i === 0 ? row(r.text, 'Now given.') : r)) };
    const status = await start(w.jobs, song(), 'start', () => changed).run.done;
    expect(status).toMatchObject({ state: 'stale', reason: 'source' });
    expect(status.rows).toHaveLength(LINES.length);
    expect((await w.jobs.status(song())).rows).toHaveLength(LINES.length);
    // Human English on one row hides only that row's prepared English.
    expect(english((await w.jobs.status(changed)).rows).map(([i]) => i)).toEqual([1, 2, 3]);
  });

  it('no answer to the confirm: cancelled, nothing published', async () => {
    const w = world();
    const status = await start(w.jobs, song(), 'start', () => null).run.done;
    expect(status).toMatchObject({ state: 'cancelled', reason: 'interrupted', rows: [] });
    expect(await records(w.factory, 'revisions')).toEqual([]);
  });

  it('the model’s digest changing by the confirm is stale; at the next start it is a separate profile', async () => {
    const w = world();
    await prepare(w.jobs, song());
    const [old] = await records(w.factory, 'revisions');
    w.server.digest = 'b'.repeat(64);
    w.server.answer = () => 'Other words here.';
    const stale = await start(w.jobs, song(), 'start', () => {
      w.server.digest = 'c'.repeat(64);
      return song();
    }).run.done;
    expect(stale).toMatchObject({ state: 'stale', reason: 'profile' });
    expect(await records(w.factory, 'revisions')).toEqual([old]);
    expect(await records(w.factory, 'profiles')).toHaveLength(2);
    expect((await prepare(w.jobs, song())).state).toBe('ready');
    const [latest, ...rest] = await records(w.factory, 'revisions');
    expect(rest).toEqual([]);
    expect(latest.key).not.toBe(old.key);
  });

  it('keeps the previous result when storage fills, mid-run and at publish', async () => {
    for (const full of ['generations', 'songs-ready'] as const) {
      const w = world();
      await prepare(w.jobs, song());
      const [old] = await records(w.factory, 'revisions');
      w.server.digest = 'b'.repeat(64);
      const put = ObjectStore.prototype.put;
      vi.spyOn(ObjectStore.prototype, 'put').mockImplementation(function (this: { name: string }, value: unknown, key?: IDBValidKey) {
        const publishing = this.name === 'songs' && (value as { job?: { state?: string } }).job?.state === 'ready';
        if (full === 'generations' ? this.name === 'generations' : publishing) throw new DOMException('full', 'QuotaExceededError');
        return put.call(this, value, key);
      });
      const status = await prepare(w.jobs, song());
      expect(status).toMatchObject({ state: 'failed', reason: 'storage-full' });
      expect(status.rows).toHaveLength(LINES.length);
      vi.restoreAllMocks();
      expect(await records(w.factory, 'revisions')).toEqual([old]);
      expect((await w.jobs.status(song())).rows).toHaveLength(LINES.length);
      vi.unstubAllGlobals();
    }
  });

  it('a malformed reply is a gap after one retry, asked again only by Retry failed', async () => {
    const w = world();
    w.server.answer = (t) => (t === LINES[1] ? { content: 'not json' } : ENGLISH[t]);
    const status = await prepare(w.jobs, song());
    expect(status).toMatchObject({ state: 'partial', done: 3, failed: 1 });
    expect(w.server.asked.filter((t) => t === LINES[1])).toHaveLength(2);
    w.server.asked.length = 0;
    await prepare(w.jobs, song());
    expect(w.server.asked).toEqual([]);
    w.server.answer = (t) => ENGLISH[t];
    expect((await prepare(w.jobs, song(), 'retry')).state).toBe('ready');
    expect(w.server.asked).toEqual([LINES[1]]);
  });

  it('a contradicted reply is unresolved and never asked again', async () => {
    const w = world();
    const lines = ['ここにはありません', LINES[1]];
    w.server.answer = (t) => (t === lines[0] ? 'It is here.' : ENGLISH[t]);
    expect(await prepare(w.jobs, song(lines))).toMatchObject({ state: 'partial', unresolved: 1 });
    w.server.asked.length = 0;
    await prepare(w.jobs, song(lines), 'retry');
    expect(w.server.asked).toEqual([]);
  });

  it('English that looks like the line beside it is withheld', async () => {
    const w = world();
    w.server.answer = (t) => (t === LINES[0] ? 'We walk by the sea.' : t === LINES[1] ? 'Then we walk by the sea.' : ENGLISH[t]);
    const status = await prepare(w.jobs, song());
    expect(status).toMatchObject({ state: 'partial', unresolved: 1 });
    expect(status.rows.map((r) => r.index)).toEqual([0, 2, 3]);
  });

  it('publishes nothing when no line got English', async () => {
    const w = world();
    w.server.answer = () => '日本語';
    expect(await prepare(w.jobs, song())).toMatchObject({ state: 'failed', reason: 'no-english', rows: [] });
    expect(await records(w.factory, 'revisions')).toEqual([]);
  });

  it('Ollama not running, refusing or without the model: failed with the reason, bounded, previous result intact', async () => {
    const cases = [
      ['offline', 'unreachable', 2],
      [{ status: 403 }, 'refused', 1],
      [{ status: 404 }, 'no-model', 1],
      [{ status: 500 }, 'failed', 2],
    ] as const;
    for (const [answer, reason, calls] of cases) {
      const w = world();
      await prepare(w.jobs, song());
      w.server.digest = 'b'.repeat(64);
      w.server.asked.length = 0;
      w.server.answer = () => answer;
      const status = await prepare(w.jobs, song());
      expect(status).toMatchObject({ state: 'failed', reason });
      expect(status.rows).toHaveLength(LINES.length);
      expect(w.server.asked).toHaveLength(calls);
      vi.unstubAllGlobals();
    }
    const w = world();
    w.server.installed = false;
    expect(await prepare(w.jobs, song())).toMatchObject({ state: 'failed', reason: 'no-model' });
    expect(w.server.asked).toEqual([]);
  });

  it('turning the AI off mid-run stops it', async () => {
    const w = world();
    w.server.answer = (t) => {
      w.settings.enabled = false;
      return ENGLISH[t];
    };
    expect(await prepare(w.jobs, song())).toMatchObject({ state: 'off', rows: [] });
    expect(w.server.asked).toHaveLength(1);
    w.settings.enabled = true;
    expect(await w.jobs.status(song())).toMatchObject({ state: 'cancelled', reason: 'off', done: 1 });
  });

  it('remove deletes the song and only the results no other song uses', async () => {
    const w = world();
    const shared = LINES.slice(0, 3);
    await prepare(w.jobs, song(shared, 'lrclib:1'));
    // The same three lines and one more: the first two windows are the same, the third is not.
    await prepare(w.jobs, song(LINES, 'lrclib:2'));
    expect(await records(w.factory, 'generations')).toHaveLength(5);
    expect(await w.jobs.remove(song(LINES, 'lrclib:2'))).toMatchObject({ state: 'none', rows: [] });
    expect(await records(w.factory, 'generations')).toHaveLength(3);
    expect(await records(w.factory, 'songs')).toHaveLength(1);
    expect((await w.jobs.status(song(shared, 'lrclib:1'))).state).toBe('ready');
    await w.jobs.remove(song(shared, 'lrclib:1'));
    expect(await w.jobs.cleanup()).toBe(true);
    expect(await records(w.factory, 'generations')).toEqual([]);
    expect(await records(w.factory, 'profiles')).toEqual([]);
  });

  it('removal during a run stops it first', async () => {
    const w = world();
    w.server.answer = (t) => (t === LINES[1] ? 'hang' : ENGLISH[t]);
    const first = start(w.jobs, song());
    await asked(w, 2);
    expect((await w.jobs.remove(song())).state).toBe('none');
    expect((await first.run.done).state).toBe('cancelled');
    expect(await records(w.factory, 'songs')).toEqual([]);
    expect(await records(w.factory, 'generations')).toEqual([]);
  });

  it('new lyrics for the same source replace the old only once published', async () => {
    const w = world();
    await prepare(w.jobs, song());
    const edited = song([...LINES.slice(0, 3), '朝の光がまぶしい']);
    w.server.answer = (t) => ENGLISH[t] ?? 'The morning light dazzles.';
    await start(w.jobs, edited, 'start', () => null).run.done;
    expect(await records(w.factory, 'songs')).toHaveLength(2);
    expect((await w.jobs.status(song())).state).toBe('ready');
    expect((await prepare(w.jobs, edited)).state).toBe('ready');
    expect(await records(w.factory, 'songs')).toHaveLength(1);
  });

  it('asking how a song stands writes nothing', async () => {
    const w = world();
    await prepare(w.jobs, song());
    const put = vi.spyOn(ObjectStore.prototype, 'put');
    const del = vi.spyOn(ObjectStore.prototype, 'delete');
    await w.jobs.status(song());
    await w.boot().status(song(LINES, 'lrclib:99'));
    expect(put).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
  });
});
