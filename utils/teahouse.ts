/**
 * Tama's teahouse (docs/daily-games.md 6): on a day with a daily puzzle solved, Tama stops at the teahouse of the
 * station it is at that day (where the journey stands before the day's study), and the station's 名物 sits on a tray
 * by the basket. The first tea at a station earns its treat in the stamp book; another at a station Tama hasn't left
 * (no study since) is おかわり, a second helping, with nothing new. Derived from the solved days and the study days,
 * never stored. Pure, shared with Onigi Reader.
 */
import type { DailyResult } from '@/types/daily';

import { playedOn } from './daily/schedule';
import { legsWalked } from './journey';
import { treatAt, type Treat } from './meibutsu';
import { placeAt, type RoadId } from './roads';

export interface TeaVisit {
  /** Local date YYYY-MM-DD. */
  day: string;
  /** Legs walked before that day: where Tama is. */
  leg: number;
  road: RoadId;
  station: number;
  treat: Treat;
  /** おかわり: Tama already had tea at this station (it hasn't moved on since). */
  refill: boolean;
}

/**
 * The local days with at least one daily solved (any game, any level), in order: the day it was played, not the
 * puzzle's day (a puzzle can wait, docs/daily-games.md 7).
 */
export function solvedDays(results: readonly Pick<DailyResult, 'solved' | 'finishedAt' | 'updatedAt'>[]): string[] {
  return [...new Set(results.filter((r) => r.solved).map(playedOn))].sort();
}

/** How many of the sorted, distinct `studyDays` come before `day`. */
function countBefore(studyDays: readonly string[], day: string): number {
  let lo = 0;
  let hi = studyDays.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (studyDays[mid] < day) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Every teahouse visit, oldest first: one per day with a daily solved. `studyDates` are the local days with any review
 * (as for the journey and the streak), in any order.
 */
export function teaVisits(days: readonly string[], studyDates: readonly string[]): TeaVisit[] {
  const study = [...new Set(studyDates)].sort();
  const seen = new Set<number>();
  return [...new Set(days)].sort().map((day) => {
    const leg = legsWalked(countBefore(study, day));
    const place = placeAt(leg);
    const refill = seen.has(place.leg);
    seen.add(place.leg);
    return {
      day,
      leg: place.leg,
      road: place.road.id,
      station: place.station.index,
      treat: treatAt(place.road.id, place.station.index),
      refill,
    };
  });
}

/** The tray beside Tama's basket on `day`, or null when no daily was solved that day. */
export function trayOn(visits: readonly TeaVisit[], day: string): TeaVisit | null {
  return visits.find((v) => v.day === day) ?? null;
}

export interface BookTreat {
  road: RoadId;
  station: number;
  leg: number;
  treat: Treat;
  /** The day of the first tea there: when the treat was earned. */
  firstDay: string;
  /** Teas there, the first included (more than one: おかわり). */
  teas: number;
}

/** The treats for the stamp book: one per station where Tama had tea, in journey order. */
export function teaBook(visits: readonly TeaVisit[]): BookTreat[] {
  const byLeg = new Map<number, BookTreat>();
  for (const v of visits) {
    const entry = byLeg.get(v.leg);
    if (entry) entry.teas += 1;
    else byLeg.set(v.leg, { road: v.road, station: v.station, leg: v.leg, treat: v.treat, firstDay: v.day, teas: 1 });
  }
  return [...byLeg.values()].sort((a, b) => a.leg - b.leg);
}

/** The legs (stations) where Tama had tea, for the teahouse mark on the journey map. */
export function teaLegs(visits: readonly TeaVisit[]): Set<number> {
  return new Set(visits.map((v) => v.leg));
}

/** One line for the tray: "Tama stopped at 鞠子 for とろろ汁" or, the second time, "おかわり at 鞠子: とろろ汁 again". */
export function trayLine(visit: TeaVisit): string {
  const name = placeAt(visit.leg).station.name;
  return visit.refill ? `おかわり at ${name}: ${visit.treat.name} again` : `Tama stopped at ${name} for ${visit.treat.name}`;
}
