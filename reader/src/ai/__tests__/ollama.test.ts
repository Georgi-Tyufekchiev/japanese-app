import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createOllama, UNLOAD_GRACE_MS } from '../ollama';
import { chatBody, KEEP_ALIVE } from '../translate';

type Call = { path: string; body: { model: string; keep_alive?: unknown } };

/** A fetch that records its calls; `hold` makes chat calls wait until they are released or aborted. */
function fakeOllama(options: { hold?: boolean; status?: number } = {}) {
  const calls: Call[] = [];
  const release: Array<() => void> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      const path = url.replace('http://127.0.0.1:11434', '');
      const body = JSON.parse(init.body as string);
      calls.push({ path, body });
      const answer = () => new Response(JSON.stringify({ message: { content: '{"translation":"Hi."}' } }), { status: options.status ?? 200 });
      if (!options.hold || path !== '/api/chat') return Promise.resolve(answer());
      return new Promise<Response>((resolve, reject) => {
        release.push(() => resolve(answer()));
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }),
  );
  return { calls, release, unloads: () => calls.filter((c) => c.path === '/api/generate') };
}

const settings = { enabled: true, model: 'gemma4:26b', threads: 6 };
const chat = (ollama: ReturnType<typeof createOllama>, model = settings.model) => ollama.run('/api/chat', chatBody({ ...settings, model }, 'Line: a\n'));

describe('the model is freed after the learner’s translations (breakdown.md 5)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sends nothing until asked, and no unload either', async () => {
    const fake = fakeOllama();
    createOllama();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fake.calls).toEqual([]);
  });

  it('unloads (keep_alive 0) after the call, not before the quiet time is over', async () => {
    const fake = fakeOllama();
    const ollama = createOllama();
    const result = await chat(ollama);
    expect('json' in result).toBe(true);
    // The request itself carries a short net, never Ollama's default keep-alive.
    expect(fake.calls[0].body.keep_alive).toBe(KEEP_ALIVE);
    expect(fake.unloads()).toEqual([]);
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads()).toEqual([{ path: '/api/generate', body: { model: 'gemma4:26b', keep_alive: 0 } }]);
  });

  it('keeps the model between the lines of a batch and unloads once, after the last', async () => {
    const fake = fakeOllama();
    const ollama = createOllama();
    for (let i = 0; i < 5; i++) {
      await chat(ollama);
      await vi.advanceTimersByTimeAsync(500);
      expect(fake.unloads()).toEqual([]);
    }
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads()).toHaveLength(1);
  });

  it('does not unload while a call is still running', async () => {
    const fake = fakeOllama({ hold: true });
    const ollama = createOllama();
    const pending = chat(ollama);
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS * 3);
    expect(ollama.running).toBe(1);
    expect(fake.unloads()).toEqual([]);
    fake.release[0]();
    await pending;
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads()).toHaveLength(1);
  });

  it('unloads after a Stop, and the stopped call answers cancelled', async () => {
    const fake = fakeOllama({ hold: true });
    const ollama = createOllama();
    const pending = chat(ollama);
    ollama.cancel();
    expect(await pending).toEqual({ problem: 'cancelled' });
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads()).toHaveLength(1);
    expect(ollama.running).toBe(0);
  });

  it('unloads after a failure too (Ollama refused, no model, an error)', async () => {
    for (const status of [403, 404, 500]) {
      const fake = fakeOllama({ status });
      const ollama = createOllama();
      const result = await chat(ollama);
      expect('problem' in result).toBe(true);
      await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
      expect(fake.unloads()).toHaveLength(1);
      vi.unstubAllGlobals();
    }
  });

  it('unloads after Ollama stopped answering mid-call', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        calls.push(url);
        return url.endsWith('/api/chat') ? Promise.reject(new TypeError('failed to fetch')) : Promise.resolve(new Response('{}'));
      }),
    );
    const ollama = createOllama();
    expect(await chat(ollama)).toEqual({ problem: 'unreachable' });
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(calls.filter((u) => u.endsWith('/api/generate'))).toHaveLength(1);
  });

  it('tells a slow Ollama from one that isn’t running', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))))),
    );
    expect(await createOllama().post('/api/show', {}, 20)).toEqual({ problem: 'timeout' });
  });

  it('unloads every model that was asked (the learner changed the model between runs)', async () => {
    const fake = fakeOllama();
    const ollama = createOllama();
    await chat(ollama, 'gemma4:26b');
    await chat(ollama, 'gemma4:e4b');
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads().map((c) => c.body.model).sort()).toEqual(['gemma4:26b', 'gemma4:e4b']);
  });

  it('asks again after an unload, and unloads again', async () => {
    const fake = fakeOllama();
    const ollama = createOllama();
    await chat(ollama);
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    await chat(ollama);
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads()).toHaveLength(2);
  });

  it('a call that does not load the model (Settings’ Test) unloads nothing', async () => {
    const fake = fakeOllama();
    const ollama = createOllama();
    await ollama.post('/api/show', { model: 'gemma4:26b' }, 10_000);
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS * 2);
    expect(fake.calls.map((c) => c.path)).toEqual(['/api/show']);
  });
});

describe('one call at a time, each stoppable by its owner', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const chats = (fake: ReturnType<typeof fakeOllama>) => fake.calls.filter((c) => c.path === '/api/chat').length;

  it('sends the next only when the one before is over', async () => {
    const fake = fakeOllama({ hold: true });
    const ollama = createOllama();
    const first = chat(ollama);
    const second = chat(ollama);
    expect(chats(fake)).toBe(1);
    expect(ollama.running).toBe(2);
    fake.release[0]();
    await first;
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS * 2);
    expect(chats(fake)).toBe(2);
    expect(fake.unloads()).toEqual([]);
    fake.release[1]();
    await second;
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads()).toHaveLength(1);
  });

  it('a stopped waiting call is never sent, blocks nothing, and the model is still freed', async () => {
    const fake = fakeOllama({ hold: true });
    const ollama = createOllama();
    const first = chat(ollama);
    const song = ollama.run('/api/chat', { model: 'gemma4:26b' }, 'song:a');
    const third = chat(ollama);
    ollama.cancel('song:a');
    expect(await song).toEqual({ problem: 'cancelled' });
    expect(chats(fake)).toBe(1);
    fake.release[0]();
    await first;
    await vi.advanceTimersByTimeAsync(0);
    expect(chats(fake)).toBe(2);
    ollama.cancel('reader');
    expect(await third).toEqual({ problem: 'cancelled' });
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS);
    expect(fake.unloads()).toHaveLength(1);
    expect(ollama.running).toBe(0);
  });

  it('stopping one owner leaves the other’s call running', async () => {
    const fake = fakeOllama({ hold: true });
    const ollama = createOllama();
    const song = ollama.run('/api/chat', { model: 'gemma4:26b' }, 'song:a');
    const reader = chat(ollama);
    ollama.cancel('song:a');
    expect(await song).toEqual({ problem: 'cancelled' });
    await vi.advanceTimersByTimeAsync(0);
    expect(chats(fake)).toBe(2);
    fake.release[1]();
    expect('json' in (await reader)).toBe(true);
  });

  it('reads metadata with GET and counts it as no run', async () => {
    const methods: (string | undefined)[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => (methods.push(init.method), new Response('{}'))));
    const ollama = createOllama();
    await ollama.get('/api/tags');
    await vi.advanceTimersByTimeAsync(UNLOAD_GRACE_MS * 2);
    expect(methods).toEqual(['GET']);
  });
});
