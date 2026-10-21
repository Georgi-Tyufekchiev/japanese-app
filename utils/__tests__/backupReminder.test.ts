import { backupAgeText, daysSince, needsBackup } from '../backupReminder';

const now = new Date('2026-10-21T12:00:00Z');

describe('daysSince', () => {
  it('counts whole days and never goes negative', () => {
    expect(daysSince('2026-10-21T08:00:00Z', now)).toBe(0);
    expect(daysSince('2026-10-14T12:00:00Z', now)).toBe(7);
    expect(daysSince('2026-10-22T12:00:00Z', now)).toBe(0);
  });
});

describe('backupAgeText', () => {
  it('describes the last backup', () => {
    expect(backupAgeText(null, now)).toBe('Never backed up');
    expect(backupAgeText('2026-10-21T01:00:00Z', now)).toBe('Last backup today');
    expect(backupAgeText('2026-10-20T10:00:00Z', now)).toBe('Last backup yesterday');
    expect(backupAgeText('2026-10-09T12:00:00Z', now)).toBe('Last backup 12 days ago');
  });
});

describe('needsBackup', () => {
  it('nudges only when there is progress and no backup for a week', () => {
    expect(needsBackup(null, false, now)).toBe(false);
    expect(needsBackup(null, true, now)).toBe(true);
    expect(needsBackup('2026-10-15T12:00:00Z', true, now)).toBe(false);
    expect(needsBackup('2026-10-14T12:00:00Z', true, now)).toBe(true);
  });
});
