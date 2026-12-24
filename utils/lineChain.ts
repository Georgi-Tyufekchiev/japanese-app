/**
 * How the phrases of a line hang together, as lines beside them (docs/songs.md 11.10): each phrase runs down into the one it
 * belongs to, and the sentence lands on its verb. Phrases that go to the same one share a line; a pair inside another
 * pair gets the line nearer to the words. Pure.
 */
export interface ChainCell {
  /** The line comes from the row above, goes on to the row below. */
  up: boolean;
  down: boolean;
  /** This row's phrase starts out here, or is what the others lead into. */
  from: boolean;
  into: boolean;
}

/** More lines than this beside each other say nothing: the longest pairs are left out. */
export const MAX_LANES = 2;

/** For each row its cells, the one nearest to the words first. `targets`: the later row each row belongs to, or null. */
export function chainOf(targets: readonly (number | null)[]): ChainCell[][] {
  const groups = new Map<number, number[]>();
  targets.forEach((to, from) => {
    if (to !== null && to > from && to < targets.length) groups.set(to, [...(groups.get(to) ?? []), from]);
  });
  const spans = [...groups].map(([to, froms]) => ({ to, froms, start: froms[0] })).sort((a, b) => a.to - a.start - (b.to - b.start) || a.to - b.to);
  const lanes: (typeof spans)[] = [];
  for (const span of spans) {
    const lane = lanes.findIndex((others) => others.every((o) => span.to <= o.start || o.to <= span.start));
    if (lane >= 0) lanes[lane].push(span);
    else if (lanes.length < MAX_LANES) lanes.push([span]);
  }
  return targets.map((_, row) =>
    lanes.map((lane) => ({
      up: lane.some((s) => s.start < row && row <= s.to),
      down: lane.some((s) => s.start <= row && row < s.to),
      from: lane.some((s) => s.froms.includes(row)),
      into: lane.some((s) => s.to === row),
    })),
  );
}
