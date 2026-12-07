import {
  answerFields,
  buildNumberRound,
  checkNumberAnswer,
  distractorCounters,
  NUMBER_LISTENING_KINDS,
  NUMBER_SIZES,
  spokenChunks,
  type NumberItem,
  type NumberListeningKind,
  type NumberSize,
} from '../numberListening';
import {
  counterBeyondTen,
  COUNTERS,
  dayReading,
  DURATIONS,
  hourReading,
  minuteReading,
  MONTHS,
  numberReading,
  timeReading,
  WEEKDAYS,
  yearReadings,
  yenReading,
} from '../numbers';

const KINDS: NumberListeningKind[] = ['numbers', 'prices', 'time', 'dates', 'counters', 'durations'];
const SIZES: NumberSize[] = ['small', 'medium', 'large'];

/** Draw many items of one kind: many rounds of 10. */
function draw(kind: NumberListeningKind | 'mix', size: NumberSize, items: number, seedFrom = 1): NumberItem[] {
  const out: NumberItem[] = [];
  for (let seed = seedFrom; out.length < items; seed += 1) out.push(...buildNumberRound({ kind, size, seed }));
  return out;
}

const counterOf = (symbol: string) => [...COUNTERS, ...DURATIONS].find((c) => c.symbol === symbol)!;

function readingsOf(symbol: string, n: number): readonly string[] {
  const counter = counterOf(symbol);
  if (n <= 10) return counter.readings[n - 1];
  return counterBeyondTen(counter).find((x) => x.n === n)!.readings;
}

describe('chips', () => {
  it('lists the kinds with Mix last and three sizes', () => {
    expect(NUMBER_LISTENING_KINDS.map((k) => k.label)).toEqual(['Numbers', 'Prices', 'Time', 'Dates', 'Counters', 'How long', 'Mix']);
    expect(NUMBER_SIZES.map((s) => s.label)).toEqual(['to 999', 'to 99,999', '10万 and up']);
  });
});

describe('buildNumberRound', () => {
  it('is the same for the same seed and different for another', () => {
    for (const kind of [...KINDS, 'mix' as const]) {
      const a = buildNumberRound({ kind, size: 'medium', seed: 42 });
      expect(buildNumberRound({ kind, size: 'medium', seed: 42 })).toEqual(a);
      expect(buildNumberRound({ kind, size: 'medium', seed: 43 })).not.toEqual(a);
      expect(a).toHaveLength(10);
    }
    expect(buildNumberRound({ kind: 'numbers', size: 'small', seed: 1, count: 4 })).toHaveLength(4);
  });

  it('never repeats a written form in a round and ids are unique', () => {
    for (const kind of [...KINDS, 'mix' as const]) {
      for (let seed = 1; seed <= 300; seed += 1) {
        const round = buildNumberRound({ kind, size: 'small', seed });
        expect(new Set(round.map((i) => i.written)).size).toBe(round.length);
        expect(new Set(round.map((i) => i.id)).size).toBe(round.length);
      }
    }
  });

  it('makes about half of each kind tricky', () => {
    for (const kind of [...KINDS, 'mix' as const]) {
      const items = draw(kind, 'medium', 1000);
      const share = items.filter((i) => i.tricky).length / items.length;
      expect(share).toBeGreaterThanOrEqual(0.4);
      expect(share).toBeLessThanOrEqual(0.6);
    }
    for (const size of SIZES) {
      const items = draw('numbers', size, 1000);
      const share = items.filter((i) => i.tricky).length / items.length;
      expect(share).toBeGreaterThanOrEqual(0.4);
      expect(share).toBeLessThanOrEqual(0.6);
    }
  });

  it('uses kana only, with parts split by one space', () => {
    for (const item of draw('mix', 'medium', 2000)) {
      expect(item.spoken).toMatch(/^[ぁ-んゼロー]+( [ぁ-んゼロー]+)*$/);
    }
  });
});

describe('numbers and prices', () => {
  it.each(SIZES)('%s stays in range and reads like numberReading', (size) => {
    const [low, high] = { small: [1, 999], medium: [1000, 99_999], large: [100_000, 999_999_999] }[size];
    for (const item of draw('numbers', size, 5000)) {
      expect(item.expected.type).toBe('number');
      const value = (item.expected as { value: number }).value;
      expect(value).toBeGreaterThanOrEqual(low);
      expect(value).toBeLessThanOrEqual(high);
      expect(item.spoken).toBe(numberReading(value));
      expect(item.written).toBe(value.toLocaleString('en-US'));
    }
  });

  it('marks the sound changes as tricky', () => {
    const items = draw('numbers', 'large', 3000);
    const trickyValues = new Set(items.filter((i) => i.tricky).map((i) => (i.expected as { value: number }).value));
    expect([...trickyValues].every((v) => /さんびゃく|ろっぴゃく|はっぴゃく|さんぜん|はっせん|いっせん/.test(numberReading(v)))).toBe(true);
    const plain = items.filter((i) => !i.tricky).map((i) => i.spoken);
    expect(plain.some((s) => /さんびゃく|はっせん/.test(s))).toBe(false);
  });

  it('prices are 1 to 999,999 yen, read with よ for a last 4', () => {
    const items = draw('prices', 'small', 5000);
    for (const item of items) {
      const value = (item.expected as { value: number }).value;
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(999_999);
      expect(item.spoken).toBe(yenReading(value));
      expect(item.written).toBe(`${value.toLocaleString('en-US')}円`);
      if (value % 10 === 4) expect(item.tricky).toBe(true);
      if (value % 10 === 4) expect(item.spoken).not.toContain('よんえん');
    }
    expect(items.some((i) => (i.expected as { value: number }).value % 10 === 4)).toBe(true);
  });
});

describe('time', () => {
  it('matches timeReading, in range, with the right written form', () => {
    const items = draw('time', 'small', 5000);
    for (const item of items) {
      const e = item.expected;
      if (e.type !== 'time') throw new Error('not time');
      expect(e.hour).toBeGreaterThanOrEqual(1);
      expect(e.hour).toBeLessThanOrEqual(e.half === 'am' ? 11 : 12);
      if (typeof e.minute === 'number') {
        expect(e.minute).toBeGreaterThanOrEqual(1);
        expect(e.minute).toBeLessThanOrEqual(59);
      }
      const reading = timeReading(e.half, e.hour, e.minute);
      const alternative = e.minute === 7 ? reading.replace(/ななふん$/, 'しちふん') : reading;
      expect([reading, alternative]).toContain(item.spoken.replace(/ /g, ''));
      expect(item.spoken.split(' ')[0]).toBe(e.half === 'am' ? 'ごぜん' : 'ごご');
      expect(item.spoken.split(' ')[1]).toBe(hourReading(e.hour));
      const written = `${e.half === 'am' ? '午前' : '午後'}${e.hour}時${e.minute === 'half' ? '半' : e.minute ? `${e.minute}分` : ''}`;
      expect(item.written).toBe(written);
      const endsPun = typeof e.minute === 'number' && minuteReading(e.minute).endsWith('ぷん');
      expect(item.tricky).toBe([4, 7, 9].includes(e.hour) || endsPun);
    }
    const kinds = new Set(items.map((i) => (i.expected as { minute: unknown }).minute === null ? 'none' : (i.expected as { minute: unknown }).minute === 'half' ? 'half' : 'min'));
    expect(kinds).toEqual(new Set(['none', 'half', 'min']));
    expect(items.some((i) => i.spoken.endsWith('しちふん'))).toBe(true);
    expect(items.some((i) => i.spoken.endsWith('ななふん'))).toBe(true);
  });

  it('writes the examples from the spec', () => {
    const writtens = new Set(draw('time', 'small', 3000).map((i) => i.written));
    expect(writtens.has('午後4時半')).toBe(true);
    expect(writtens.has('午前10時5分')).toBe(true);
    expect(writtens.has('午後3時')).toBe(true);
  });
});

describe('dates', () => {
  it('are real dates with the right weekday and reading', () => {
    const items = draw('dates', 'small', 5000);
    for (const item of items) {
      const e = item.expected;
      if (e.type !== 'date') throw new Error('not date');
      expect(e.year).toBeGreaterThanOrEqual(1990);
      expect(e.year).toBeLessThanOrEqual(2035);
      const date = new Date(Date.UTC(e.year, e.month - 1, e.day));
      expect(date.getUTCFullYear()).toBe(e.year);
      expect(date.getUTCMonth()).toBe(e.month - 1);
      expect(date.getUTCDate()).toBe(e.day);
      expect(WEEKDAYS[e.weekday].symbol[0]).toBe('月火水木金土日'[(date.getUTCDay() + 6) % 7]);
      expect(item.written).toBe(`${e.year}年${e.month}月${e.day}日（${'月火水木金土日'[e.weekday]}）`);
      const parts = item.spoken.split(' ');
      expect(parts).toHaveLength(4);
      expect(yearReadings(e.year)).toContain(parts[0]);
      expect(parts.slice(1)).toEqual([MONTHS[e.month - 1], dayReading(e.day), WEEKDAYS[e.weekday].reading]);
      const expectTricky = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24].includes(e.day) || [4, 7, 9].includes(e.month) || [4, 7, 9].includes(e.year % 10);
      expect(item.tricky).toBe(expectTricky);
    }
    expect(items.some((i) => i.written === '2026年12月7日（月）' || i.written.startsWith('2026年12月'))).toBe(true);
    expect(items.some((i) => (i.expected as { month: number; day: number; year: number }).month === 2 && (i.expected as { day: number }).day === 29)).toBe(true);
    expect(items.some((i) => i.spoken.startsWith('にせんにじゅうよねん'))).toBe(true);
    expect(items.some((i) => i.spoken.startsWith('にせんじゅうしちねん') || i.spoken.startsWith('にせんじゅうななねん'))).toBe(true);
  });

  it('knows 7 December 2026 is a Monday', () => {
    const hit = draw('dates', 'small', 20000).find((i) => i.written === '2026年12月7日（月）');
    expect(hit?.spoken.split(' ')[3]).toBe('げつようび');
  });
});

describe('counters and how long', () => {
  it.each(['counters', 'durations'] as const)('%s match the tables', (kind) => {
    for (const item of draw(kind, 'small', 5000)) {
      const e = item.expected;
      if (e.type !== 'counted') throw new Error('not counted');
      const counter = counterOf(e.symbol);
      expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 100]).toContain(e.value);
      if (counter.upToTen) expect(e.value).toBeLessThanOrEqual(10);
      expect(readingsOf(e.symbol, e.value)).toContain(item.spoken);
      expect(item.written).toBe(`${e.value}${e.symbol}`);
      expect(item.choices).toContain(e.symbol);
    }
  });

  it('counter choices: 4 unique, never one that reads the same', () => {
    for (const item of draw('counters', 'small', 5000)) {
      const e = item.expected as { value: number; symbol: string };
      expect(item.choices).toHaveLength(4);
      expect(new Set(item.choices).size).toBe(4);
      for (const symbol of item.choices!) {
        if (symbol === e.symbol) continue;
        expect(readingsOf(symbol, e.value)).not.toContain(item.spoken);
      }
    }
  });

  it('has three usable distractors for every counter, n and reading', () => {
    for (const counter of COUNTERS) {
      const ns = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, ...(counter.upToTen ? [] : [20, 100])];
      for (const n of ns) {
        for (const spoken of readingsOf(counter.symbol, n)) {
          const others = distractorCounters(counter, n, spoken);
          expect(others.length).toBeGreaterThanOrEqual(3);
          for (const other of others) {
            expect(other.symbol).not.toBe(counter.symbol);
            expect(readingsOf(other.symbol, n)).not.toContain(spoken);
          }
        }
      }
    }
    // 回 and 階 read the same at 1
    expect(distractorCounters(counterOf('回'), 1, 'いっかい').map((c) => c.symbol)).not.toContain('階');
  });

  it('durations offer the five units in table order', () => {
    for (const item of draw('durations', 'small', 200)) {
      expect(item.choices).toEqual(['時間', '日', '週間', 'か月', '年']);
    }
  });

  it('uses 20, 100 and second readings', () => {
    const items = draw('counters', 'small', 5000);
    const values = items.map((i) => (i.expected as { value: number }).value);
    expect(values.filter((v) => v === 20).length / items.length).toBeGreaterThan(0.08);
    expect(values.filter((v) => v === 100).length / items.length).toBeGreaterThan(0.08);
    expect(items.some((i) => i.spoken === 'じっぽん')).toBe(true);
    expect(items.some((i) => i.spoken === 'はたち')).toBe(true);
  });
});

describe('mix', () => {
  it('covers every kind', () => {
    const kinds = new Set(draw('mix', 'large', 500).map((i) => i.kind));
    expect(kinds).toEqual(new Set(KINDS));
  });
});

describe('spokenChunks', () => {
  it('speaks each part on its own', () => {
    expect(spokenChunks('ごご よじ にじゅっぷん')).toEqual(['ごご', 'よじ', 'にじゅっぷん']);
    expect(spokenChunks('さんぼん')).toEqual(['さんぼん']);
  });

  it('pauses after おく and まん, but keeps えん with the number', () => {
    expect(spokenChunks(numberReading(324_500))).toEqual(['さんじゅうにまん', 'よんせんごひゃく']);
    expect(spokenChunks(numberReading(120_000_000))).toEqual(['いちおく', 'にせんまん']);
    expect(spokenChunks(yenReading(30_000))).toEqual(['さんまんえん']);
    expect(spokenChunks(yenReading(31_480))).toEqual(['さんまん', 'せんよんひゃくはちじゅうえん']);
  });

  it('says every item whole: the chunks join back to its reading', () => {
    for (const kind of KINDS) {
      for (const item of draw(kind, 'large', 500)) {
        expect(spokenChunks(item.spoken).join('')).toBe(item.spoken.replace(/ /g, ''));
      }
    }
  });
});

describe('answerFields', () => {
  const find = (kind: NumberListeningKind) => draw(kind, 'small', 20)[0];

  it('lists the fields in order for each kind', () => {
    const keys = (kind: NumberListeningKind) => answerFields(find(kind)).map((f) => f.key);
    expect(keys('numbers')).toEqual(['value']);
    expect(keys('prices')).toEqual(['value']);
    expect(keys('time')).toEqual(['half', 'hour', 'minute']);
    expect(keys('dates')).toEqual(['year', 'month', 'day', 'weekday']);
    expect(keys('counters')).toEqual(['value', 'symbol']);
    expect(keys('durations')).toEqual(['value', 'symbol']);
    expect(answerFields(find('prices'))[0]).toMatchObject({ type: 'digits', maxDigits: 9, suffix: '円' });
    expect(answerFields(find('time'))[2]).toMatchObject({ optional: true, suffix: '分' });
    const weekday = answerFields(find('dates'))[3];
    expect(weekday.type === 'choice' && weekday.options.map((o) => o.label).join('')).toBe('月火水木金土日');
    const symbol = answerFields(find('counters'))[1];
    expect(symbol.type === 'choice' && symbol.options.map((o) => o.key)).toEqual(find('counters').choices);
  });
});

describe('checkNumberAnswer', () => {
  const number: NumberItem = { id: 'a', kind: 'numbers', spoken: '', written: '12,345', tricky: false, expected: { type: 'number', value: 12_345 } };
  const time = (minute: number | 'half' | null): NumberItem => ({
    id: 't', kind: 'time', spoken: '', written: '', tricky: false, expected: { type: 'time', half: 'pm', hour: 4, minute },
  });
  const date: NumberItem = {
    id: 'd', kind: 'dates', spoken: '', written: '', tricky: false, expected: { type: 'date', year: 2026, month: 12, day: 7, weekday: 0 },
  };
  const counted: NumberItem = {
    id: 'c', kind: 'counters', spoken: '', written: '3本', tricky: true, expected: { type: 'counted', value: 3, symbol: '本' }, choices: ['本', '枚', '冊', '匹'],
  };

  it('accepts right answers, commas, spaces and leading zeros', () => {
    expect(checkNumberAnswer(number, { value: '12345' })).toEqual({ correct: true, parts: { value: true } });
    expect(checkNumberAnswer(number, { value: '12,345' }).correct).toBe(true);
    expect(checkNumberAnswer(number, { value: ' 012345 ' }).correct).toBe(true);
  });

  it('rejects wrong, blank and non-numeric answers', () => {
    expect(checkNumberAnswer(number, { value: '12354' }).correct).toBe(false);
    expect(checkNumberAnswer(number, { value: '' }).correct).toBe(false);
    expect(checkNumberAnswer(number, {}).correct).toBe(false);
    expect(checkNumberAnswer(number, { value: '12a45' }).correct).toBe(false);
  });

  it('checks time with a blank minute as 0 and 半 as 30', () => {
    expect(checkNumberAnswer(time(null), { half: 'pm', hour: '4', minute: '' })).toEqual({
      correct: true,
      parts: { half: true, hour: true, minute: true },
    });
    expect(checkNumberAnswer(time(null), { half: 'pm', hour: '4', minute: '0' }).correct).toBe(true);
    expect(checkNumberAnswer(time(null), { half: 'pm', hour: '4', minute: '00' }).correct).toBe(true);
    expect(checkNumberAnswer(time(null), { half: 'pm', hour: '4', minute: '30' }).parts.minute).toBe(false);
    expect(checkNumberAnswer(time('half'), { half: 'pm', hour: '4', minute: '30' }).correct).toBe(true);
    expect(checkNumberAnswer(time('half'), { half: 'pm', hour: '4', minute: '' }).parts.minute).toBe(false);
    const wrong = checkNumberAnswer(time(5), { half: 'am', hour: '4', minute: '5' });
    expect(wrong.correct).toBe(false);
    expect(wrong.parts).toEqual({ half: false, hour: true, minute: true });
    expect(checkNumberAnswer(time(5), { half: 'pm', hour: '', minute: '5' }).parts.hour).toBe(false);
  });

  it('checks dates part by part', () => {
    expect(checkNumberAnswer(date, { year: '2026', month: '12', day: '7', weekday: '0' }).correct).toBe(true);
    expect(checkNumberAnswer(date, { year: '2026', month: '012', day: '07', weekday: '0' }).correct).toBe(true);
    expect(checkNumberAnswer(date, { year: '2026', month: '12', day: '8', weekday: '1' }).parts).toEqual({
      year: true, month: true, day: false, weekday: false,
    });
  });

  it('checks counters and units', () => {
    expect(checkNumberAnswer(counted, { value: '3', symbol: '本' }).correct).toBe(true);
    expect(checkNumberAnswer(counted, { value: '3', symbol: '枚' }).parts).toEqual({ value: true, symbol: false });
    expect(checkNumberAnswer(counted, { value: '3' }).correct).toBe(false);
  });

  it('accepts the generated answer for every item', () => {
    for (const item of draw('mix', 'medium', 1000)) {
      const e = item.expected;
      const answer: Record<string, string> =
        e.type === 'number' ? { value: `${e.value}` }
        : e.type === 'time' ? { half: e.half, hour: `${e.hour}`, minute: e.minute === 'half' ? '30' : e.minute ? `${e.minute}` : '' }
        : e.type === 'date' ? { year: `${e.year}`, month: `${e.month}`, day: `${e.day}`, weekday: `${e.weekday}` }
        : { value: `${e.value}`, symbol: e.symbol };
      expect(checkNumberAnswer(item, answer).correct).toBe(true);
    }
  });
});
