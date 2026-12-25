import { requireOptionalNativeModule } from 'expo';

import {
  getJourneyFacts,
  getKanjiOfTheDay,
  getTodayPlanWithStudyDays,
  getUiSettings,
  getUsableWritingSource,
} from '@/services/db';
import { trace } from '@/services/problemLog';
import { getLyricOfTheDay, getSentenceOfTheDay } from '@/services/dailyLines';
import { localDateString } from '@/services/srs/dates';
import { WIDGET_DAYS, WIDGET_SNAPSHOT_VERSION, widgetDay, type WidgetSnapshot } from '@/utils/widgetSnapshot';

/** Native side (modules/kanji-widget): only in the installed app, never in the tests. */
interface KanjiWidgetModule {
  groupIdentifier(): string | null;
  writeSnapshot(json: string): Promise<boolean>;
}

const native = requireOptionalNativeModule<KanjiWidgetModule>('KanjiWidget');

export type WidgetStatus = 'ready' | 'no-app-group' | 'unavailable';

/**
 * Whether the widgets can get data: `unavailable` without the module, `no-app-group` when the app was signed
 * without its App Group (the widgets then only say "Open KanjiApp").
 */
export function getWidgetStatus(): WidgetStatus {
  if (!native) return 'unavailable';
  try {
    return native.groupIdentifier() ? 'ready' : 'no-app-group';
  } catch {
    return 'no-app-group';
  }
}

/** Today and the next days: what the widgets show, worked out ahead so they stay right past midnight. */
export async function buildWidgetSnapshot(now: Date = new Date()): Promise<WidgetSnapshot> {
  // The saved list by name; one that is gone falls back to all kanji, as on the Today tab.
  const source = await getUsableWritingSource((await getUiSettings()).kanjiOfTheDaySource);
  const days = [];
  // The days studied are read once (with today's plan); later days reuse them.
  let studyDays: string[] | undefined;
  for (let offset = 0; offset < WIDGET_DAYS; offset += 1) {
    // Later days are taken at noon, clear of midnight and daylight-saving changes.
    const at = offset === 0 ? now : new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
    const [{ plan, studyDays: read }, kanji] = await Promise.all([getTodayPlanWithStudyDays(at), getKanjiOfTheDay(source, at)]);
    studyDays ??= read;
    // A failure in the new lines never costs the widgets their kanji and Tama.
    const [sentence, lyric] = await Promise.all([getSentenceOfTheDay(at).catch(() => null), getLyricOfTheDay(at).catch(() => null)]);
    days.push(widgetDay(localDateString(at), plan, kanji, await getJourneyFacts(at, plan, studyDays), { sentence, lyric }));
  }
  return { version: WIDGET_SNAPSHOT_VERSION, updatedAt: now.toISOString(), days };
}

let pending: Promise<void> | null = null;

/** Rewrites the widgets' snapshot and reloads them; a no-op without the module. Never throws. */
export function refreshWidgets(): Promise<void> {
  if (!native || getWidgetStatus() !== 'ready') return Promise.resolve();
  if (!pending) trace('widgets refresh');
  pending ??= buildWidgetSnapshot()
    .then((snapshot) => native.writeSnapshot(JSON.stringify(snapshot)))
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      pending = null;
    });
  return pending;
}
