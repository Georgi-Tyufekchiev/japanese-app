import { addLocalDays, localDateString, localDayBounds } from '@/services/srs/dates';
import { legsWalked, type JourneyFacts } from '@/utils/journey';

import { getDatabase } from './connection';
import { getUiSettings, updateUiSettings } from './settings';
import { getTodayPlan, type TodayPlan } from './today';

export interface JourneyData {
  /** Local date YYYY-MM-DD the journey was read for. */
  today: string;
  journey: JourneyFacts;
  /** Today's set (the Today tab's Study). */
  plan: TodayPlan;
}

/** Tama's journey on `now`'s date: study days from review_log, what's left from today's plan. */
export async function getJourneyFacts(now: Date, plan: TodayPlan): Promise<JourneyFacts> {
  const db = getDatabase();
  const today = localDateString(now);
  const yesterday = addLocalDays(now, -1);
  const [before, recent, ui] = await Promise.all([
    db.getFirstAsync<{ days: number }>(
      `SELECT COUNT(DISTINCT date(reviewed_at, 'localtime')) AS days FROM review_log
        WHERE reviewed_at < ?`,
      localDayBounds(today).start,
    ),
    db.getAllAsync<{ day: string }>(
      `SELECT DISTINCT date(reviewed_at, 'localtime') AS day FROM review_log
        WHERE reviewed_at >= ?`,
      localDayBounds(yesterday).start,
    ),
    getUiSettings(),
  ]);
  const days = new Set(recent.map((r) => r.day));
  const studyDaysBefore = before?.days ?? 0;
  const left = (counts: { due: number; fresh: number }) => counts.due + counts.fresh;
  return {
    studyDaysBefore,
    studiedYesterday: days.has(yesterday),
    studiedToday: days.has(today),
    postcardSeen: legsWalked(studyDaysBefore) > 0 && ui.postcardSeenLeg >= legsWalked(studyDaysBefore),
    leftToday: left(plan.writing) + left(plan.flashcards) + left(plan.myWords),
  };
}

/** Tama's journey and today's set (docs/journey.md), all derived from review_log and the date. */
export async function getJourney(now: Date = new Date()): Promise<JourneyData> {
  const plan = await getTodayPlan(now);
  return { today: localDateString(now), journey: await getJourneyFacts(now, plan), plan };
}

/** The learner opened the postcard from `leg`: once the newest one is seen, Tama goes back to napping. */
export async function markPostcardSeen(leg: number): Promise<boolean> {
  const { postcardSeenLeg } = await getUiSettings();
  if (leg <= postcardSeenLeg) return false;
  await updateUiSettings({ postcardSeenLeg: leg });
  return true;
}
