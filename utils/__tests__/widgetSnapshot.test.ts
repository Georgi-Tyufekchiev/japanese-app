import type { KanjiSummary } from '@/types/kanji';

import { widgetDay, widgetKanji } from '../widgetSnapshot';

const water: KanjiSummary = {
  id: 0x6c34,
  literal: '水',
  strokeCount: 4,
  jlpt: 5,
  onyomi: ['スイ'],
  kunyomi: ['みず', 'みず-', '-みず'],
  meanings: ['water', 'Wednesday', 'liquid'],
  leitnerBox: null,
};

describe('widgetKanji', () => {
  it('keeps two meanings and two readings of each kind', () => {
    expect(widgetKanji(water)).toEqual({
      literal: '水',
      meaning: 'water, Wednesday',
      onyomi: 'スイ',
      kunyomi: 'みず、みず-',
      jlpt: 5,
    });
  });

  it('drops the okurigana dot and leaves missing readings empty', () => {
    const kanji = widgetKanji({ ...water, literal: '晴', onyomi: [], kunyomi: ['は.れる'] });
    expect(kanji.kunyomi).toBe('はれる');
    expect(kanji.onyomi).toBeNull();
  });
});

describe('widgetDay', () => {
  it('counts due and new of both flashcard decks together and carries the streak', () => {
    const day = widgetDay(
      '2026-10-24',
      {
        writing: { due: 3, fresh: 2 },
        flashcards: { due: 10, fresh: 5 },
        myWords: { due: 2, fresh: 1 },
        done: { writing: 1, flashcards: 4 },
        streak: { days: 6, activeToday: true },
      },
      null,
    );
    expect(day).toEqual({
      date: '2026-10-24',
      kanji: null,
      writing: 5,
      flashcards: 18,
      done: 5,
      streak: 6,
      studied: true,
    });
  });
});
