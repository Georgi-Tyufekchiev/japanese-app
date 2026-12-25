import type { Calibration } from '@/services/srs/calibration';
import {
  aheadLine,
  calendarGrid,
  dayName,
  forecastBars,
  forecastDayLine,
  keepingUpLine,
  practiceView,
  slipKinds,
  slipsView,
  stickingPending,
  stickingRows,
  stickingValue,
  weekdayInitial,
  type PracticeCount,
} from '@/utils/statsPage';
import { keepingUpAnswer, type KeepingUpAnswer } from '@/utils/statsAnswers';

// Thursday 12 November 2026, local noon.
const NOW = new Date(2026, 10, 12, 12);

const cell = (grid: ReturnType<typeof calendarGrid>, date: string) => grid.columns.flat().find((c) => c.date === date)!;

describe('calendarGrid', () => {
  it('has a column per week, oldest first, Monday to Sunday, ending with this week', () => {
    const grid = calendarGrid(new Map(), NOW);
    expect(grid.columns).toHaveLength(16);
    expect(grid.columns.every((c) => c.length === 7)).toBe(true);
    // The last week: Monday 9 to Sunday 15 November.
    const last = grid.columns[15];
    expect(last[0].date).toBe('2026-11-09');
    expect(last[3].date).toBe('2026-11-12');
    expect(last[6].date).toBe('2026-11-15');
    // 15 weeks earlier is Monday 28 July.
    expect(grid.columns[0][0].date).toBe('2026-07-27');
    expect(grid.columns[0][0].date <= grid.columns[1][0].date).toBe(true);
  });

  it('marks the days after today as future, and never counts them', () => {
    const grid = calendarGrid(new Map([['2026-11-14', 9]]), NOW);
    expect(cell(grid, '2026-11-12').future).toBe(false);
    expect(cell(grid, '2026-11-13').future).toBe(true);
    expect(cell(grid, '2026-11-14')).toMatchObject({ future: true, count: 0, level: 0 });
  });

  it('gives no level to a day with nothing, and 1-4 by quartile of the non-zero days', () => {
    const counts = new Map<string, number>();
    // Eight study days with 1..8 reviews.
    for (let i = 0; i < 8; i++) counts.set(`2026-11-0${i + 1}`, i + 1);
    const grid = calendarGrid(counts, NOW);
    expect(cell(grid, '2026-11-10').level).toBe(0);
    const levels = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => cell(grid, `2026-11-0${n}`).level);
    expect(levels).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(grid.studiedDays).toBe(8);
  });

  it('shows a light day against heavy ones and gives a steady learner the middle level', () => {
    const light = calendarGrid(new Map([['2026-11-01', 1], ['2026-11-02', 100], ['2026-11-03', 120], ['2026-11-04', 90]]), NOW);
    expect(cell(light, '2026-11-01').level).toBe(1);
    const steady = calendarGrid(new Map([['2026-11-01', 30], ['2026-11-02', 30]]), NOW);
    expect(cell(steady, '2026-11-01').level).toBe(3);
  });

  it('names the months over the weeks that hold their 1st, not the last column', () => {
    const grid = calendarGrid(new Map(), NOW);
    expect(grid.months.map((m) => m.label)).toEqual(['Aug', 'Sep', 'Oct', 'Nov']);
    expect(grid.months.every((m) => m.column < 15)).toBe(true);
    // The first column's own month is named when the next label is far away.
    expect(calendarGrid(new Map(), NOW, 6).months.map((m) => m.label)).toEqual(['Oct', 'Nov']);
    // ... and stays quiet when the 1st is under three weeks in.
    expect(calendarGrid(new Map(), NOW, 4).months.map((m) => m.label)).toEqual(['Nov']);
  });

  it('handles a Sunday today (the week still runs Monday to Sunday)', () => {
    const grid = calendarGrid(new Map(), new Date(2026, 10, 15, 9));
    expect(grid.columns[15][6]).toMatchObject({ date: '2026-11-15', future: false });
    expect(grid.columns[15][0].date).toBe('2026-11-09');
  });
});

describe('day names', () => {
  it('names a date', () => {
    expect(dayName('2026-11-12')).toBe('Thu 12');
    expect(weekdayInitial('2026-11-15')).toBe('S');
  });
});

describe('forecastBars and the lines over them', () => {
  const day = (date: string, count: number) => ({ date, count });
  const cards = [day('2026-11-13', 10), day('2026-11-14', 0), day('2026-11-15', 20)];
  const writing = [day('2026-11-13', 2), day('2026-11-14', 0), day('2026-11-15', 11)];

  it('merges both lists, with minutes from each kind’s median', () => {
    const bars = forecastBars(cards, writing, {
      writing: { medianSeconds: 30 },
      kanji: { medianSeconds: 6 },
      word: { medianSeconds: 12 },
    });
    expect(bars.map((b) => [b.cards, b.writing])).toEqual([[10, 2], [0, 0], [20, 11]]);
    // 10 cards at 9 s + 2 writings at 30 s = 150 s.
    expect(bars[0].minutes).toBeCloseTo(2.5);
    expect(bars[1].minutes).toBe(0);
  });

  it('has no minutes while nothing has been timed', () => {
    const bars = forecastBars(cards, writing, { writing: { medianSeconds: null }, kanji: { medianSeconds: null }, word: { medianSeconds: null } });
    expect(bars.every((b) => b.minutes === null)).toBe(true);
  });

  it('writes the headline from the ahead summary', () => {
    expect(aheadLine({ min: 8, max: 31, minutesPerDay: 6.2 })).toBe('8–31 reviews a day · about 6 min');
    expect(aheadLine({ min: 12, max: 12, minutesPerDay: null })).toBe('12 reviews a day');
    expect(aheadLine({ min: 1, max: 1, minutesPerDay: 0.2 })).toBe('1 review a day · under a minute');
    expect(aheadLine(null)).toBeNull();
  });

  it('writes the tapped day', () => {
    expect(forecastDayLine({ date: '2026-11-12', cards: 12, writing: 6, minutes: 4.2 })).toBe('Thu 12 · 18 reviews · about 4 min');
    expect(forecastDayLine({ date: '2026-11-13', cards: 0, writing: 0, minutes: 0 })).toBe('Fri 13 · 0 reviews');
    expect(forecastDayLine({ date: '2026-11-14', cards: 3, writing: 0, minutes: null })).toBe('Sat 14 · 3 reviews');
  });

  it('feeds keepingUpAnswer’s ahead (the range is not worked out twice)', () => {
    const bars = forecastBars(cards, writing, { writing: { medianSeconds: null }, kanji: { medianSeconds: null }, word: { medianSeconds: null } });
    const keeping = keepingUpAnswer({ reviewsByDay: new Map(), now: NOW, leftToday: 0, minutesToday: 0, streak: 0, forecast: bars, forecastMinutes: null });
    expect(keeping.ahead).toMatchObject({ min: 0, max: 31 });
  });
});

describe('keepingUpLine', () => {
  const base: KeepingUpAnswer = { days: 11, of: 14, verdict: 'yes', leftToday: 0, minutesToday: 0, streak: 1, ahead: null };
  it('says the days, and the streak only past one day', () => {
    expect(keepingUpLine(base)).toBe('Studied 11 of the last 14 days');
    expect(keepingUpLine({ ...base, streak: 5 })).toBe('Studied 11 of the last 14 days · 5 day streak');
    expect(keepingUpLine({ ...base, verdict: 'none', days: 0 })).toBe('No reviews yet');
  });
});

const calibration = (counted: number, predicted: number | null, actual: number | null): Calibration => ({
  counted,
  predicted,
  actual,
  logLoss: null,
  rmse: null,
  bins: [],
});

describe('stickingRows', () => {
  it('rows the kinds with enough reviews, word cards first, and waits on the rest', () => {
    const rows = stickingRows(
      {
        writing: calibration(40, 0.9, 0.8),
        kanji: calibration(300, 0.9, 0.84),
        word: calibration(200, 0.9, 0.9),
        production: calibration(150, 0.85, 0.95),
      },
      100,
    );
    expect(rows.map((r) => r.kind)).toEqual(['word', 'kanji', 'writing', 'production']);
    expect(rows.map((r) => r.verdict)).toEqual(['close', 'optimistic', null, 'cautious']);
    expect(stickingValue(rows[1] as { remembered: number; expected: number })).toBe('84% · expected 90%');
    expect(stickingPending(rows, 100)).toBe('Writing · shown from 100 reviews');
  });

  it('says only the minimum when no kind has enough', () => {
    const none = calibration(3, null, null);
    const rows = stickingRows({ writing: none, kanji: none, word: none, production: none }, 100);
    expect(rows.every((r) => r.verdict === null)).toBe(true);
    expect(stickingPending(rows, 100)).toBe('Shown from 100 reviews');
  });

  it('says nothing when every kind is shown', () => {
    const c = calibration(500, 0.9, 0.9);
    expect(stickingPending(stickingRows({ writing: c, kanji: c, word: c, production: c }, 100), 100)).toBeNull();
  });
});

describe('slipsView', () => {
  const g = (label: string, count: number, rate: number) => ({ label, count, rate });
  const profile = {
    counted: 400,
    overall: 0.85,
    maturity: [g('Under a week', 150, 0.78), g('1–3 weeks', 120, 0.86), g('3 weeks–3 months', 100, 0.9), g('Over 3 months', 5, 0.99)],
    groups: [
      { title: 'By JLPT level', groups: [g('N5', 100, 0.92), g('N3', 60, 0.74)], weakest: [g('N3', 60, 0.74)] },
      { title: 'By card style', groups: [g('Listen', 50, 0.7), g('Read the word', 80, 0.9)], weakest: [g('Listen', 50, 0.7)] },
      { title: 'By stroke count', groups: [g('1–5 strokes', 30, 0.9), g('14 or more', 25, 0.8)], weakest: [] },
    ],
  };

  it('lists memory age and the item groupings, marking the weakest, leaving the card style to the PC', () => {
    const view = slipsView('kanji', profile, 100)!;
    expect(view.name).toBe('Kanji cards');
    expect(view.sections.map((s) => s.title)).toEqual(['By memory age', 'By JLPT level', 'By stroke count']);
    // A band under 20 reviews is not drawn; memory age never names a weakest.
    expect(view.sections[0].rows.map((r) => r.label)).toEqual(['Under a week', '1–3 weeks', '3 weeks–3 months']);
    expect(view.sections[0].rows.some((r) => r.slips)).toBe(false);
    expect(view.sections[1].rows.map((r) => [r.label, r.slips])).toEqual([['N5', false], ['N3', true]]);
  });

  it('is null under the minimum, and drops a grouping with fewer than two groups of 20', () => {
    expect(slipsView('kanji', { ...profile, counted: 99 }, 100)).toBeNull();
    expect(slipsView('kanji', { ...profile, overall: null }, 100)).toBeNull();
    const thin = slipsView('word', { ...profile, groups: [{ title: 'By JLPT level', groups: [g('N5', 100, 0.9), g('N4', 10, 0.5)], weakest: [] }] }, 100)!;
    expect(thin.sections.map((s) => s.title)).toEqual(['By memory age']);
  });

  it('offers the kinds with enough reviews in the PC’s order', () => {
    expect(slipKinds({ writing: 120, kanji: 10, word: 400, production: 100 }, 100)).toEqual(['writing', 'word', 'production']);
  });
});

describe('practiceView', () => {
  const count = (format: PracticeCount['format'], total: number, right: number, patternId: string | null = null): PracticeCount => ({
    format,
    patternId,
    total,
    right,
  });

  it('shows a kind from 20 answers, slipping when 8 points under the rest', () => {
    const view = practiceView([count('song', 19, 18), count('reading', 40, 36), count('cloze', 20, 14), count('listening', 25, 22)]);
    expect(view.rows.map((r) => [r.label, r.count, r.slips])).toEqual([
      ['Readings', 40, false],
      ['Listening', 25, false],
      ['Fill the gap', 20, true],
    ]);
    expect(practiceView([count('grammar', 20, 1, 'wa-topic')]).rows).toMatchObject([{ label: 'Grammar', slips: false }]);
    expect(practiceView([count('song', 19, 0)])).toEqual({ rows: [], missed: [] });
  });

  it('names at most five patterns missed most, a merged id with the one it became', () => {
    const view = practiceView([
      count('grammar', 2, 1, 'doko-ka'),
      count('grammar', 2, 0, 'qword-ka'),
      count('grammar', 7, 3, 'b'),
      count('grammar', 3, 0, 'too-few'),
      count('grammar', 4, 3, 'one-miss'),
      ...['c', 'd', 'e', 'f'].map((id) => count('grammar', 4, 2, id)),
    ]);
    expect(view.missed).toHaveLength(5);
    expect(view.missed.slice(0, 2)).toEqual([
      { id: 'qword-ka', right: 1, total: 4 },
      { id: 'b', right: 3, total: 7 },
    ]);
  });
});
