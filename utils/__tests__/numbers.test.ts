import {
  COUNTERS,
  dayReading,
  hourReading,
  minuteReading,
  MONTHS,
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

  it('rejects a minute or a day out of range', () => {
    expect(() => minuteReading(0)).toThrow();
    expect(() => minuteReading(60)).toThrow();
    expect(() => dayReading(0)).toThrow();
    expect(() => dayReading(32)).toThrow();
    expect(() => dayReading(1.5)).toThrow();
  });

  it('reads prices, with よえん for a final 4', () => {
    expect(yenReading(4)).toBe('よえん');
    expect(yenReading(1500)).toBe('せんごひゃくえん');
    expect(yenReading(8000)).toBe('はっせんえん');
  });
});

describe('counters', () => {
  it('has ten readings per counter', () => {
    for (const counter of COUNTERS) expect(counter.readings).toHaveLength(10);
  });
});
