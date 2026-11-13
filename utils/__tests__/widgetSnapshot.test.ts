import type { KanjiSummary } from '@/types/kanji';

import type { JourneyFacts } from '../journey';
import { widgetDay, widgetKanji, widgetTama } from '../widgetSnapshot';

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
      tama: null,
      writing: 5,
      flashcards: 18,
      done: 5,
      streak: 6,
      studied: true,
    });
  });
});

describe('widgetTama', () => {
  const facts = (f: Partial<JourneyFacts>): JourneyFacts => ({
    studyDaysBefore: 0,
    studiedYesterday: false,
    studiedToday: false,
    postcardSeen: false,
    leftToday: 0,
    ...f,
  });

  it('naps in the basket and opens the journey before the first trip', () => {
    expect(widgetTama(facts({}))).toMatchObject({ pose: 'asleep', yuki: false, link: '/journey' });
  });

  it('is back with the postcard, and a tap opens it', () => {
    expect(widgetTama(facts({ studyDaysBefore: 4, studiedYesterday: true }))).toMatchObject({
      pose: 'back',
      line: 'A postcard from 保土ヶ谷.',
      link: '/journey/postcard/4?road=tokaido&from=today',
    });
  });

  it('peeks while reviews are left and leaves a note once they are done', () => {
    expect(widgetTama(facts({ studyDaysBefore: 4, studiedToday: true, leftToday: 3 }))).toMatchObject({
      pose: 'waiting',
      line: '3 more and Tama sets off for 戸塚.',
    });
    expect(widgetTama(facts({ studyDaysBefore: 4, studiedToday: true }))).toMatchObject({ pose: 'away', toward: '戸塚' });
  });

  it('brings Yuki along once Yuki has come home from Kanagawa', () => {
    expect(widgetTama(facts({ studyDaysBefore: 2 })).yuki).toBe(false);
    expect(widgetTama(facts({ studyDaysBefore: 3 })).yuki).toBe(true);
  });
});
