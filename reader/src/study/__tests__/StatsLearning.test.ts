import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { LearningProfile, ReviewTime } from '@/services/db/stats';
import type { Calibration } from '@/services/srs/calibration';
import type { Word } from '@/types/kanji';

import { computeCoverage } from '../../stats/coverage';
import type { Insights } from '../../stats/insights';
import { CalibrationSection, CoverageSection, ProfileSection, TimeSection } from '../StatsLearning';

/** The learning sections in the order the page lays them out. */
const StatsLearning = ({ insights }: { insights: Insights }) =>
  createElement('div', null, createElement(CoverageSection, { insights }), createElement(CalibrationSection, { insights }), createElement(ProfileSection, { insights }), createElement(TimeSection, { insights }));

const calibration = (counted: number, predicted: number, actual: number): Calibration => ({
  counted,
  predicted,
  actual,
  logLoss: 0.31,
  rmse: 0.04,
  bins: [
    { low: 0.8, high: 0.9, count: 120, predicted: 0.85, actual: 0.78 },
    { low: 0.9, high: 1, count: 300, predicted: 0.94, actual: 0.9 },
  ],
});
const none: Calibration = { counted: 0, predicted: null, actual: null, logLoss: null, rmse: null, bins: [] };
const time = (median: number | null): ReviewTime => ({
  counted: median === null ? 0 : 80,
  medianSeconds: median,
  minutesPerDay: Array.from({ length: 14 }, (_, i) => ({ date: `2026-10-${String(10 + i).padStart(2, '0')}`, minutes: i % 3 })),
});
const profile = (counted: number): LearningProfile => ({
  counted,
  overall: counted ? 0.86 : null,
  maturity: [
    { label: 'Under a week', count: 120, rate: 0.8 },
    { label: '1–3 weeks', count: 200, rate: 0.88 },
    { label: '3 weeks–3 months', count: 80, rate: 0.92 },
    { label: 'Over 3 months', count: 0, rate: 0 },
  ],
  hint: { after: { label: 'a', count: 40, rate: 0.7 }, without: { label: 'b', count: 360, rate: 0.9 } },
  groups: [
    {
      title: 'By JLPT level',
      groups: [
        { label: 'N5', count: 200, rate: 0.95 },
        { label: 'N1', count: 60, rate: 0.62 },
      ],
      weakest: [{ label: 'N1', count: 60, rate: 0.62 }],
    },
  ],
});
const word = (id: number, text: string, reading: string) => ({ id, word: text, reading }) as unknown as Word;

const insights = (): Insights => {
  const coverage = computeCoverage({ '1': { 'yt:a': 8 }, '2': { 'yt:a': 3, 'yt:b': 2 }, '3': { 'yt:b': 5 } }, (id) => id === 1);
  return {
    coverage,
    titles: new Map([['yt:a', 'Show · Episode 1']]),
    topWords: [
      { word: word(3, '運命', 'うんめい'), lines: 5, cumulative: 0.7 },
      { word: word(2, 'ある', 'ある'), lines: 5, cumulative: 1 },
    ],
    calibration: { writing: calibration(420, 0.9, 0.86), kanji: none, word: none, production: none },
    time: { writing: time(6.2), kanji: time(null), word: time(null), production: time(null) },
    profile: { writing: profile(420), kanji: profile(0), word: profile(0), production: profile(0) },
    forecast: Array.from({ length: 14 }, (_, i) => ({ date: `2026-10-${String(20 + i).padStart(2, '0')}`, cards: i, writing: 2 })),
  };
};

describe('StatsLearning', () => {
  const html = renderToStaticMarkup(createElement(StatsLearning, { insights: insights() }));

  it('says how much of the watched words are known and what learning more would give', () => {
    expect(html).toContain('What to learn next');
    expect(html).toContain('Known in your videos and songs');
    expect(html).toContain('運命');
    expect(html).toContain('Show · Episode 1');
  });

  it('draws the calibration of a kind that has enough reviews, with a verdict and the optimizer measures', () => {
    expect(html).toContain('Does the schedule fit you?');
    expect(html).toContain('<circle');
    expect(html).toContain('expected 90%, remembered 86%');
    expect(html).toContain('Log loss 0.310');
    // 4 points under what it expects: still close, so it says the schedule matches.
    expect(html).toContain('The schedule matches what you remember.');
  });

  it('names the weakest group and the outline effect, and says what cannot be compared', () => {
    expect(html).toContain('Weakest: N1 (62%)');
    expect(html).toContain('After a review that needed the outline: 70%');
    expect(html).toContain('is not logged');
  });

  it('shows review times and the next days with an estimate', () => {
    expect(html).toContain('6.2 s');
    expect(html).toContain('Already scheduled, next 14 days');
    expect(html).toMatch(/\d+ min/);
  });

  it('explains itself when there is nothing to show yet', () => {
    const empty = renderToStaticMarkup(
      createElement(StatsLearning, {
        insights: {
          ...insights(),
          coverage: computeCoverage({}, () => false),
          calibration: { writing: none, kanji: none, word: none, production: none },
          profile: { writing: profile(0), kanji: profile(0), word: profile(0), production: profile(0) },
          time: { writing: time(null), kanji: time(null), word: time(null), production: time(null) },
        },
      }),
    );
    expect(empty).toContain('Watch something with the overlay on');
    expect(empty).toContain('Shown once a kind has 100 reviews to look at');
  });
});
