import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { Calibration } from '@/services/srs/calibration';
import type { Word } from '@/types/kanji';

import { keepingUpAnswer, knowAnswer, stickingAnswer } from '../../stats/answers';
import { computeCoverage } from '../../stats/coverage';
import type { Insights } from '../../stats/insights';
import { StatsAnswers, type Answers } from '../StatsAnswers';

const word = (id: number, text: string) => ({ id, word: text, reading: text }) as unknown as Word;
const none: Calibration = { counted: 0, predicted: null, actual: null, logLoss: null, rmse: null, bins: [] };
const cal = (counted: number, predicted: number, actual: number): Calibration => ({ ...none, counted, predicted, actual });
const NOW = new Date(2026, 10, 17, 12);
const keeping = (reviewsByDay: Map<string, number>, leftToday = 25) =>
  keepingUpAnswer({ reviewsByDay, now: NOW, leftToday, minutesToday: 5, streak: 4, forecast: [], forecastMinutes: null });

const insights = { calibration: { writing: none, kanji: none, word: none, production: none } } as unknown as Insights;
const html = (answers: Answers, i: Insights = insights) => renderToStaticMarkup(createElement(StatsAnswers, { answers, insights: i }));

describe('StatsAnswers', () => {
  it('leads with what is watched: the share now, with the next words, and the words', () => {
    const coverage = computeCoverage({ '1': { a: 50 }, '2': { a: 30 }, '3': { a: 20 } }, (id) => id === 1);
    const top = coverage.gain.map((g) => ({ word: word(g.wordId, g.wordId === 2 ? '君' : '美'), lines: g.lines, cumulative: g.cumulative }));
    const markup = html({
      know: knowAnswer(coverage, top),
      sticking: stickingAnswer({ writing: cal(138, 0.85, 0.86), kanji: none, word: cal(549, 0.88, 0.96), production: none }, 100),
      keeping: keeping(new Map([['2026-11-17', 3]])),
    });
    expect(markup).toContain('How much of what I watch do I know?');
    expect(markup).toContain('50%');
    expect(markup).toContain('with the next 2 words');
    expect(markup).toContain('君');
    expect(markup.indexOf('How much of what I watch')).toBeLessThan(markup.indexOf('Is it sticking?'));
    expect(markup.indexOf('Is it sticking?')).toBeLessThan(markup.indexOf('Am I keeping up?'));
    expect(markup).toContain('Yes.');
    expect(markup).toContain('96%');
    expect(markup).toContain('of word cards remembered');
    expect(markup).toContain('Writing: <strong>86%</strong> remembered');
  });

  it('says so when remembering less than the schedule expects', () => {
    const markup = html({ know: null, sticking: stickingAnswer({ writing: none, kanji: none, word: cal(300, 0.9, 0.7), production: none }, 100), keeping: keeping(new Map()) });
    expect(markup).toContain('Not quite.');
    expect(markup).toContain('A higher target retention');
  });

  it('reads well with nothing watched, no reviews and nothing scheduled', () => {
    const markup = html({ know: null, sticking: null, keeping: keeping(new Map(), 0) });
    expect(markup).toContain('Nothing watched yet');
    expect(markup).toContain('Watch something with the overlay on');
    expect(markup).toContain('Too early to say');
    expect(markup).toContain('Counted so far: Writing 0');
    expect(markup).toContain('No reviews yet');
    expect(markup).toContain('Nothing left to review today.');
    expect(markup).toContain('Nothing is scheduled for the next two weeks.');
  });

  it('counts the days reviewed out of the last fourteen, with today and the streak', () => {
    const days = new Map(Array.from({ length: 11 }, (_, i) => [`2026-11-${String(17 - i).padStart(2, '0')}`, 2] as [string, number]));
    const markup = html({ know: null, sticking: null, keeping: keeping(days) });
    expect(markup).toContain('Reviews on <span class="st-num">11</span> of the last 14 days');
    expect(markup).toContain('25 left to review today, about 5 min.');
    expect(markup).toContain('Streak 4 days.');
  });
});
