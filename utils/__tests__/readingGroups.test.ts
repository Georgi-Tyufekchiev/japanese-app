import type { KanjiWord } from '@/types/kanji';

import { groupWordsByReading } from '../readingGroups';

function word(id: number, text: string, kanjiReading: string | null, readingType: 'on' | 'kun' | null): KanjiWord {
  return {
    id,
    word: text,
    reading: '',
    furigana: [],
    senses: [],
    meaning: '',
    jlpt: null,
    rank: id,
    conjugation: null,
    usage: 0,
    pitch: [],
    kanjiReading,
    readingType,
    hasRelations: false,
  };
}

describe('groupWordsByReading', () => {
  const words = [
    word(1, '先生', 'セイ', 'on'),
    word(2, '学生', 'セイ', 'on'),
    word(3, '生きる', 'い.きる', 'kun'),
    word(4, '弥生', null, null),
    word(5, '一生', 'ショウ', 'on'),
    word(6, '生徒', 'セイ', 'on'),
    word(7, '生る', 'なる', null), // furigana matched no listed reading
  ];

  it('groups words under on and kun readings in dictionary order, with irregular words last', () => {
    const groups = groupWordsByReading(['セイ', 'ショウ'], ['い.きる', 'う.む'], words, 2);
    expect(groups.map((g) => [g.reading, g.type, g.words.map((w) => w.word)])).toEqual([
      ['セイ', 'on', ['先生', '学生']],
      ['ショウ', 'on', ['一生']],
      ['い.きる', 'kun', ['生きる']],
      ['う.む', 'kun', []],
      [null, 'special', ['弥生', '生る']],
    ]);
  });

  it('omits the special group when every word is regular', () => {
    expect(groupWordsByReading(['セイ'], [], [words[0]], 3).map((g) => g.type)).toEqual(['on']);
  });
});
