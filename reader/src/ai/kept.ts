import { browser } from 'wxt/browser';

import { contextHash, type LineContext } from './context';
import { AI_SETTINGS_KEY, readAiSettings, translationKey } from './translate';

/** What a saved line records as the writer of the AI's English: `ai:<model>` (KanjiApp's `translation_by`). */
export const aiTranslationBy = (model: string) => `ai:${model}`;

type Get = (keys: string[]) => Promise<Record<string, unknown>>;

type Kept = { translation: string; by: string } | null;

const storageGet: Get = (keys) => browser.storage.local.get(keys);

/** Read exactly the version a card would show. Never borrow English from another occurrence. */
export async function keptInContext(text: string, context: LineContext | null, get: Get = storageGet): Promise<Kept> {
  try {
    const settings = readAiSettings((await get([AI_SETTINGS_KEY]))[AI_SETTINGS_KEY]);
    const key = translationKey(settings.model, text, await contextHash(context));
    const kept = (await get([key]))[key];
    return typeof kept === 'string' && kept.trim() ? { translation: kept, by: aiTranslationBy(settings.model) } : null;
  } catch {
    return null;
  }
}
