import { browser } from 'wxt/browser';

import { emptyStats, validateStats, withSnapshot, type DaySnapshot, type StatsState } from './statsFile';

export const STATS_KEY = 'stats';

/** The stored history; missing or damaged is an empty one (snapshots start again the next day). */
export async function loadStats(): Promise<StatsState> {
  const value = (await browser.storage.local.get(STATS_KEY))[STATS_KEY];
  if (value === undefined || value === null) return emptyStats();
  try {
    return validateStats(value);
  } catch {
    return emptyStats();
  }
}

/** Stores today's snapshot (once a day is enough, but the last one of a day wins). Returns the history. */
export async function recordSnapshot(day: string, snapshot: DaySnapshot): Promise<StatsState> {
  const before = await loadStats();
  const after = withSnapshot(before, day, snapshot);
  if (after !== before) await browser.storage.local.set({ [STATS_KEY]: after });
  return after;
}
