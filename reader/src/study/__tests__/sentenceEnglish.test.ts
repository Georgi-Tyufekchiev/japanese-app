// Whose English a sentence shows, and that nothing late or missing puts another's under it. No DOM.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} }, local: { get: async () => ({}) } } } }));

import { getDatabase, setDatabase } from '@/services/db/connection';
import { getSavedLines } from '@/services/db/savedLines';

import { contextHash } from '../../ai/context';
import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS, translationKey } from '../../ai/translate';
import { forLine } from '../../ai/useAiTranslation';
import { engineDatabase } from '../../db/engine';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { keepLine } from '../keepLine';
import { afterFailure, DICTIONARY_EXAMPLE, otherEnglish, recordsState, sentenceRecords } from '../sentenceEnglish';
import { Comparison, English } from '../SentenceStudy';

const TEXT = '窓を開けます。';
let corpus: { japanese: string; english: string };

beforeAll(async () => {
  setDatabase(engineDatabase((await openTestConnection()).engine));
  corpus = (await getDatabase().getFirstAsync<{ japanese: string; english: string }>("SELECT japanese, english FROM sentences ORDER BY id LIMIT 1"))!;
});
afterAll(() => setDatabase(null));
beforeEach(() => getDatabase().execAsync('DELETE FROM mined_sentences'));

const save = (key: string, text: string, translation: string, by: string | null, title: string) =>
  getDatabase().runAsync(
    `INSERT INTO mined_sentences(key,text,translation,translation_by,source_kind,source_ref,source_title,created_at,updated_at) VALUES (?,?,?,?,'youtube','a',?,?,?)`,
    key, text, translation, by, title, key, key,
  );

/** Storage holding one kept translation of `text` in `context`. */
const storage = async (text: string, context: Parameters<typeof contextHash>[0], translation: string) => {
  const held: Record<string, unknown> = { [translationKey(DEFAULT_AI_SETTINGS.model, text, await contextHash(context))]: translation };
  return async (keys: string[]) => (keys[0] === AI_SETTINGS_KEY ? {} : { [keys[0]]: held[keys[0]] });
};

describe('whose English it is', () => {
  it('names the saved line or the dictionary it is borrowed from', async () => {
    await save('1', TEXT, 'Old', null, 'First video');
    await save('2', TEXT, 'New', null, 'Second video');
    const { english } = await sentenceRecords([TEXT, corpus.japanese, '無い文です。']);
    expect(english.get(TEXT)).toEqual({ translation: 'New', translationBy: null, from: 'From Second video' });
    expect(english.get(corpus.japanese)?.from).toBe(DICTIONARY_EXAMPLE);
    expect(english.has('無い文です。')).toBe(false);
  });

  it('is said once, after it, and never with a line’s own', () => {
    const html = (from?: string) => renderToStaticMarkup(createElement(English, { english: { translation: 'Hi', translationBy: null, from } }));
    expect(html('Dictionary example')).toContain('· Dictionary example');
    expect(html()).not.toContain('·');
  });
});

describe('the other version, to compare', () => {
  const person = { translation: 'I open the window.', translationBy: null };
  const ai = { translation: 'I will open it.', translationBy: 'ai:x' };

  it('is the kept ✦ one beside a person’s, for the same context only', async () => {
    const context = { before: ['前の行'] };
    const get = await storage(TEXT, context, 'Kept by AI');
    expect(await otherEnglish(TEXT, context, person, true, get)).toMatchObject({ translation: 'Kept by AI', from: 'AI translation' });
    expect(await otherEnglish(TEXT, null, person, true, get)).toBeNull();
    expect(await otherEnglish(TEXT, context, person, false, get)).toBeNull();
    expect(await otherEnglish(TEXT, context, { translation: 'Kept by AI', translationBy: null }, true, get)).toBeNull();
  });

  it('is a person’s beside the AI’s, when one is held', async () => {
    expect(await otherEnglish(TEXT, null, ai, true)).toBeNull();
    await save('1', TEXT, 'Open the window', null, 'A video');
    expect(await otherEnglish(TEXT, null, ai, true)).toMatchObject({ translation: 'Open the window', from: 'From A video' });
  });

  it('is nothing when storage cannot be read', async () => {
    expect(await otherEnglish(TEXT, null, person, true, () => Promise.reject(new Error('offline')))).toBeNull();
  });

  it('is shown closed, marked ✦ when it is the AI’s', () => {
    const html = renderToStaticMarkup(createElement(Comparison, { other: { ...ai, from: 'AI translation' } }));
    expect(html).toContain('Compare');
    expect(html).toContain('✦');
    expect(html).not.toContain('open=""');
  });
});

describe('late and failed answers', () => {
  it('never puts one line’s translation under another', () => {
    const held = { asked: 'A', value: 'English of A' };
    expect(forLine(held, 'A')).toBe('English of A');
    expect(forLine(held, 'B')).toBeNull();
    expect(forLine(null, 'A')).toBeNull();
  });

  it('keeps the last English read when reading again fails', () => {
    const read = { key: 'A', records: { english: new Map([['a', { translation: 'x', translationBy: null }]]), saved: new Map() } };
    expect(afterFailure(read, 'A')).toBe(read);
    expect(recordsState(afterFailure(read, 'A'), 'A')).toMatchObject({ ready: true, failed: false });
    expect(afterFailure(read, 'B').records.english.size).toBe(0);
  });

  it('does not take a failed read for a line that is not saved', () => {
    const failed = afterFailure(null, 'A');
    expect(recordsState(failed, 'A')).toMatchObject({ ready: false, failed: true });
    expect(recordsState(afterFailure(failed, 'A'), 'A')).toMatchObject({ ready: false, failed: true });
    expect(recordsState(failed, 'B')).toMatchObject({ ready: false, failed: false });
  });
});

describe('saving the sentence on Breakdown', () => {
  const ai = vi.fn(async () => ({ translation: 'By the AI', translationBy: 'ai:x' }));
  const english = async () => (await getSavedLines()).map((l) => [l.translation, l.translationBy]);
  beforeEach(() => ai.mockClear());

  it('keeps the AI’s English only when nothing better is held', async () => {
    await keepLine(TEXT, ai);
    expect(await english()).toEqual([['By the AI', 'ai:x']]);
  });

  it('changes nothing when the page did not know the line is saved', async () => {
    await save('text:breakdown::line:1', TEXT, 'By a person', null, 'Breakdown');
    await keepLine(TEXT, ai);
    expect(await english()).toEqual([['By a person', null]]);
    expect(ai).not.toHaveBeenCalled();
  });

  it('takes the dictionary’s English before the AI’s', async () => {
    await keepLine(corpus.japanese, ai);
    expect(await english()).toEqual([[corpus.english, null]]);
  });

  it('writes nothing when what is saved cannot be read', async () => {
    const reads = vi.spyOn(getDatabase(), 'getAllAsync').mockRejectedValue(new Error('busy'));
    await expect(keepLine(TEXT, ai)).rejects.toThrow('busy');
    reads.mockRestore();
    expect(await english()).toEqual([]);
  });
});
