import type { KanjiSummary } from '@/types/kanji';

import type { DailyLyric, DailySentence } from '../dailyLines';
import type { JourneyFacts } from '../journey';
import { WIDGET_LINE_MAX, widgetDay, widgetKanji, widgetLyric, widgetSentence, widgetTama } from '../widgetSnapshot';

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
      sentence: null,
      lyric: null,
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

describe('widgetSentence and widgetLyric', () => {
  const sentence: DailySentence = {
    wordId: 1234500,
    word: '見本',
    reading: 'みほん',
    meaning: 'sample',
    before: 'これは',
    marked: '見本',
    after: 'です。',
    english: 'This is a sample.',
    pieces: [],
    sentenceId: 7,
  };
  const lyric: DailyLyric = {
    wordId: 1234500,
    word: '見本',
    reading: 'みほん',
    meaning: 'sample',
    before: 'ここに',
    marked: '見本',
    after: 'がある',
    translation: 'There is a sample here',
    translationBy: 'LyricsTranslate',
    pieces: [],
    songId: 3,
    songTitle: 'Invented Song',
    artist: 'Invented Artist',
    startMs: 61_500,
    link: '/reels?songId=3&at=61500',
  };

  it('keeps the parts, drops the pieces, and links to the word', () => {
    const out = widgetSentence({ ...sentence, pieces: [{ kind: 'punctuation', text: '。', start: 5 }] });
    expect(out).toEqual({
      word: '見本',
      reading: 'みほん',
      meaning: 'sample',
      before: 'これは',
      marked: '見本',
      after: 'です。',
      english: 'This is a sample.',
      link: '/words/1234500',
    });
  });

  it('keeps the lyric and links to Reels at the line', () => {
    expect(widgetLyric(lyric)).toMatchObject({ translation: 'There is a sample here', translationBy: 'LyricsTranslate', link: '/reels?songId=3&at=61500' });
    expect(widgetLyric({ ...lyric, translation: null, translationBy: null })).toMatchObject({ translation: null, translationBy: null });
  });

  it('cuts a long line around the word', () => {
    const long = widgetSentence({ ...sentence, before: 'あ'.repeat(300), after: 'い'.repeat(300) });
    expect(Array.from(long.before + long.marked + long.after).length).toBeLessThanOrEqual(WIDGET_LINE_MAX + 2);
    expect(long.marked).toBe('見本');
  });

  it('puts both in the day, and leaves them null without', () => {
    const plan = {
      writing: { due: 0, fresh: 0 },
      flashcards: { due: 0, fresh: 0 },
      myWords: { due: 0, fresh: 0 },
      done: { writing: 0, flashcards: 0 },
      streak: { days: 0, activeToday: false },
    };
    const day = widgetDay('2026-12-21', plan, null, null, { sentence, lyric });
    expect(day.sentence?.link).toBe('/words/1234500');
    expect(day.lyric?.songTitle).toBe('Invented Song');
    expect(widgetDay('2026-12-21', plan, null)).toMatchObject({ sentence: null, lyric: null });
  });
});
