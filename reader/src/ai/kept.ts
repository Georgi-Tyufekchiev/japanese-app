import { browser } from 'wxt/browser';

import { AI_SETTINGS_KEY, readAiSettings, translationKey } from './translate';

/** What a saved line records as the writer of the AI's English: `ai:<model>` (KanjiApp's `translation_by`). */
export const aiTranslationBy = (model: string) => `ai:${model}`;

type Get = (keys: string[]) => Promise<Record<string, unknown>>;

/**
 * The AI's English for a line that was already made (breakdown.md 5 Q6), for saving it with the line. Never asks the
 * model: loading it takes half a minute, and saving a word must not wait. Null when there is none (the AI was off, or
 * the learner never clicked Translate for the line or its transcript); the line is then saved without English, as before.
 */
export async function keptTranslationFor(text: string, get: Get = (keys) => browser.storage.local.get(keys)): Promise<{ translation: string; by: string } | null> {
  try {
    const settings = readAiSettings((await get([AI_SETTINGS_KEY]))[AI_SETTINGS_KEY]);
    const key = translationKey(settings.model, text);
    const kept = (await get([key]))[key];
    return typeof kept === 'string' && kept.trim() ? { translation: kept, by: aiTranslationBy(settings.model) } : null;
  } catch {
    return null;
  }
}
