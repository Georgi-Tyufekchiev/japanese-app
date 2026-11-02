import { describe, expect, it } from 'vitest';

import { keptTranslationFor } from '../kept';
import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS, translationKey } from '../translate';

const store = (entries: Record<string, unknown>) => async (keys: string[]) => Object.fromEntries(keys.filter((k) => k in entries).map((k) => [k, entries[k]]));

describe('keptTranslationFor', () => {
  it('finds the English made for the line with the model in Settings, marked as the AI’s', async () => {
    const model = DEFAULT_AI_SETTINGS.model;
    const get = store({ [translationKey(model, '昨日は映画を見た。')]: 'I saw a movie yesterday.' });
    expect(await keptTranslationFor('昨日は映画を見た。', get)).toEqual({ translation: 'I saw a movie yesterday.', by: `ai:${model}` });
  });

  it('has none for a line never translated, or one made by another model', async () => {
    expect(await keptTranslationFor('月が出た。', store({}))).toBeNull();
    const get = store({ [AI_SETTINGS_KEY]: { enabled: true, model: 'gemma4:e4b', threads: 6 }, [translationKey('gemma4:26b', '月が出た。')]: 'The moon came out.' });
    expect(await keptTranslationFor('月が出た。', get)).toBeNull();
  });

  it('has none when storage fails', async () => {
    expect(await keptTranslationFor('月が出た。', async () => Promise.reject(new Error('no storage')))).toBeNull();
  });
});
