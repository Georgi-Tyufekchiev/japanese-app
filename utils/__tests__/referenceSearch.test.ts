import { searchPatterns } from '../referenceSearch';

const ids = (query: string) => searchPatterns(query).map((p) => p.id);

describe('grammar search', () => {
  it('finds nothing for an empty query or nonsense', () => {
    expect(ids('  ')).toEqual([]);
    expect(ids('〜')).toEqual([]);
    expect(ids('zzqx')).toEqual([]);
  });

  it('finds Japanese as written, as read, with and without 〜, and in romaji', () => {
    for (const query of ['前に', '〜まえに', 'まえに', 'maeni', 'マエニ']) expect(ids(query)[0]).toBe('mae-ni');
    expect(ids('二時間')[0]).toBe('duration');
    expect(ids('にじかん')[0]).toBe('duration');
    expect(ids('dake')[0]).toBe('dake');
  });

  it('finds English meanings from the start of a word, and the points', () => {
    expect(ids('how often')).toContain('period-ni-kai');
    expect(ids('Command')).toContain(ids('command form')[0]);
    expect(ids('hing')).toEqual([]);
    expect(ids('new information')).toContain('ga-subject');
  });

  it('puts the title’s own matches before the ones found in points', () => {
    expect(ids('は')[0]).toBe('wa-topic');
  });
});
