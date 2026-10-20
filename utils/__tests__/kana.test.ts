import { katakanaToHiragana, romajiToHiragana } from '../kana';

describe('romajiToHiragana', () => {
  it.each([
    ['sei', 'せい'],
    ['gakkou', 'がっこう'],
    ['kanji', 'かんじ'],
    ["kan'i", 'かんい'],
    ['kani', 'かに'],
    ['shinbun', 'しんぶん'],
    ['kyou', 'きょう'],
    ['chotto', 'ちょっと'],
    ['tsukue', 'つくえ'],
    ['jiyuu', 'じゆう'],
    ['ONNA', 'おんな'],
    ['shinnen', 'しんねん'],
    ['konnichiha', 'こんにちは'],
    ['minna', 'みんな'],
    ['hann', 'はん'],
    ['hon', 'ほん'],
  ])('%s -> %s', (input, expected) => {
    expect(romajiToHiragana(input)).toBe(expected);
  });

  it('rejects English words that are not valid romaji', () => {
    expect(romajiToHiragana('water')).toBeNull();
    expect(romajiToHiragana('school')).toBeNull();
    expect(romajiToHiragana('')).toBeNull();
  });
});

describe('katakanaToHiragana', () => {
  it('converts katakana and leaves other text alone', () => {
    expect(katakanaToHiragana('セイ と せい')).toBe('せい と せい');
  });
});
