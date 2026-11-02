/**
 * How counted reviews went, grouped in ways that show where studying works and where it doesn't: by how stable the
 * memory was, by what the review before it was like, by a property of the item. Pure; services/db/stats.ts makes the
 * outcomes by replaying the log.
 */
export interface ReviewOutcome {
  /** The kanji or word id the review belongs to. */
  item: number;
  /** The chance the schedule gave of recalling, and whether it was remembered. */
  predicted: number;
  remembered: boolean;
  /** The item's stability (days) just before the review. */
  stability: number;
  /** Writing only: the review before this one needed the outline or replay. */
  previousHint: boolean;
  /** Flashcards: the style the card was asked in (read, listen, produce, context); null before it was logged. */
  style: string | null;
}

export interface OutcomeGroup {
  label: string;
  count: number;
  /** Share remembered, 0-1. */
  rate: number;
}

/** A group is shown once this many reviews are in it. */
export const GROUP_MIN = 20;

/** Memory bands by stability, as the learner would call them. */
export const MATURITY_BANDS: readonly { label: string; from: number; to: number }[] = [
  { label: 'Under a week', from: 0, to: 7 },
  { label: '1–3 weeks', from: 7, to: 21 },
  { label: '3 weeks–3 months', from: 21, to: 90 },
  { label: 'Over 3 months', from: 90, to: Infinity },
];

function rateOf(outcomes: readonly ReviewOutcome[]): { count: number; rate: number } {
  const remembered = outcomes.filter((o) => o.remembered).length;
  return { count: outcomes.length, rate: outcomes.length ? remembered / outcomes.length : 0 };
}

/** How often reviews were remembered at each memory stability: young memories should slip more than old ones. */
export function byMaturity(outcomes: readonly ReviewOutcome[]): OutcomeGroup[] {
  return MATURITY_BANDS.map((band) => ({
    label: band.label,
    ...rateOf(outcomes.filter((o) => o.stability >= band.from && o.stability < band.to)),
  }));
}

/**
 * Whether needing the outline or replay last time matters: how a review went after one that needed it, and after
 * one that didn't. Each side has to hold `GROUP_MIN` reviews, else null.
 */
export function hintEffect(
  outcomes: readonly ReviewOutcome[],
): { after: OutcomeGroup; without: OutcomeGroup } | null {
  const after = { label: 'After a review with the outline', ...rateOf(outcomes.filter((o) => o.previousHint)) };
  const without = { label: 'After a review without it', ...rateOf(outcomes.filter((o) => !o.previousHint)) };
  return after.count >= GROUP_MIN && without.count >= GROUP_MIN ? { after, without } : null;
}

/** Outcomes grouped by `label(item)` (null leaves an item out), the groups with enough reviews, in the order given. */
export function groupOutcomes(
  outcomes: readonly ReviewOutcome[],
  label: (item: number) => string | null,
  order: readonly string[],
): OutcomeGroup[] {
  return groupOutcomesBy(outcomes, (outcome) => label(outcome.item), order);
}

/** The same for a label that depends on the review itself (its card style). */
export function groupOutcomesBy(
  outcomes: readonly ReviewOutcome[],
  label: (outcome: ReviewOutcome) => string | null,
  order: readonly string[],
): OutcomeGroup[] {
  const groups = new Map<string, ReviewOutcome[]>();
  for (const outcome of outcomes) {
    const name = label(outcome);
    if (name !== null) groups.set(name, [...(groups.get(name) ?? []), outcome]);
  }
  const position = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);
  return [...groups.entries()]
    .map(([name, list]) => ({ label: name, ...rateOf(list) }))
    .filter((g) => g.count >= GROUP_MIN)
    .sort((a, b) => position(a.label) - position(b.label) || a.label.localeCompare(b.label));
}

/** Groups remembered clearly less often than reviews overall (by `gap`, 8 points by default): where to put effort. */
export function weakest(groups: readonly OutcomeGroup[], overall: number, gap = 0.08): OutcomeGroup[] {
  return groups.filter((g) => overall - g.rate >= gap).sort((a, b) => a.rate - b.rate);
}

export { rateOf as outcomeRate };
