import { coveringChars } from '../corpusPrefilter';

const DIGITS = [...'一二三四五六七八九十123456789'];

describe('coveringChars', () => {
  it('gives characters such that every text contains one of them', () => {
    const texts = ['を', 'が', 'に'].flatMap((particle) => DIGITS.map((digit) => particle + digit));
    const chars = coveringChars(texts) ?? [];
    for (const text of texts) expect(chars.some((c) => text.includes(c))).toBe(true);
    // The rare characters (the numbers) filter better than the three particles in nearly every sentence.
    expect([...chars].sort()).toEqual([...DIGITS].sort());
  });

  it('shares one character between texts that have it in common', () => {
    const texts = ['時間ぐらい', '週間ぐらい', '年間ぐらい', '時間くらい', '週間くらい', '年間くらい'];
    expect(coveringChars(texts)).toEqual(['間']);
  });

  it('prefers a kanji over a particle that covers the same texts', () => {
    expect(coveringChars(['に一回', 'に二回', 'に三回'])).not.toContain('に');
  });

  it('handles characters outside the basic plane, and nothing at all', () => {
    expect(coveringChars(['𠮟る', '𠮟った'])).toEqual(['𠮟']);
    expect(coveringChars([])).toEqual([]);
  });

  it('cannot filter when a text is empty (it is in every sentence)', () => {
    expect(coveringChars(['', 'あ'])).toBeNull();
  });

  it('is the same every time', () => {
    const texts = ['分ごろ', '分頃', '日ごろ', '日頃', '半ごろ'];
    expect(coveringChars(texts)).toEqual(coveringChars([...texts]));
  });
});
