import { describe, expect, it } from 'vitest';

import { keptInContext } from '../kept';
import { contextHash } from '../context';
import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS, translationKey } from '../translate';

const store = (entries: Record<string, unknown>) => async (keys: string[]) => Object.fromEntries(keys.filter((k) => k in entries).map((k) => [k, entries[k]]));

describe('keptInContext', () => {
  it('finds the English made for the line with the model in Settings, marked as the AI’s', async () => {
    const model = DEFAULT_AI_SETTINGS.model;
    const get = store({ [translationKey(model, '昨日は映画を見た。')]: 'I saw a movie yesterday.' });
    expect(await keptInContext('昨日は映画を見た。', null, get)).toEqual({ translation: 'I saw a movie yesterday.', by: `ai:${model}` });
  });

  it('has none for a line never translated, or one made by another model', async () => {
    expect(await keptInContext('月が出た。', null, store({}))).toBeNull();
    const get = store({ [AI_SETTINGS_KEY]: { enabled: true, model: 'gemma4:e4b', threads: 6 }, [translationKey('gemma4:26b', '月が出た。')]: 'The moon came out.' });
    expect(await keptInContext('月が出た。', null, get)).toBeNull();
  });

  it('has none when storage fails', async () => {
    expect(await keptInContext('月が出た。', null, async () => Promise.reject(new Error('no storage')))).toBeNull();
  });

  it('uses only the exact context key', async () => {
    const model = DEFAULT_AI_SETTINGS.model;
    const context = { before: ['雨だ。'] };
    const key = translationKey(model, '月が出た。', await contextHash(context));
    const get = store({ [key]: 'The moon came out.' });
    expect((await keptInContext('月が出た。', context, get))?.translation).toBe('The moon came out.');
    expect(await keptInContext('月が出た。', null, get)).toBeNull();
    expect(await keptInContext('月が出た。', { before: ['雪だ。'] }, get)).toBeNull();
  });
});
