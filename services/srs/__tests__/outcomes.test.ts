import { byMaturity, GROUP_MIN, groupOutcomes, groupOutcomesBy, hintEffect, weakest, type ReviewOutcome } from '../outcomes';

const outcome = (item: number, remembered: boolean, stability = 5, previousHint = false, style: string | null = null): ReviewOutcome => ({
  item,
  predicted: 0.9,
  remembered,
  stability,
  previousHint,
  style,
});
const many = (count: number, remembered: number, make: (r: boolean) => ReviewOutcome) =>
  Array.from({ length: count }, (_, i) => make(i < remembered));

describe('byMaturity', () => {
  it('puts each review in the band of its memory and gives each band its rate', () => {
    const bands = byMaturity([outcome(1, true, 3), outcome(1, false, 3), outcome(2, true, 10), outcome(3, true, 40), outcome(4, true, 400)]);
    expect(bands.map((b) => [b.label, b.count, b.rate])).toEqual([
      ['Under a week', 2, 0.5],
      ['1–3 weeks', 1, 1],
      ['3 weeks–3 months', 1, 1],
      ['Over 3 months', 1, 1],
    ]);
  });

  it('is empty-safe', () => {
    expect(byMaturity([]).every((b) => b.count === 0 && b.rate === 0)).toBe(true);
  });
});

describe('hintEffect', () => {
  it('compares reviews after the outline with those after none, once both are big enough', () => {
    const after = many(GROUP_MIN, 10, (r) => outcome(1, r, 5, true));
    const without = many(GROUP_MIN, 18, (r) => outcome(2, r, 5, false));
    const effect = hintEffect([...after, ...without])!;
    expect(effect.after.rate).toBe(0.5);
    expect(effect.without.rate).toBe(0.9);
    expect(hintEffect([...after, ...without.slice(1)])).toBeNull();
  });
});

describe('groupOutcomes and weakest', () => {
  const label = (item: number) => (item === 3 ? null : item === 1 ? 'N5' : 'N1');
  const outcomes = [
    ...many(GROUP_MIN, GROUP_MIN, (r) => outcome(1, r)),
    ...many(GROUP_MIN, 12, (r) => outcome(2, r)),
    ...many(5, 0, (r) => outcome(3, r)),
  ];

  it('groups in the order given, drops items without a label and small groups', () => {
    const groups = groupOutcomes(outcomes, label, ['N5', 'N4', 'N3', 'N2', 'N1']);
    expect(groups.map((g) => [g.label, g.count, g.rate])).toEqual([
      ['N5', GROUP_MIN, 1],
      ['N1', GROUP_MIN, 0.6],
    ]);
  });

  it('names the groups remembered clearly less often than overall', () => {
    const groups = groupOutcomes(outcomes, label, ['N5', 'N1']);
    expect(weakest(groups, 0.8).map((g) => g.label)).toEqual(['N1']);
    expect(weakest(groups, 0.65)).toEqual([]);
  });
});

describe('groupOutcomesBy', () => {
  it('groups by something about the review itself and leaves out reviews without it', () => {
    const outcomes = [
      ...many(GROUP_MIN, GROUP_MIN, (r) => outcome(1, r, 5, false, 'read')),
      ...many(GROUP_MIN, 10, (r) => outcome(1, r, 5, false, 'listen')),
      ...many(30, 0, (r) => outcome(1, r, 5, false, null)),
    ];
    const groups = groupOutcomesBy(outcomes, (o) => o.style, ['read', 'listen']);
    expect(groups.map((g) => [g.label, g.count, g.rate])).toEqual([
      ['read', GROUP_MIN, 1],
      ['listen', GROUP_MIN, 0.5],
    ]);
  });
});
