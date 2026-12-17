/**
 * @jest-environment node
 *
 * The grouping of scripts/breakdownDiff.js (npm run breakdown:diff): two small hand-made snapshots, one change per group.
 */
const { diffSnapshots, diffLine } = require('../breakdownDiff');

const word = (t, id, r, s = '') => ({ t, k: 'word', id, w: t, r, s });
const gram = (t, g = t) => ({ t, k: 'grammar', g });
const unk = (t) => ({ t, k: 'unknown' });
const snap = (...lines) => ({ format: 1, variants: { base: lines.map((pieces) => ({ ja: pieces.map((p) => p.t).join(''), pieces })) } });

describe('diffLine groups', () => {
  it('an identical line has no changes', () => {
    expect(diffLine([word('猫', 1, 'ねこ'), gram('は')], [word('猫', 1, 'ねこ'), gram('は')])).toEqual([]);
  });
  it('another word at the same span, same reading: word chosen differently', () => {
    expect(diffLine([word('来る', 1, 'くる')], [word('来る', 2, 'くる')]).map((c) => c.group)).toEqual(['word']);
  });
  it('another reading: reading differently', () => {
    expect(diffLine([word('生', 1, 'せい')], [word('生', 2, 'なま')]).map((c) => c.group)).toEqual(['reading']);
  });
  it('same word, other inflection steps: inflection read differently', () => {
    expect(diffLine([word('食べた', 1, 'たべる', 'Past')], [word('食べた', 1, 'たべる', 'Past>Polite')]).map((c) => c.group)).toEqual(['inflection']);
  });
  it('another segmentation of the same text: split differently', () => {
    const changes = diffLine([word('宿題', 1, 'しゅくだい'), gram('は')], [word('宿', 2, 'しゅく'), word('題は', 3, 'だいは')]);
    expect(changes.map((c) => c.group)).toEqual(['split']);
    expect(changes[0].before).toHaveLength(2);
    expect(changes[0].after).toHaveLength(2);
  });
  it('a word that became unknown or known', () => {
    expect(diffLine([word('オカン', 1, 'おかん')], [unk('オカン')]).map((c) => c.group)).toEqual(['unread']);
    expect(diffLine([unk('オカン')], [word('オカン', 1, 'おかん')]).map((c) => c.group)).toEqual(['read']);
  });
  it('a missing reading on one side (older dumps) is not a change', () => {
    expect(diffLine([{ t: '猫', k: 'word', id: 1, s: '' }], [word('猫', 1, 'ねこ')])).toEqual([]);
  });
});

describe('diffSnapshots', () => {
  const before = snap(
    [word('猫', 1, 'ねこ'), gram('は')],
    [word('生', 1, 'せい'), gram('が')],
    [word('食べた', 5, 'たべる', 'Past')],
    [word('オカン', 7, 'おかん'), gram('が')],
  );
  const after = snap(
    [word('猫', 1, 'ねこ'), gram('は')],
    [word('生', 2, 'なま'), gram('が')],
    [word('食べた', 5, 'たべる', 'Past>Polite')],
    [unk('オカン'), gram('が')],
  );

  it('counts changed lines and each group', () => {
    const { variants } = diffSnapshots(before, after);
    expect(variants).toHaveLength(1);
    expect(variants[0]).toMatchObject({ lines: 4, changedLines: 3, counts: { word: 0, reading: 1, inflection: 1, split: 0, unread: 1, read: 0 } });
    expect(variants[0].samples.map((s) => s.ja)).toEqual(['生が', '食べた', 'オカンが']);
  });
  it('a snapshot against itself changes nothing', () => {
    expect(diffSnapshots(before, before).variants[0]).toMatchObject({ changedLines: 0, samples: [] });
  });
  it('reads the older array-of-strings dumps', () => {
    const old = ['猫|word|1: は|grammar|は', '犬|word|2:'];
    expect(diffSnapshots(old, old).variants[0].lines).toBe(2);
  });
  it('rejects malformed input and different samples', () => {
    expect(() => diffSnapshots({}, before)).toThrow(/not a breakdown snapshot/);
    expect(() => diffSnapshots(before, snap([word('猫', 1, 'ねこ')]))).toThrow(/different samples/);
    expect(() => diffSnapshots({ variants: { base: [{ ja: 1 }] } }, { variants: { base: [{ ja: 1 }] } })).toThrow(/malformed/);
  });
});
