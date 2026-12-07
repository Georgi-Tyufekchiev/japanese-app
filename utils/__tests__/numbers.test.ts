import {
  counterBeyondTen,
  counterTable,
  COUNTERS,
  DURATIONS,
  dayReading,
  hourReading,
  minuteReading,
  MONTHS,
  NUMBER_TOPICS,
  numberReading,
  timeReading,
  yearReadings,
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
    [100_000, 'じゅうまん'],
    [1_000_000, 'ひゃくまん'],
    [10_000_000, 'いっせんまん'],
    [100_000_000, 'いちおく'],
    [130_000_000, 'いちおくさんぜんまん'],
    [100_000_000_000, 'いっせんおく'],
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

describe('lengths of time', () => {
  // Minna no Nihongo 11, the learner's lesson notes: 1, 4, 6, 7, 8, 9, 10 and the question word.
  it.each([
    ['時間', ['いちじかん', 'よじかん', 'ろくじかん', 'しちじかん', 'はちじかん', 'くじかん', 'じゅうじかん'], 'なんじかん'],
    ['日', ['いちにち', 'よっか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか'], 'なんにち'],
    ['週間', ['いっしゅうかん', 'よんしゅうかん', 'ろくしゅうかん', 'しちしゅうかん', 'はっしゅうかん', 'きゅうしゅうかん', 'じゅっしゅうかん'], 'なんしゅうかん'],
    ['か月', ['いっかげつ', 'よんかげつ', 'ろっかげつ', 'しちかげつ', 'はっかげつ', 'きゅうかげつ', 'じゅっかげつ'], 'なんかげつ'],
    ['年', ['いちねん', 'よねん', 'ろくねん', 'しちねん', 'はちねん', 'きゅうねん', 'じゅうねん'], 'なんねん'],
  ])('%s reads as in the lesson notes', (symbol, readings, howMany) => {
    const unit = DURATIONS.find((d) => d.symbol === symbol);
    expect(unit?.readings).toHaveLength(10);
    expect([0, 3, 5, 6, 7, 8, 9].map((i) => unit?.readings[i][0])).toEqual(readings);
    expect(unit?.readings[6][1]).toBe(symbol === '日' ? undefined : readings[3].replace(/^しち/, 'なな'));
    expect(unit?.howMany).toBe(howMany);
  });
});

describe('number tables', () => {
  const tables = NUMBER_TOPICS.flatMap((topic) => topic.tables);

  it('gives 0, 4, 7 and 9 their second readings', () => {
    const basic = tables.find((t) => t.key === 'basic');
    expect(basic?.cells.map((c) => [c.label, c.reading, c.also ?? ''])).toEqual([
      ['0', 'ゼロ', 'れい'], ['1', 'いち', ''], ['2', 'に', ''], ['3', 'さん', ''], ['4', 'よん', 'し'], ['5', 'ご', ''],
      ['6', 'ろく', ''], ['7', 'なな', 'しち'], ['8', 'はち', ''], ['9', 'きゅう', 'く'], ['10', 'じゅう', ''],
    ]);
  });

  it('asks "what" in every price, time and date table', () => {
    const asks = Object.fromEntries(tables.filter((t) => t.howMany).map((t) => [t.key, t.howMany?.reading]));
    expect(asks).toEqual({ yen: 'いくら', hours: 'なんじ', minutes: 'なんぷん', months: 'なんがつ', days: 'なんにち', weekdays: 'なんようび' });
  });

  it('has unique keys and labels', () => {
    expect(new Set(tables.map((t) => t.key)).size).toBe(tables.length);
    for (const t of tables) expect(new Set(t.cells.map((c) => c.label)).size).toBe(t.cells.length);
  });

  it('gives each counter 20 and 100 from its 10 and 6, with the words of their own', () => {
    const at = (symbol: string) => {
      const counter = [...COUNTERS, ...DURATIONS].find((c) => c.symbol === symbol)!;
      return counterBeyondTen(counter).map(({ readings }) => readings.join(' / '));
    };
    expect(at('本')).toEqual(['にじゅっぽん / にじっぽん', 'ひゃっぽん']);
    expect(at('人')).toEqual(['にじゅうにん', 'ひゃくにん']);
    expect(at('匹')).toEqual(['にじゅっぴき / にじっぴき', 'ひゃっぴき']);
    expect(at('杯')).toEqual(['にじゅっぱい / にじっぱい', 'ひゃっぱい']);
    expect(at('歳')).toEqual(['はたち / にじゅっさい', 'ひゃくさい']);
    expect(at('か月')).toEqual(['にじゅっかげつ', 'ひゃっかげつ']);
    expect(at('日')).toEqual(['はつか', 'ひゃくにち']);
    expect(at('つ')).toEqual([]);
  });

  it('leaves words of their own unmarked: つ, 1-10 days', () => {
    expect(counterTable(COUNTERS.find((c) => c.symbol === 'つ')!).cells.some((c) => c.special)).toBe(false);
    const days = tables.find((t) => t.key === 'days');
    expect(days?.cells.filter((c) => c.special).map((c) => c.label)).toEqual(['14日', '20日', '24日']);
    const dayLengths = counterTable(DURATIONS.find((c) => c.symbol === '日')!);
    expect([...dayLengths.cells, ...(dayLengths.extra ?? [])].filter((c) => c.special).map((c) => c.label)).toEqual(['20日']);
  });

  it('reads prices with よえん and large numbers in まん and おく', () => {
    const yen = tables.find((t) => t.key === 'yen');
    expect(yen?.cells.filter((c) => c.special).map((c) => `${c.label} ${c.reading}`)).toEqual(['4円 よえん', '14円 じゅうよえん']);
    const man = tables.find((t) => t.key === 'man');
    expect(man?.cells.map((c) => c.reading)).toEqual(['いちまん', 'じゅうまん', 'ひゃくまん', 'いっせんまん', 'いちおく']);
  });

  it('marks a counter reading amber only when it is not the plain number + counter', () => {
    const hon = counterTable(COUNTERS.find((c) => c.symbol === '本')!);
    expect(hon.cells.filter((c) => c.special).map((c) => c.label)).toEqual(['1本', '3本', '6本', '8本', '10本']);
    expect(hon.extra?.map((c) => [c.label, c.special])).toEqual([['20本', true], ['100本', true]]);
    expect(hon.howMany).toEqual({ label: '何本', reading: 'なんぼん', special: false });
  });
});

describe('yearReadings', () => {
  it.each([
    [2024, ['にせんにじゅうよねん']],
    [2017, ['にせんじゅうしちねん', 'にせんじゅうななねん']],
    [2000, ['にせんねん']],
    [1999, ['せんきゅうひゃくきゅうじゅうきゅうねん']],
    [2026, ['にせんにじゅうろくねん']],
    [1994, ['せんきゅうひゃくきゅうじゅうよねん']],
  ])('%i', (year, readings) => {
    expect(yearReadings(year)).toEqual(readings);
  });

  it('puts しち first, as the 年 row of the How long table does', () => {
    expect(DURATIONS[4].readings[6]).toEqual(['しちねん', 'ななねん']);
    expect(yearReadings(2007)).toEqual(['にせんしちねん', 'にせんななねん']);
  });

  it('works for 1990-2035', () => {
    for (let y = 1990; y <= 2035; y += 1) {
      const readings = yearReadings(y);
      expect(readings.length).toBe(y % 10 === 7 ? 2 : 1);
      readings.forEach((reading) => expect(reading).toMatch(/ねん$/));
      expect(readings.join('')).not.toContain('よんねん');
    }
  });
});

describe('timeReading', () => {
  it('joins am/pm, the hour and the minutes without spaces', () => {
    expect(timeReading('pm', 4, 'half')).toBe('ごごよじはん');
    expect(timeReading('am', 10, 5)).toBe('ごぜんじゅうじごふん');
    expect(timeReading('pm', 3, null)).toBe('ごごさんじ');
    expect(timeReading('am', 7, 7)).toBe('ごぜんしちじななふん');
    expect(timeReading('pm', 12, 30)).toBe('ごごじゅうにじさんじゅっぷん');
  });
});
