import type { KanjiWord } from '@/types/kanji';

import { cardWords, exampleWordsFor } from '../exampleWords';
import { pickExampleWord } from '../reviewPrompt';

function word(id: number, text: string, extra: Partial<KanjiWord> = {}, misc: string[] = []): KanjiWord {
  return {
    id: id * 100,
    word: text,
    reading: '',
    furigana: [{ text }],
    senses: [{ pos: [], glosses: [], misc }],
    meaning: '',
    jlpt: null,
    vocabJlpt: null,
    rank: id,
    conjugation: null,
    usage: 0,
    pitch: [],
    kanjiReading: 'ニチ',
    readingType: 'on',
    hasRelations: false,
    ...extra,
  };
}

describe('exampleWordsFor', () => {
  it('leaves out single characters and a second spelling of the same entry', () => {
    const words = [word(1, '日'), word(200, '天の川'), word(200, '天の河', { id: 20001 })];
    expect(exampleWordsFor(words, '天').map((w) => w.word)).toEqual(['天の川']);
  });

  it("puts the learner's own words first and usually-kana words last, keeping the order within each", () => {
    const words = [
      word(100, '日本'),
      word(2, '日々', {}, ['uk']),
      word(300, '毎日', { knowledge: 'known' }),
      word(400, '日曜', { inList: true }),
      word(500, '来日', { knowledge: 'new' }),
    ];
    expect(exampleWordsFor(words, '日').map((w) => w.word)).toEqual(['毎日', '日曜', '日本', '来日', '日々']);
    expect(cardWords(words, '日', 2).map((w) => w.word)).toEqual(['毎日', '日曜']);
  });
});

describe('pickExampleWord with the learner', () => {
  it('prefers a known word, then a plain word over a usually-kana one', () => {
    const words = [word(100, '日本', { knowledge: 'new' }), word(300, '毎日', { knowledge: 'known' })];
    expect(pickExampleWord(words, '日')?.word).toBe('毎日');
    expect(pickExampleWord([word(1, '日々', {}, ['uk']), word(2, '日本')], '日')?.word).toBe('日本');
    expect(pickExampleWord([word(1, '日々', {}, ['uk'])], '日')?.word).toBe('日々');
  });
});
