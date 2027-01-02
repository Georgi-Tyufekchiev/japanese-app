import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translateLine } from '../background';
import { contextHash } from '../context';
import { keptInContext } from '../kept';
import { AI_SETTINGS_KEY, AI_TRANSLATE_MESSAGE, DEFAULT_AI_SETTINGS, translationKey, type AiTranslateRequest } from '../translate';

const store = vi.hoisted(() => new Map<string, unknown>());
const run = vi.hoisted(() => vi.fn());

vi.mock('wxt/browser', () => ({
  browser: {
    storage: { local: { get: async (k: string | string[]) => Object.fromEntries([k].flat().map((key) => [key, store.get(key)])), set: async (o: object) => Object.entries(o).forEach(([k, v]) => store.set(k, v)) } },
    runtime: {},
  },
}));
vi.mock('../ollama', () => ({ ollama: { run, cancel: vi.fn(), post: vi.fn() } }));

const says = (translation: string) => ({ json: { message: { content: JSON.stringify({ translation }) } } });
const request = (more: Partial<AiTranslateRequest> = {}): AiTranslateRequest => ({ type: AI_TRANSLATE_MESSAGE, text: '傘を忘れた。', prompt: 'Line: 傘を忘れた。\n', ...more });
const context = { before: ['雨だ。'] };
const sent = (call: number) => run.mock.calls[call][1].messages.at(-1).content as string;

beforeEach(() => {
  store.clear();
  run.mockReset();
  store.set(AI_SETTINGS_KEY, { ...DEFAULT_AI_SETTINGS, enabled: true });
});

describe('translating one line', () => {
  it('sends the context and keeps the answer under it, not as the answer for the bare line', async () => {
    run.mockResolvedValue(says('I forgot my umbrella.'));
    await translateLine(request({ context }));
    expect(sent(0)).toContain('Before: "雨だ。"');
    const model = DEFAULT_AI_SETTINGS.model;
    expect(store.get(translationKey(model, '傘を忘れた。', await contextHash(context)))).toBe('I forgot my umbrella.');
    expect(await keptInContext('傘を忘れた。', null)).toBeNull();
    expect((await keptInContext('傘を忘れた。', context))?.translation).toBe('I forgot my umbrella.');
    await translateLine(request());
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('does not reuse a translation kept for another context when saving', async () => {
    run.mockResolvedValue(says('I forgot my umbrella.'));
    await translateLine(request({ context }));
    expect(await keptInContext('傘を忘れた。', null)).toBeNull();
    expect(await keptInContext('傘を忘れた。', { before: ['別の文。'] })).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('asks once more after a refused answer, in other words, then gives none', async () => {
    run.mockResolvedValueOnce(says('傘を忘れた')).mockResolvedValueOnce(says('I forgot my umbrella.'));
    expect(await translateLine(request())).toMatchObject({ ok: true });
    expect(sent(1)).not.toBe(sent(0));
    store.delete(translationKey(DEFAULT_AI_SETTINGS.model, '傘を忘れた。'));
    run.mockReset().mockResolvedValue(says(''));
    expect(await translateLine(request())).toEqual({ ok: false, problem: 'failed' });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('does not ask again when Ollama itself failed or the learner stopped', async () => {
    run.mockResolvedValue({ problem: 'timeout' });
    expect(await translateLine(request())).toEqual({ ok: false, problem: 'timeout' });
    expect(run).toHaveBeenCalledTimes(1);
  });
});
