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

  it('refuses a reader built before the practice log (backup 15, schema 21), both ways (docs/practice.md 5)', () => {
    expect(mine).toMatchObject({ backup: 17, schema: 24 });
    const olderReader = { ...mine, backup: 15, schema: 21 };
    expect(checkCompat(mine, olderReader, names)).toEqual({
      ok: false,
      message: "Update Onigi Reader: the two can't read each other's data yet.",
    });
    // The old reader's own check of the phone names itself.
    const fromReader = checkCompat(olderReader, mine, { mine: 'Onigi Reader', theirs: 'iPhone' });
    expect(fromReader.ok === false && fromReader.message).toMatch(/^Update Onigi Reader/);
  });

  it('refuses a reader built before lists kept when they got their name (schema 22, docs/sync.md)', () => {
    const olderReader = { ...mine, schema: 22 };
    expect(checkCompat(mine, olderReader, names)).toEqual({
      ok: false,
      message: "Update Onigi Reader: the two can't read each other's data yet.",
    });
  });

  it('refuses a reader built before grammar drill answers (backup 16, schema 23, docs/grammar-drill.md), both ways', () => {
    const olderReader = { ...mine, backup: 16, schema: 23 };
    expect(checkCompat(mine, olderReader, names)).toEqual({
      ok: false,
      message: "Update Onigi Reader: the two can't read each other's data yet.",
    });
    const fromReader = checkCompat(olderReader, mine, { mine: 'Onigi Reader', theirs: 'iPhone' });
    expect(fromReader.ok === false && fromReader.message).toMatch(/^Update Onigi Reader/);
  });

  it('checks the shape of what came over the network', () => {
    expect(isSyncCompat(localCompat('x'))).toBe(true);
    expect(isSyncCompat({ backup: BACKUP_VERSION, schema: '3', dictionary: 'x' })).toBe(false);
    expect(isSyncCompat(null)).toBe(false);
  });
});
