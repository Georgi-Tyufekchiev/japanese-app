import { browser } from 'wxt/browser';

import { contextHash, type LineContext } from './context';
import { AI_SETTINGS_KEY, lastTranslationKey, readAiSettings, translationKey } from './translate';

/** What a saved line records as the writer of the AI's English: `ai:<model>` (KanjiApp's `translation_by`). */
export const aiTranslationBy = (model: string) => `ai:${model}`;

type Get = (keys: string[]) => Promise<Record<string, unknown>>;

type Kept = { translation: string; by: string } | null;

const storageGet: Get = (keys) => browser.storage.local.get(keys);

async function read(get: Get, keys: (model: string) => string[]): Promise<Kept> {
  try {
    const settings = readAiSettings((await get([AI_SETTINGS_KEY]))[AI_SETTINGS_KEY]);
    for (const key of keys(settings.model)) {
      const kept = (await get([key]))[key];
      if (typeof kept === 'string' && kept.trim()) return { translation: kept, by: aiTranslationBy(settings.model) };
    }
    return null;
  } catch {
    return null;
  }
}

/** The English made for this line read in this context, and no other: what a card shows in place of asking. */
export async function keptInContext(text: string, context: LineContext | null, get: Get = storageGet): Promise<Kept> {
  const hash = await contextHash(context);
  return read(get, (model) => [translationKey(model, text, hash)]);
}

/**
 * The AI's English for a line that was already made (breakdown.md 5 Q6), for saving it with the line: the latest
 * made in any context, as the learner last saw it. Never asks the model: loading it takes half a minute, and saving a word must
 * not wait. Null when there is none; the line is then saved without English, as before.
 */
export const keptTranslationFor = (text: string, get: Get = storageGet): Promise<Kept> =>
  read(get, (model) => [lastTranslationKey(model, text), translationKey(model, text)]);
