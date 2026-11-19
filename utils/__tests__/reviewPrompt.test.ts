import type { KanjiWord } from '@/types/kanji';

import { maskKanji, pickExampleWord, spokenReadings } from '../reviewPrompt';

function word(id: number, text: string, kanjiReading: string | null): KanjiWord {
  return {
    id: id * 100,
    word: text,
    reading: '',
    furigana: [{ text }],
    senses: [],
    meaning: '',
    jlpt: null,
    vocabJlpt: null,
    rank: id,
    conjugation: null,
    usage: 0,
    pitch: [],
    kanjiReading,
    readingType: kanjiReading ? 'on' : null,
    hasRelations: false,
  };
}

describe('pickExampleWord', () => {
  it('prefers a multi-character word using a listed reading', () => {
    const words = [word(1, '日', 'ニチ'), word(2, '今日', null), word(3, '日本', 'ニ')];
    expect(pickExampleWord(words, '日')?.word).toBe('日本');
  });

  it('falls back to any multi-character word, or null', () => {
    expect(pickExampleWord([word(1, '今日', null)], '日')?.word).toBe('今日');
    expect(pickExampleWord([word(1, '日', 'ひ')], '日')).toBeNull();
  });
});

describe('maskKanji', () => {
  it('hides the kanji but keeps its reading and the rest of the word', () => {
    expect(
      maskKanji(
        [
          { text: '電', reading: 'でん' },
          { text: '車', reading: 'しゃ' },
        ],
        '車',
      ),
    ).toEqual([
      { text: '電', reading: 'でん' },
      { text: '〇', reading: 'しゃ' },
    ]);
  });

  it('masks inside multi-kanji segments too', () => {
    expect(maskKanji([{ text: '今日', reading: 'きょう' }], '日')).toEqual([{ text: '今〇', reading: 'きょう' }]);
  });
});

describe('spokenReadings', () => {
  it("says the first on'yomi, then the first kun'yomi", () => {
    expect(spokenReadings({ onyomi: ['セイ', 'ショウ'], kunyomi: ['い.きる', 'なま'] })).toBe('セイ、い.きる');
    expect(spokenReadings({ onyomi: ['ガク'], kunyomi: [] })).toBe('ガク');
    expect(spokenReadings({ onyomi: [], kunyomi: ['はた'] })).toBe('はた');
  });
});
