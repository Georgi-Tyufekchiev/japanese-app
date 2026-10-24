import {
  COUNTERS,
  dayReading,
  hourReading,
  minuteReading,
  mistakesFor,
  MONTHS,
  numberQuiz,
  numberReading,
  yenReading,
} from '../numbers';

describe('numberReading', () => {
  it.each([
    [1, 'いち'],
    [10, 'じゅう'],
    [14, 'じゅうよん'],
    [99, 'きゅうじゅうきゅう'],
    [100, 'ひゃく'],
    [300, 'さんびゃく'],
    [600, 'ろっぴゃく'],
    [800, 'はっぴゃく'],
    [1000, 'せん'],
    [3000, 'さんぜん'],
    [8000, 'はっせん'],
    [1500, 'せんごひゃく'],
    [10_000, 'いちまん'],
    [12_345, 'いちまんにせんさんびゃくよんじゅうご'],
    [300_000, 'さんじゅうまん'],
  ])('%i is %s', (n, reading) => {
    expect(numberReading(n)).toBe(reading);
  });
});

describe('times, dates and prices', () => {
  it('reads hours and minutes with their sound changes', () => {
    expect([4, 7, 9, 12].map(hourReading)).toEqual(['よじ', 'しちじ', 'くじ', 'じゅうにじ']);
    expect([1, 3, 5, 8, 10, 20, 34, 45].map(minuteReading)).toEqual([
      'いっぷん',
      'さんぷん',
      'ごふん',
      'はっぷん',
      'じゅっぷん',
      'にじゅっぷん',
      'さんじゅうよんぷん',
      'よんじゅうごふん',
    ]);
  });

  it('reads days of the month and months', () => {
    expect([1, 2, 8, 10, 14, 17, 19, 20, 24, 31].map(dayReading)).toEqual([
      'ついたち',
      'ふつか',
      'ようか',
      'とおか',
      'じゅうよっか',
      'じゅうしちにち',
      'じゅうくにち',
      'はつか',
      'にじゅうよっか',
      'さんじゅういちにち',
    ]);
    expect([MONTHS[3], MONTHS[6], MONTHS[8]]).toEqual(['しがつ', 'しちがつ', 'くがつ']);
  });

  it('reads prices, with よえん for a final 4', () => {
    expect(yenReading(4)).toBe('よえん');
    expect(yenReading(1500)).toBe('せんごひゃくえん');
    expect(yenReading(8000)).toBe('はっせんえん');
  });
});

describe('quiz', () => {
  it('has ten readings per counter', () => {
    for (const counter of COUNTERS) expect(counter.readings).toHaveLength(10);
  });

  it('makes wrong answers from typical mistakes', () => {
    expect(mistakesFor('さんぼん')).toContain('さんほん');
    expect(mistakesFor('いっぽん')).toEqual(expect.arrayContaining(['いちぽん', 'いっほん', 'いちほん']));
    expect(mistakesFor('ようか')).toContain('はちにち');
  });

  it('asks distinct questions with four choices, one of them right and none another right answer', () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const questions = numberQuiz(['counters', 'time', 'dates', 'prices'], 40, random);
    expect(questions).toHaveLength(40);
    expect(new Set(questions.map((q) => q.prompt)).size).toBe(40);
    for (const q of questions) {
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices).toContain(q.answer);
      expect(q.choices.filter((c) => q.accepted.includes(c))).toEqual([q.answer]);
    }
  });
});
