/**
 * New items are introduced before they are tested: a never-seen kanji or word first gets an introduction
 * step (shown in full, not graded, not logged), and its first real test comes INTRO_GAP steps later, from
 * memory. That test is the item's first review. Used by the writing session and the flashcard session.
 */
export const INTRO_GAP = 3;

export interface Step<T> {
  item: T;
  /** An introduction (show everything, "Got it") rather than a test. */
  intro: boolean;
}

/**
 * The session's steps for `items`: each item for which `isNew` holds gets an introduction where it would
 * have been, and its test INTRO_GAP steps later (or at the end, in order, when the session is shorter).
 */
export function withIntroductions<T>(items: readonly T[], isNew: (item: T) => boolean, gap = INTRO_GAP): Step<T>[] {
  const steps: Step<T>[] = [];
  const waiting: { item: T; after: number }[] = [];
  const push = (step: Step<T>) => {
    steps.push(step);
    for (const w of waiting) w.after -= 1;
    // Tests whose wait is over come next, oldest first.
    while (waiting.length > 0 && waiting[0].after <= 0) {
      const due = waiting.shift()!;
      push({ item: due.item, intro: false });
    }
  };
  for (const item of items) {
    if (isNew(item)) {
      waiting.push({ item, after: gap + 1 });
      push({ item, intro: true });
    } else {
      push({ item, intro: false });
    }
  }
  for (const w of waiting) steps.push({ item: w.item, intro: false });
  return steps;
}

export interface SessionProgress {
  /** The header's number: cards rated at least once, plus one (an introduction and its test share it). */
  position: number;
  /** Distinct cards in the round (an Again repeat adds a step, never a card). */
  total: number;
  /** The step is a card coming back after Again: the header says "Again" in place of a number. */
  again: boolean;
}

/**
 * Where a session stands, counted in cards (as the Review tab counts them) rather than steps. `keys` is each
 * step's card key in order (an introduction and its test share one), `rated` the keys rated at least once.
 */
export function sessionProgress(keys: readonly string[], index: number, rated: ReadonlySet<string>): SessionProgress {
  const cards = new Set(keys);
  let done = 0;
  for (const key of rated) if (cards.has(key)) done += 1;
  const key = keys[index];
  return { position: Math.min(done + 1, cards.size), total: cards.size, again: key !== undefined && rated.has(key) };
}
