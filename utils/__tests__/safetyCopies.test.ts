import { dailyCopyDue, parseSafetyCopyName, safetyCopiesToPrune, safetyCopyName, SAFETY_KEEP } from '../safetyCopies';

describe('safety copies', () => {
  it('names a copy by its time and reason, and reads the name back', () => {
    const name = safetyCopyName(new Date('2026-10-25T18:02:03.120Z'), 'sync');
    expect(name).toBe('2026-10-25T18-02-03-120Z_sync.json');
    expect(parseSafetyCopyName(name)).toEqual({ name, at: '2026-10-25T18:02:03.120Z', reason: 'sync' });
    expect(parseSafetyCopyName('notes.txt')).toBeNull();
  });

  it('keeps the newest of each kind and deletes the rest', () => {
    const at = (n: number) => new Date(Date.UTC(2026, 9, 1) + n * 3600_000);
    const syncs = Array.from({ length: SAFETY_KEEP.sync + 3 }, (_, i) => safetyCopyName(at(i), 'sync'));
    const dailies = Array.from({ length: 4 }, (_, i) => safetyCopyName(at(100 + i * 24), 'daily'));
    const pruned = safetyCopiesToPrune([...syncs, ...dailies, 'other.json']);
    // The three oldest sync copies go; daily copies (fewer than kept) all stay, whatever their age.
    expect(pruned.sort()).toEqual(syncs.slice(0, 3).sort());
  });

  it('makes the daily copy once in 20 hours', () => {
    const now = new Date('2026-10-25T12:00:00Z');
    expect(dailyCopyDue([], now)).toBe(true);
    expect(dailyCopyDue([safetyCopyName(new Date('2026-10-25T08:00:00Z'), 'daily')], now)).toBe(false);
    expect(dailyCopyDue([safetyCopyName(new Date('2026-10-24T08:00:00Z'), 'daily')], now)).toBe(true);
    // A sync copy doesn't count as the daily one.
    expect(dailyCopyDue([safetyCopyName(new Date('2026-10-25T11:00:00Z'), 'sync')], now)).toBe(true);
  });
});
