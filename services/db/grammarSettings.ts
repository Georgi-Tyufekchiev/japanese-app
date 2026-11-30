import { parseLessonLists } from '@/utils/lessonPage';

import { readSettingObject, writeSettingObject } from './settings';

/**
 * Words → Grammar's settings: the lesson of the learner's course (Minna no Nihongo) they are at, so later patterns
 * show as "not yet", and whether the list goes by JLPT level or by lesson. Synced and backed up like other settings.
 * Its own module so `examples.ts` can read the lesson (`grammarLesson`) without importing `grammar.ts`, which imports it.
 */
export interface GrammarSettings {
  lesson: number | null;
  view: 'level' | 'lesson';
  /**
   * The list the learner keeps each lesson's words in (the lesson page, 2.15.0), by lesson. The list's *name*, because
   * a sync matches lists by name, not id. A name with no list of that name (renamed, deleted) is simply not linked.
   */
  lessonLists: Record<number, string>;
}

export const GRAMMAR_SETTINGS_KEY = 'grammar';

/** The lesson of a stored `grammar` setting (1-50), or null. */
export function grammarLesson(stored: Record<string, unknown>): number | null {
  const { lesson } = stored;
  return typeof lesson === 'number' && Number.isInteger(lesson) && lesson >= 1 && lesson <= 50 ? lesson : null;
}

export async function getGrammarSettings(): Promise<GrammarSettings> {
  const stored = await readSettingObject(GRAMMAR_SETTINGS_KEY);
  return { lesson: grammarLesson(stored), view: stored.view === 'lesson' ? 'lesson' : 'level', lessonLists: parseLessonLists(stored.lessonLists) };
}

export async function updateGrammarSettings(changes: Partial<GrammarSettings>): Promise<GrammarSettings> {
  const next = { ...(await getGrammarSettings()), ...changes };
  await writeSettingObject(GRAMMAR_SETTINGS_KEY, next);
  return next;
}
