/** The leg a study day set Tama off on: the Nth study day (1-based) walked to station N. Null if it hasn't happened. */
export function reachedOn(studyDays: string[], station: number): string | null {
  return station >= 1 ? (studyDays[station - 1] ?? null) : null;
}
