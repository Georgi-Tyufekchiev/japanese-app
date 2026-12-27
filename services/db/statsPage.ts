import type { Calibration } from '@/services/srs/calibration';
import { addLocalDays, localDateString } from '@/services/srs/dates';
import { computeStreak } from '@/utils/today';
import {
  calendarGrid,
  CALENDAR_WEEKS,
  FORECAST_DAYS,
  forecastBars,
  PRACTICE_DAYS,
  practiceView,
  slipKinds,
  slipsView,
  stickingRows,
  type CalendarGrid,
  type ForecastBar,
  type PracticeView,
  type SlipsView,
  type StickingRow,
} from '@/utils/statsPage';
import { keepingUpAnswer, KINDS, type KeepingUpAnswer } from '@/utils/statsAnswers';

import { MEASURED_RETENTION_MIN, type RetentionKind } from './fsrsParameters';
import {
  countDueNow,
  getCalibration,
  getCardForecast,
  getLearningProfile,
  getReviewTime,
  getWritingForecast,
} from './stats';
import { getPracticeCounts } from './practiceLog';
import { getStudyDayCounts, getStudyDays } from './today';

/** Everything the phone's Stats page shows (docs/stats.md), read in one go. */
export interface StatsPageData {
  keeping: KeepingUpAnswer;
  calendar: CalendarGrid;
  forecast: ForecastBar[];
  /** Overdue or due today (in no forecast bar). */
  waiting: number;
  sticking: StickingRow[];
  /** Per kind with enough reviews, in the PC's order. */
  slips: SlipsView[];
  practice: PracticeView;
}

/** The reviews a kind needs before Stats speaks for it: the same 100 as measured retention and the PC. */
export const STATS_MIN = MEASURED_RETENTION_MIN;

export async function loadStatsPage(now: Date = new Date()): Promise<StatsPageData> {
  const today = localDateString(now);
  const sinceMonday = (now.getDay() + 6) % 7;
  const [y, m, d] = addLocalDays(now, -(sinceMonday + (CALENDAR_WEEKS - 1) * 7)).split('-').map(Number);
  const [counts, studyDays, cards, writing, writingTime, kanjiTime, wordTime, calibrations, practice, waiting] = await Promise.all([
    getStudyDayCounts(new Date(y, m - 1, d)),
    getStudyDays(),
    getCardForecast(FORECAST_DAYS, now),
    getWritingForecast(FORECAST_DAYS, now),
    getReviewTime('writing', 14, now),
    getReviewTime('kanji', 14, now),
    getReviewTime('word', 14, now),
    Promise.all(KINDS.map((kind) => getCalibration(kind, 90, now))),
    getPracticeCounts(PRACTICE_DAYS, now),
    countDueNow(now),
  ]);
  const calibration = Object.fromEntries(KINDS.map((kind, i) => [kind, calibrations[i]])) as Record<RetentionKind, Calibration>;
  const time = { writing: writingTime, kanji: kanjiTime, word: wordTime };
  const forecast = forecastBars(cards, writing, time);
  const keeping = keepingUpAnswer({
    reviewsByDay: counts,
    now,
    leftToday: 0,
    minutesToday: 0,
    streak: computeStreak(studyDays, today).days,
    forecast,
    forecastMinutes: forecast.every((day) => day.minutes !== null)
      ? forecast.map((day) => ({ date: day.date, minutes: day.minutes ?? 0 }))
      : null,
  });

  // The profiles replay the log, so only the kinds that will be shown are read.
  const enough = slipKinds(
    Object.fromEntries(KINDS.map((kind) => [kind, calibration[kind].counted])) as Record<RetentionKind, number>,
    STATS_MIN,
  );
  const profiles = await Promise.all(enough.map((kind) => getLearningProfile(kind, 90, now)));
  const slips = enough.flatMap((kind, i) => {
    const view = slipsView(kind, profiles[i], STATS_MIN);
    return view ? [view] : [];
  });

  return {
    keeping,
    calendar: calendarGrid(counts, now, CALENDAR_WEEKS),
    forecast,
    waiting,
    sticking: stickingRows(calibration, STATS_MIN),
    slips,
    practice: practiceView(practice),
  };
}
