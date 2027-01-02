import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cancelAi, translateLine } from '../background';
import { AI_SETTINGS_KEY, AI_TRANSLATE_MESSAGE, DEFAULT_AI_SETTINGS, type AiTranslateRequest } from '../translate';

const model = vi.hoisted(() => ({ run: vi.fn(), cancel: vi.fn() }));
vi.mock('../ollama', () => ({ ollama: model }));
vi.mock('wxt/browser', () => ({
  browser: {
    storage: { local: {
      get: async () => ({ [AI_SETTINGS_KEY]: { ...DEFAULT_AI_SETTINGS, enabled: true } }),
      set: async () => undefined,
    } },
    runtime: {},
  },
}));

const line = (before: string): AiTranslateRequest => ({
  type: AI_TRANSLATE_MESSAGE, text: '傘を忘れた。', prompt: 'Line: 傘を忘れた。\n', context: { before: [before] },
});
const a = line('雨だ。');
const b = line('彼の話だ。');
const success = { json: { message: { content: JSON.stringify({ translation: 'He forgot his umbrella.' }) } } };

describe('stopping a translation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stops a cold request before the first model call', async () => {
    const request = translateLine(a);
    cancelAi(a.text, a.context);
    expect(await request).toEqual({ ok: false, problem: 'cancelled' });
    expect(model.run).not.toHaveBeenCalled();
  });

  it('only interrupts the matching scene, even when the Japanese is identical', async () => {
    let finish!: () => void;
    const barrier = new Promise<void>((resolve) => { finish = resolve; });
    model.run.mockImplementation(async () => { await barrier; return success; });
    const first = translateLine(a);
    await vi.waitFor(() => expect(model.run).toHaveBeenCalledTimes(1));
    const second = translateLine(b);
    await vi.waitFor(() => expect(model.run).toHaveBeenCalledTimes(2));
    cancelAi(a.text, a.context);
    finish();
    expect(await first).toEqual({ ok: false, problem: 'cancelled' });
    expect(await second).toMatchObject({ ok: true });
    expect(model.cancel).toHaveBeenCalledExactlyOnceWith(model.run.mock.calls[0][2]);
    expect(model.run.mock.calls[1][2]).not.toBe(model.run.mock.calls[0][2]);
  });
});
