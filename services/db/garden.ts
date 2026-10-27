import { addLocalDays, localDateString } from '@/services/srs/dates';
import { WRITING_DUE_DATE_SQL } from '@/services/srs/writingSchedule';
import { TROUBLE_MAX_BOX, TROUBLE_MIN_MISSES, type LeitnerBox } from '@/types/kanji';
import type { Plant } from '@/utils/garden';
import { legsWalked, type JourneyFacts } from '@/utils/journey';

import { getDatabase } from './connection';
import { MISSED_REVIEW_SQL } from './queries';
import { getUiSettings, updateUiSettings } from './settings';
import { getTodayPlan, type TodayPlan } from './today';

export interface GardenData {
  /** Local date YYYY-MM-DD the garden was read for. */
  today: string;
  /** Every started kanji, by kanji id. */
  plants: Plant[];
  /** Today's new kanji still waiting to be planted. */
  seeds: number;
  journey: JourneyFacts;
  /** Today's set, which waters the garden (the Dashboard's Study). */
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
        WHERE date(reviewed_at, 'localtime') < ?`,
      today,
    ),
    db.getAllAsync<{ day: string }>(
      `SELECT DISTINCT date(reviewed_at, 'localtime') AS day FROM review_log
        WHERE date(reviewed_at, 'localtime') >= ?`,
      yesterday,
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

/**
 * The garden and Tama's journey (docs/garden.md), all derived: plants from writing_progress (thirsty while the
 * writing review is due, tricky as on the Tricky kanji list), the journey from the days in review_log.
 */
export async function getGarden(now: Date = new Date()): Promise<GardenData> {
  const db = getDatabase();
  const today = localDateString(now);
  const [plan, rows] = await Promise.all([
    getTodayPlan(now),
    db.getAllAsync<{
      id: number;
      literal: string;
      jlpt: number | null;
      box: number;
      thirsty: number;
      misses: number | null;
      watered: string | null;
    }>(
      `SELECT k.id, k.literal, k.jlpt, wp.box,
              ${WRITING_DUE_DATE_SQL} <= ? AS thirsty,
              m.misses,
              COALESCE(wp.last_review, wp.updated_at) AS watered
         FROM writing_progress wp
         JOIN kanji k ON k.id = wp.kanji_id
         LEFT JOIN (SELECT kanji_id, COUNT(*) AS misses FROM review_log
                     WHERE kanji_id IS NOT NULL AND ${MISSED_REVIEW_SQL}
                     GROUP BY kanji_id) m ON m.kanji_id = k.id
        ORDER BY k.id`,
      today,
    ),
  ]);
  const journey = await getJourneyFacts(now, plan);
  return {
    today,
    plants: rows.map((row) => ({
      kanjiId: row.id,
      literal: row.literal,
      jlpt: row.jlpt,
      box: row.box as LeitnerBox,
      thirsty: row.thirsty === 1,
      tricky: (row.misses ?? 0) >= TROUBLE_MIN_MISSES && row.box <= TROUBLE_MAX_BOX,
      lastReview: row.watered,
    })),
    seeds: plan.writing.fresh,
    journey,
    plan,
  };
}

/** The learner opened the postcard from `leg`: once the newest one is seen, Tama goes back to napping. */
export async function markPostcardSeen(leg: number): Promise<boolean> {
  const { postcardSeenLeg } = await getUiSettings();
  if (leg <= postcardSeenLeg) return false;
  await updateUiSettings({ postcardSeenLeg: leg });
  return true;
}
