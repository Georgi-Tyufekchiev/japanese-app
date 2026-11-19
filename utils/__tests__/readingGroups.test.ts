import type { KanjiWord } from '@/types/kanji';

import { groupWordsByReading, readingLabel, splitReadingGroups } from '../readingGroups';

function word(id: number, text: string, kanjiReading: string | null, readingType: 'on' | 'kun' | null): KanjiWord {
  return {
    id,
    word: text,
    reading: '',
    furigana: [],
    senses: [],
    meaning: '',
    jlpt: null,
    vocabJlpt: null,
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

describe('notations of one reading', () => {
  it('merges KANJIDIC duplicates into one group, shown as the notation its words are bound to', () => {
    const words = [word(1, '生まれる', 'うま.れる', 'kun'), word(2, '生まれ', 'う.まれ', 'kun')];
    const groups = groupWordsByReading([], ['う.まれる', 'うま.れる', 'う.まれ', 'うまれ', '-ゆ.き', '-ゆき'], words, 3);
    expect(groups.map((g) => [g.reading, g.words.map((w) => w.word)])).toEqual([
      ['うま.れる', ['生まれる']],
      ['う.まれ', ['生まれ']],
      ['-ゆ.き', []],
    ]);
  });

  it('keeps on and kun readings apart', () => {
    expect(groupWordsByReading(['ヒ'], ['ヒ'], [], 3).map((g) => g.type)).toEqual(['on', 'kun']);
  });
});

describe('splitReadingGroups', () => {
  it('puts readings without words on the Also read line', () => {
    const groups = groupWordsByReading(['セイ', 'ショウ'], ['い.きる'], [word(1, '先生', 'セイ', 'on')], 3);
    const { rows, alsoRead } = splitReadingGroups(groups);
    expect(rows.map((g) => g.reading)).toEqual(['セイ']);
    expect(alsoRead.map((g) => g.reading)).toEqual(['ショウ', 'い.きる']);
  });

  it('writes the okurigana dot and hyphen for reading', () => {
    expect(readingLabel('-ゆ.き')).toBe('〜ゆ・き');
  });
});
