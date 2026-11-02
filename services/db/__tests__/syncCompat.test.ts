import { BACKUP_VERSION } from '../backupFormat';
import { checkCompat, isSyncCompat, localCompat } from '../syncCompat';

const names = { mine: 'KanjiApp', theirs: 'Onigi Reader' };

describe('checkCompat', () => {
  const mine = localCompat('2026-10-26');

  it('allows the same formats, with a note when only the dictionary differs', () => {
    expect(checkCompat(mine, { ...mine }, names)).toEqual({ ok: true, note: null });
    const result = checkCompat(mine, { ...mine, dictionary: '2026-11-01' }, names);
    expect(result.ok).toBe(true);
    expect(result.ok && result.note).toContain('different dictionary');
  });

  it('refuses a different backup format or schema, naming the app to update', () => {
    expect(checkCompat(mine, { ...mine, backup: mine.backup - 1 }, names)).toEqual({
      ok: false,
      message: "Update Onigi Reader: the two can't read each other's data yet.",
    });
    const newer = checkCompat(mine, { ...mine, schema: mine.schema + 1 }, names);
    expect(newer.ok === false && newer.message).toMatch(/^Update KanjiApp/);
  });

  it('checks the shape of what came over the network', () => {
    expect(isSyncCompat(localCompat('x'))).toBe(true);
    expect(isSyncCompat({ backup: BACKUP_VERSION, schema: '3', dictionary: 'x' })).toBe(false);
    expect(isSyncCompat(null)).toBe(false);
  });
});
