/** The leg a study day set Tama off on: the Nth study day (1-based) walked to station N. Null if it hasn't happened. */
export function reachedOn(studyDays: string[], station: number): string | null {
  return station >= 1 ? (studyDays[station - 1] ?? null) : null;
}

/** "14 October": a study day for a caption. */
export const dayLabel = (day: string | null) => (day ? new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : null);
