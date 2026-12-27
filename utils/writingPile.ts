/**
 * Which due kanji a writing session serves, and whether new ones may come (docs/rules.md 5).
 *
 * A learner with forty forgotten kanji can't relearn them in a day, so only `relearnPerDay` may be forgotten a day.
 * While more kanji are late than that leaves room for, they are a pile: the ones most likely still remembered come
 * first (a pass costs no room, so the pile shrinks fastest), and the rest wait, unmarked.
 */

export interface DueWriting {
  /** Predicted recall now (0-1). */
  recall: number;
  /** In one of the lists reviews take first. */
  inList: boolean;
  /** Due before today: what a pile is made of (what is due today always comes). */
  late: boolean;
}

export interface WritingLimits {
  /** Forgotten kanji relearned a day (0: no limit). */
  relearnPerDay: number;
  /** Kanji (not new today) already failed in a graded review today. */
  forgottenToday: number;
  /** What the daily review limit leaves today (Infinity: no limit). */
  room: number;
  /** "Fewer new under a backlog": a pile then holds new kanji back. */
  newWhenBacklog: boolean;
}

export interface ChosenWriting<T> {
  /** What the session serves, in order. */
  due: T[];
  /** How many more kanji may be forgotten today; null: no limit. */
  forgetsLeft: number | null;
  /** False while a pile (or a used-up day) holds new kanji back. */
  newAllowed: boolean;
}

/** The lists' kanji first, keeping the order within (a stable sort). */
const listsLead = <T extends DueWriting>(rows: T[]): T[] => rows.sort((a, b) => Number(b.inList) - Number(a.inList));

/** `rows`: everything due, in the order that settles ties. */
export function chooseWritingDue<T extends DueWriting>(rows: readonly T[], limits: WritingLimits): ChosenWriting<T> {
  const { relearnPerDay, forgottenToday, room, newWhenBacklog } = limits;
  const slots = relearnPerDay > 0 ? Math.max(0, relearnPerDay - forgottenToday) : null;
  if (slots === 0) return { due: [], forgetsLeft: 0, newAllowed: false };
  if (slots === null || rows.filter((row) => row.late).length <= slots) {
    // The review limit takes the ones most likely forgotten; the lists lead among those, so they never starve the rest.
    const weakest = [...rows].sort((a, b) => a.recall - b.recall);
    return { due: listsLead(weakest.slice(0, room)), forgetsLeft: slots, newAllowed: true };
  }
  // A pile: chosen by recall alone (lists only lead among the chosen), today's before the late ones.
  const strongest = [...rows].sort((a, b) => b.recall - a.recall);
  const onTime = strongest.filter((row) => !row.late).slice(0, room);
  const late = strongest.filter((row) => row.late).slice(0, Math.min(slots, room - onTime.length));
  return { due: [...listsLead(onTime), ...listsLead(late)], forgetsLeft: slots, newAllowed: !newWhenBacklog };
}
