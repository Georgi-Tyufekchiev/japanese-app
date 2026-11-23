import { addLocalDays, localDateString } from '@/services/srs/dates';
import { legsWalked, type JourneyFacts } from '@/utils/journey';

import { getUiSettings, updateUiSettings } from './settings';
import { getStudyDays, getTodayPlanWithStudyDays, type TodayPlan } from './today';

export interface JourneyData {
  /** Local date YYYY-MM-DD the journey was read for. */
  today: string;
  journey: JourneyFacts;
  /** Today's set (the Today tab's Study). */
  plan: TodayPlan;
}

/**
 * Tama's journey on `now`'s date: study days from the review and practice logs, what's left from today's plan.
 * `studyDays` are the days with a review or a practice answer (`getStudyDays`); a caller that built the plan with `getTodayPlanWithStudyDays` passes the ones it has,
 * otherwise they are read here.
 */
export async function getJourneyFacts(now: Date, plan: TodayPlan, studyDays?: string[]): Promise<JourneyFacts> {
  const today = localDateString(now);
  const yesterday = addLocalDays(now, -1);
  const [days, ui] = await Promise.all([studyDays ?? getStudyDays(), getUiSettings()]);
  const studyDaysBefore = days.filter((day) => day < today).length;
  const left = (counts: { due: number; fresh: number }) => counts.due + counts.fresh;
  return {
    studyDaysBefore,
    studiedYesterday: days.includes(yesterday),
    studiedToday: days.includes(today),
    postcardSeen: legsWalked(studyDaysBefore) > 0 && ui.postcardSeenLeg >= legsWalked(studyDaysBefore),
    leftToday: left(plan.writing) + left(plan.flashcards) + left(plan.myWords),
  };
}

/** Tama's journey and today's set (docs/journey.md), all derived from the review and practice logs and the date. */
export async function getJourney(now: Date = new Date()): Promise<JourneyData> {
  const { plan, studyDays } = await getTodayPlanWithStudyDays(now);
  return { today: localDateString(now), journey: await getJourneyFacts(now, plan, studyDays), plan };
}

/** The learner opened the postcard from `leg`: once the newest one is seen, Tama goes back to napping. */
export async function markPostcardSeen(leg: number): Promise<boolean> {
  const { postcardSeenLeg } = await getUiSettings();
  if (leg <= postcardSeenLeg) return false;
  await updateUiSettings({ postcardSeenLeg: leg });
  return true;
}
