import type { KanjiSummary, Word } from '@/types/kanji';

import { kanjiMatchesFilter, wordMatchesFilter } from '../listFilter';

const eat = {
  id: 1358280_00,
  word: '食べる',
  reading: 'たべる',
  meaning: 'to eat',
  senses: [{ pos: ['v1'], glosses: ['to eat', 'to live on'], misc: [] }],
} as unknown as Word;

const katakanaWord = {
  id: 1,
  word: 'ラーメン',
  reading: 'らーめん',
  meaning: 'ramen',
  senses: [{ pos: ['n'], glosses: ['ramen', 'Chinese noodles'], misc: [] }],
} as unknown as Word;

const rest = {
  id: 0x4f11,
  literal: '休',
  onyomi: ['キュウ'],
  kunyomi: ['やす.む', 'やす.まる'],
  meanings: ['rest', 'day off'],
} as unknown as KanjiSummary;

describe('wordMatchesFilter', () => {
  it('matches everything for an empty query', () => {
    expect(wordMatchesFilter(eat, '')).toBe(true);
    expect(wordMatchesFilter(eat, '   ')).toBe(true);
  });

  it.each(['食', '食べる', 'たべ', 'タベ', 'tabe', 'TABERU', ' taberu ', 'eat', 'EAT', 'live on', 'to eat'])(
    'matches %j',
    (query) => {
      expect(wordMatchesFilter(eat, query)).toBe(true);
    },
  );

  it.each(['飲', 'nomu', 'drink', 'たべない'])('does not match %j', (query) => {
    expect(wordMatchesFilter(eat, query)).toBe(false);
  });

  it('folds katakana input and spelling', () => {
    expect(wordMatchesFilter(katakanaWord, 'ラーメン')).toBe(true);
    expect(wordMatchesFilter(katakanaWord, 'らーめん')).toBe(true);
    expect(wordMatchesFilter(katakanaWord, 'noodles')).toBe(true);
  });

  it('wants every word of the query to match somewhere', () => {
    expect(wordMatchesFilter(eat, 'taberu eat')).toBe(true);
    expect(wordMatchesFilter(eat, 'taberu drink')).toBe(false);
  });
});

describe('kanjiMatchesFilter', () => {
  it.each(['休', 'きゅう', 'キュウ', 'kyuu', 'やす', 'yasu', 'yasumu', 'rest', 'Day Off'])('matches %j', (query) => {
    expect(kanjiMatchesFilter(rest, query)).toBe(true);
  });

  it.each(['学', 'gaku', 'study'])('does not match %j', (query) => {
    expect(kanjiMatchesFilter(rest, query)).toBe(false);
  });

  it('matches everything for an empty query', () => {
    expect(kanjiMatchesFilter(rest, ' ')).toBe(true);
  });
});
