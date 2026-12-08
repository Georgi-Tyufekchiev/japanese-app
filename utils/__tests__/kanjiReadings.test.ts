import { boundReading, isAffixReading, listedReadings, shownReadings, spokenReading } from '../kanjiReadings';

// Readings as KANJIDIC lists them (the built dict.db).
const KANJI = {
  大: { onyomi: ['ダイ', 'タイ'], kunyomi: ['おお-', 'おお.きい', '-おお.いに'] },
  静: { onyomi: ['セイ', 'ジョウ'], kunyomi: ['しず-', 'しず.か', 'しず.まる', 'しず.める'] },
  新: { onyomi: ['シン'], kunyomi: ['あたら.しい', 'あら.た', 'あら-', 'にい-'] },
  高: { onyomi: ['コウ'], kunyomi: ['たか.い', 'たか', '-だか', 'たか.まる', 'たか.める'] },
  行: { onyomi: ['コウ', 'ギョウ', 'アン'], kunyomi: ['い.く', 'ゆ.く', '-ゆ.き', 'おこな.う'] },
  生: { onyomi: ['セイ', 'ショウ'], kunyomi: ['い.きる', 'い.かす', 'う.まれる', 'なま', 'なま-'] },
};

describe('shownReadings', () => {
  it('skips prefix and suffix entries', () => {
    expect(shownReadings(KANJI.大)).toEqual({ on: 'ダイ', kun: 'おお.きい' });
    expect(shownReadings(KANJI.静)).toEqual({ on: 'セイ', kun: 'しず.か' });
    expect(shownReadings(KANJI.新)).toEqual({ on: 'シン', kun: 'あたら.しい' });
    expect(shownReadings(KANJI.高)).toEqual({ on: 'コウ', kun: 'たか.い' });
    expect(shownReadings(KANJI.行)).toEqual({ on: 'コウ', kun: 'い.く' });
    expect(shownReadings(KANJI.生)).toEqual({ on: 'セイ', kun: 'い.きる' });
  });

  it('prefers the readings its words use, in either notation', () => {
    const words = [
      { kanjiReading: 'ショウ', readingType: 'on' as const },
      { kanjiReading: 'うま.れる', readingType: 'kun' as const },
    ];
    expect(shownReadings({ ...KANJI.生, words })).toEqual({ on: 'ショウ', kun: 'う.まれる' });
  });

  it('ignores words with a reading of the other type or none', () => {
    const words = [
      { kanjiReading: null, readingType: null },
      { kanjiReading: 'タイ', readingType: 'kun' as const },
    ];
    expect(shownReadings({ ...KANJI.大, words })).toEqual({ on: 'ダイ', kun: 'おお.きい' });
  });

  it('falls back to an affix when nothing else is listed, and to null when empty', () => {
    expect(shownReadings({ onyomi: [], kunyomi: ['-ゆき'] })).toEqual({ on: null, kun: '-ゆき' });
    expect(shownReadings({ onyomi: [], kunyomi: [] })).toEqual({ on: null, kun: null });
  });
});

describe('boundReading and isAffixReading', () => {
  it('keeps the part the kanji carries', () => {
    expect(boundReading('あたら.しい')).toBe('あたら');
    expect(boundReading('おお.きい')).toBe('おお');
    expect(boundReading('しず.か')).toBe('しず');
    expect(boundReading('-ゆき')).toBe('ゆき');
    expect(boundReading('セイ')).toBe('セイ');
  });
  it('knows affixes', () => {
    expect(isAffixReading('おお-')).toBe(true);
    expect(isAffixReading('-だか')).toBe(true);
    expect(isAffixReading('おお.きい')).toBe(false);
  });
});

describe('listedReadings', () => {
  it('lists whole readings first and affixes last', () => {
    expect(listedReadings(KANJI.大, 'kun', 3)).toEqual(['おお.きい', 'おお-', '-おお.いに']);
    expect(listedReadings(KANJI.行, 'kun', 3)).toEqual(['い.く', 'ゆ.く', 'おこな.う']);
    expect(listedReadings(KANJI.新, 'on', 3)).toEqual(['シン']);
  });
});

describe('spokenReading', () => {
  it('drops the okurigana dot and turns an affix hyphen into a wave dash', () => {
    expect(spokenReading('おお.きい')).toBe('おおきい');
    expect(spokenReading('ひと.つ')).toBe('ひとつ');
    expect(spokenReading('くに')).toBe('くに');
    expect(spokenReading('-ゆき')).toBe('〜ゆき');
    expect(spokenReading('ニチ')).toBe('ニチ');
  });
});
