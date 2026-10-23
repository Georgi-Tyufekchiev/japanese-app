import { pitchPattern, splitMorae } from '@/utils/pitch';

/** "L H H (H)" style: each mora's level, then the particle's in brackets. */
function levels(reading: string, accent: number): string {
  const p = pitchPattern(reading, accent);
  return `${p.high.map((h) => (h ? 'H' : 'L')).join(' ')} (${p.particleHigh ? 'H' : 'L'})`;
}

describe('splitMorae', () => {
  it('joins small kana to the mora before and keeps っ, ん, ー as morae', () => {
    expect(splitMorae('きょう')).toEqual(['きょ', 'う']);
    expect(splitMorae('がっこう')).toEqual(['が', 'っ', 'こ', 'う']);
    expect(splitMorae('しんぶん')).toEqual(['し', 'ん', 'ぶ', 'ん']);
    expect(splitMorae('コーヒー')).toEqual(['コ', 'ー', 'ヒ', 'ー']);
  });
});

describe('pitchPattern', () => {
  it.each([
    ['さかな', 0, 'L H H (H)', 'heiban'], // 魚
    ['てんき', 1, 'H L L (L)', 'atamadaka'], // 天気
    ['たまご', 2, 'L H L (L)', 'nakadaka'], // 卵
    ['はし', 2, 'L H (L)', 'odaka'], // 橋
    ['はし', 1, 'H L (L)', 'atamadaka'], // 箸
    ['はし', 0, 'L H (H)', 'heiban'], // 端
  ])('%s accent %d -> %s', (reading, accent, expected, name) => {
    expect(levels(reading, accent)).toBe(expected);
    expect(pitchPattern(reading, accent).name).toBe(name);
  });

  it('marks where the pitch drops', () => {
    expect(pitchPattern('たまご', 2).dropAfter).toBe(1);
    expect(pitchPattern('はし', 2).dropAfter).toBe(1);
    expect(pitchPattern('さかな', 0).dropAfter).toBeNull();
  });
});
