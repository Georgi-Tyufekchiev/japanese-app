import { browser } from 'wxt/browser';

import { getAutoLevel } from '@/services/db/dailyPools';
import { isDailyGame, isDailyLevel, type DailyGame, type DailyLevel } from '@/types/daily';

/**
 * The Daily section's preferences (docs/daily-games.md 2): `chrome.storage.local`, key `daily`, as the shop keeps its
 * state. `auto` is fixed for the day at the first open (and worked out again from the same data if it is lost);
 * `levels` are the games whose level the learner changed, kept from day to day. Never user.db.
 */
export const DAILY_KEY = 'daily';

export interface DailyPrefs {
  day: string;
  auto: DailyLevel;
  levels: Partial<Record<DailyGame, DailyLevel>>;
  /** Relaxed: Chintō without its 25-second timer (docs/daily-games.md 3.4). Kept from day to day. */
  relaxed: boolean;
}

/** The stored value, or null when it isn't one. */
export function parsePrefs(raw: unknown): DailyPrefs | null {
  const r = raw as Partial<DailyPrefs> | null;
  if (!r || typeof r.day !== 'string' || !isDailyLevel(r.auto)) return null;
  const levels: DailyPrefs['levels'] = {};
  for (const [game, level] of Object.entries(r.levels ?? {})) if (isDailyGame(game) && isDailyLevel(level)) levels[game] = level;
  return { day: r.day, auto: r.auto, levels, relaxed: r.relaxed === true };
}

/** The level a game is played at: the learner's choice, else Auto. */
export const levelFor = (prefs: DailyPrefs, game: DailyGame): DailyLevel => prefs.levels[game] ?? prefs.auto;

async function stored(): Promise<unknown> {
  try {
    return (await browser.storage.local.get(DAILY_KEY))[DAILY_KEY];
  } catch {
    return undefined;
  }
}

async function keep(prefs: DailyPrefs): Promise<void> {
  try {
    await browser.storage.local.set({ [DAILY_KEY]: prefs });
  } catch {
    // Storage may be unavailable: the choice then lasts for this page only.
  }
}

/** Today's preferences: Auto is worked out on the first open of the day and kept. */
export async function loadPrefs(day: string): Promise<DailyPrefs> {
  const saved = parsePrefs(await stored());
  if (saved && saved.day === day) return saved;
  const prefs: DailyPrefs = { day, auto: await getAutoLevel(), levels: saved?.levels ?? {}, relaxed: saved?.relaxed ?? false };
  await keep(prefs);
  return prefs;
}

/** Sets one game's level (`null` = back to Auto). */
export async function setGameLevel(prefs: DailyPrefs, game: DailyGame, level: DailyLevel | null): Promise<DailyPrefs> {
  const levels = { ...prefs.levels };
  if (level === null) delete levels[game];
  else levels[game] = level;
  const next = { ...prefs, levels };
  await keep(next);
  return next;
}

/** The Relaxed switch. */
export async function setRelaxed(prefs: DailyPrefs, relaxed: boolean): Promise<DailyPrefs> {
  const next = { ...prefs, relaxed };
  await keep(next);
  return next;
}
