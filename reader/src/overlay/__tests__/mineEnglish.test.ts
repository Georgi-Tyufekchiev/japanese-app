import { beforeEach, expect, it, vi } from 'vitest';

import { contextHash } from '../../ai/context';
import { DEFAULT_AI_SETTINGS, translationKey } from '../../ai/translate';
import { mineLine } from '../save';
import { cardContext } from '../translation';

const { storage, save, state } = vi.hoisted(() => {
  const cues = ['雨だ。', '傘を忘れた。', '彼はどうした？', '傘を忘れた。'].map((text, i) => ({
    text, startMs: i * 1000, endMs: (i + 1) * 1000,
  }));
  return {
    storage: new Map<string, string>(),
    save: vi.fn(),
    state: { cues, lines: cues.map(({ text }) => ({ text, pieces: [], kanji: {} })), english: [] as string[] },
  };
});

vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get: async (keys: string[]) => Object.fromEntries(keys.map((k) => [k, storage.get(k)])) } } },
}));
vi.mock('../../db/apiClient', () => ({ apiClient: () => save }));
vi.mock('../../clips/recorder', () => ({ keepClip: vi.fn() }));
vi.mock('../track', () => ({ refreshKnowledge: vi.fn() }));
vi.mock('../store', () => ({ useOverlay: { getState: () => state } }));
vi.mock('../player', () => ({ player: () => ({ source: () => ({ videoId: 'video', title: 'Rain' }) }) }));
vi.mock('../../lyrics/store', () => ({ useLyrics: { getState: () => ({ song: null }) } }));

beforeEach(() => {
  storage.clear();
  save.mockClear();
  state.english = [];
});

it('mines the translation displayed for this occurrence, even when another scene was translated last', async () => {
  const model = DEFAULT_AI_SETTINGS.model;
  const key = async (i: number) => translationKey(model, state.cues[i].text, await contextHash(cardContext(state.lines, i)));
  storage.set(await key(1), 'I forgot my umbrella.');
  storage.set(await key(3), 'He forgot his umbrella.');
  await mineLine(1);
  expect(save.mock.calls[0][0].line).toMatchObject({ translation: 'I forgot my umbrella.', translationBy: `ai:${model}` });
  storage.delete(await key(1));
  await mineLine(1);
  expect(save.mock.calls[1][0].line.translation).toBe('');
  state.english[3] = 'He left his umbrella behind.';
  await mineLine(3);
  expect(save.mock.calls[2][0].line.translation).toBe(state.english[3]);
  expect(save.mock.calls[2][0].line.translationBy).toBeUndefined();
});
