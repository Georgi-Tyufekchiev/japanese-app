import { cleanStyle, DEFAULT_STYLE } from '@/utils/explain';

import { readSettingObject, writeSettingObject } from './settings';

/**
 * How the learner wants lines explained (the AI help page "How it explains"). A setting like the others, so it is in
 * backups and sync. The spending limit is not here (services/db/explanations.ts): a restore or sync could raise it.
 */
const KEY = 'explain';

export async function getExplainStyle(): Promise<string> {
  const { style } = await readSettingObject(KEY);
  return (typeof style === 'string' && cleanStyle(style)) || DEFAULT_STYLE;
}

/** null, nothing or the default's own words: the default. */
export async function setExplainStyle(text: string | null): Promise<void> {
  const style = cleanStyle(text ?? '');
  await writeSettingObject(KEY, { style: style && style !== DEFAULT_STYLE ? style : null });
}
