/**
 * How often to nudge for a backup. Matches the 7-day re-signing cycle of a sideloaded app on a free
 * Apple ID: if a re-install ever goes wrong, at most a week of progress is at risk.
 */
export const BACKUP_REMINDER_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from an ISO timestamp to `now` (0 = less than a day ago). */
export function daysSince(iso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS));
}

/** "Never backed up", "Last backup today", "... yesterday", "... 12 days ago". */
export function backupAgeText(lastBackupAt: string | null, now: Date): string {
  if (!lastBackupAt) return 'Never backed up';
  const days = daysSince(lastBackupAt, now);
  if (days === 0) return 'Last backup today';
  if (days === 1) return 'Last backup yesterday';
  return `Last backup ${days} days ago`;
}

/** Nudge once there is progress to lose and no backup in the last BACKUP_REMINDER_DAYS days. */
export function needsBackup(lastBackupAt: string | null, hasProgress: boolean, now: Date): boolean {
  if (!hasProgress) return false;
  return !lastBackupAt || daysSince(lastBackupAt, now) >= BACKUP_REMINDER_DAYS;
}
