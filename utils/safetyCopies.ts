/**
 * Automatic safety copies (services/safetyCopies.ts): the whole user data, saved inside the app before a
 * sync is applied, before a restore, and once a day, so a bad sync or restore can always be undone. Files
 * are named `<time>_<reason>.json`; the newest of each kind are kept.
 */

export type SafetyReason = 'sync' | 'restore' | 'daily';

/** How many copies of each kind are kept. */
export const SAFETY_KEEP: Record<SafetyReason, number> = { sync: 10, restore: 10, daily: 7 };

export interface SafetyCopyName {
  name: string;
  /** ISO time it was made. */
  at: string;
  reason: SafetyReason;
}

/** "2026-10-25T18-02-03-120Z" <-> ISO: colons and dots are not allowed in every file system. */
export function safetyCopyName(at: Date, reason: SafetyReason): string {
  return `${at.toISOString().replace(/[:.]/g, '-')}_${reason}.json`;
}

export function parseSafetyCopyName(name: string): SafetyCopyName | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z_(sync|restore|daily)\.json$/.exec(name);
  if (!match) return null;
  const [, day, h, m, s, ms, reason] = match;
  return { name, at: `${day}T${h}:${m}:${s}.${ms}Z`, reason: reason as SafetyReason };
}

/** Newest first. */
export function sortSafetyCopies(names: readonly string[]): SafetyCopyName[] {
  return names
    .map(parseSafetyCopyName)
    .filter((c): c is SafetyCopyName => c !== null)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/** The copies to delete: all but the newest SAFETY_KEEP of each kind. */
export function safetyCopiesToPrune(names: readonly string[]): string[] {
  const seen: Record<SafetyReason, number> = { sync: 0, restore: 0, daily: 0 };
  return sortSafetyCopies(names).flatMap((copy) => {
    seen[copy.reason] += 1;
    return seen[copy.reason] > SAFETY_KEEP[copy.reason] ? [copy.name] : [];
  });
}

/** Whether today's daily copy is still to be made (none in the last 20 hours). */
export function dailyCopyDue(names: readonly string[], now: Date): boolean {
  const lastDaily = sortSafetyCopies(names).find((c) => c.reason === 'daily');
  return !lastDaily || now.getTime() - Date.parse(lastDaily.at) > 20 * 60 * 60 * 1000;
}
