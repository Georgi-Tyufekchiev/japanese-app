import { newSyncCode, syncCodeHash } from '../syncCode';

describe('sync codes', () => {
  it('makes short codes to type on the other device', () => {
    expect(newSyncCode(() => 0)).toBe('KANJI-1000');
    expect(newSyncCode(() => 0.999)).toMatch(/^KANJI-\d{4}$/);
  });

  it('hashes a code the same way whatever its case or spaces, and different codes differently', () => {
    expect(syncCodeHash(' kanji-4821 ')).toBe(syncCodeHash('KANJI-4821'));
    expect(syncCodeHash('KANJI 4821')).toBe(syncCodeHash('KANJI4821'));
    expect(syncCodeHash('KANJI-4821')).not.toBe(syncCodeHash('KANJI-4822'));
    expect(syncCodeHash('KANJI-4821')).toMatch(/^[0-9a-f]{8}$/);
  });
});
