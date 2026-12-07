import { diagramFor } from '@/utils/grammarDiagrams';
import { getPattern } from '@/utils/grammarPatterns';
import { REFRESHERS } from '@/utils/grammarRefreshers';
import {
  comparesPatterns,
  isMarked,
  labelSlots,
  markCentre,
  TIMELINE_DIAGRAM_TEXTS,
  TIMELINE_DIAGRAMS,
  timelineById,
  TIMELINES,
  timelineSummary,
  type Timeline,
  type TimelineMark,
} from '@/utils/diagrams/timeline';

const get = (id: string): Timeline => {
  const timeline = timelineById(id);
  if (!timeline) throw new Error(`no timeline ${id}`);
  return timeline;
};

/** Everything the pattern and its refresher say, where a diagram's label must come from (no new grammar claims). */
const sources = (patternId: string): string[] => {
  const pattern = getPattern(patternId);
  const refresher = REFRESHERS[patternId];
  if (!pattern || !refresher) throw new Error(`no pattern or refresher ${patternId}`);
  return [pattern.meaning, pattern.formation, pattern.note, pattern.example.ja, ...refresher.points, ...(refresher.notes ?? [])];
};
const sourced = (text: string, patternIds: readonly string[], ignoreCase = false) =>
  patternIds.flatMap(sources).some((source) => (ignoreCase ? source.toLowerCase().includes(text.toLowerCase()) : source.includes(text)));

/** A track's labelled marks as [label, meaning], left to right. */
const labels = (timeline: Timeline, track: number) =>
  [...timeline.tracks[track].marks]
    .filter((mark) => mark.label)
    .sort((a, b) => markCentre(a) - markCentre(b))
    .map((mark) => [mark.label?.text, mark.label?.meaning]);

const span = (mark: TimelineMark) => (mark.kind === 'point' ? [mark.at, mark.at] : [mark.from, mark.to]);

describe('time-line diagrams', () => {
  it('are the five drawn, each its own diagram of kind timeline, for real patterns', () => {
    expect(TIMELINE_DIAGRAMS.map((d) => [d.id, d.patternIds])).toEqual([
      ['tokoro', ['tokoro']],
      ['order', ['mae-ni', 'ato-de', 'te-kara']],
      ['nagara', ['nagara']],
      ['te-iru', ['te-iru']],
      ['mou-mada', ['mou-mada']],
    ]);
    for (const d of TIMELINE_DIAGRAMS) {
      expect(d.kind).toBe('timeline');
      expect(d.title.split(' ').length).toBeLessThanOrEqual(3);
      for (const id of d.patternIds) {
        expect(getPattern(id)).toBeDefined();
        expect(diagramFor(id)?.id).toBe(d.id);
      }
    }
  });

  it('marks a part of every pattern it draws when that pattern is shown, and only that pattern’s', () => {
    for (const timeline of TIMELINES) {
      for (const id of new Set(timeline.tracks.map((t) => t.patternId))) {
        const marked = timeline.tracks.flatMap((track) => track.marks.filter((mark) => isMarked(track, mark, id)).map(() => track.patternId));
        expect([id, marked.length > 0]).toEqual([id, true]);
        expect(marked.every((owner) => owner === id)).toBe(true);
      }
    }
  });

  it('keeps every position on the line', () => {
    for (const timeline of TIMELINES) {
      if (timeline.now !== undefined) expect(timeline.now > 0 && timeline.now < 1).toBe(true);
      for (const mark of timeline.tracks.flatMap((t) => t.marks)) {
        const [from, to] = span(mark);
        expect([timeline.id, from >= 0 && from <= to && to <= 1]).toEqual([timeline.id, true]);
      }
    }
  });

  it('restates only what the patterns and their refreshers say, Japanese cut from them as written', () => {
    for (const timeline of TIMELINES) {
      const ids = timeline.tracks.map((t) => t.patternId);
      if (timeline.note) expect([timeline.note, sourced(timeline.note, ids, true)]).toEqual([timeline.note, true]);
      for (const track of timeline.tracks) {
        if (track.caption) expect([track.caption, sourced(track.caption, [track.patternId])]).toEqual([track.caption, true]);
        for (const mark of track.marks) {
          if (!mark.label) continue;
          expect([mark.label.text, sourced(mark.label.text, [track.patternId])]).toEqual([mark.label.text, true]);
          if (mark.label.meaning) expect([mark.label.meaning, sourced(mark.label.meaning, [track.patternId], true)]).toEqual([mark.label.meaning, true]);
        }
      }
    }
  });

  it('lists every label for the furigana check', () => {
    const texts = TIMELINE_DIAGRAM_TEXTS.map((t) => t.text);
    for (const timeline of TIMELINES) {
      for (const track of timeline.tracks) {
        if (track.caption) expect(texts).toContain(track.caption);
        for (const mark of track.marks) if (mark.label) expect(texts).toContain(mark.label.text);
      }
    }
    expect(texts).toContain('寝[ね]る前[まえ]に');
  });

  it('draws ところ as about to before the action, in the middle of on it, just did after it', () => {
    const tokoro = get('tokoro');
    const marks = tokoro.tracks[0].marks;
    const action = marks.find((m) => m.kind === 'span' && !m.label);
    expect(action).toBeDefined();
    const [from, to] = span(action as TimelineMark);
    const at = (meaning: string) => markCentre(marks.find((m) => m.label?.meaning === meaning) as TimelineMark);
    expect(at('About to')).toBeLessThan(from);
    expect(at('In the middle of') > from && at('In the middle of') < to).toBe(true);
    expect(at('Just did')).toBeGreaterThan(to);
    expect(labels(tokoro, 0).map(([text]) => text)).toEqual(['出[で]かけるところ', '食[た]べているところ', '帰[かえ]ったところ']);
  });

  it('puts 前に on the later action, 後で and てから on the earlier, each pair one after the other', () => {
    const order = get('order');
    expect(order.tracks.map((t) => t.patternId)).toEqual(['mae-ni', 'ato-de', 'te-kara']);
    expect(comparesPatterns(order)).toBe(true);
    expect(order.tracks.map((_, i) => labels(order, i).map(([text]) => text))).toEqual([
      ['読[よ]んだ', '寝[ね]る前[まえ]に'],
      ['仕事[しごと]が終[お]わった後[あと]で', '行[い]く'],
      ['手[て]を洗[あら]ってから', '食[た]べる'],
    ]);
    for (const track of order.tracks) {
      const [first, second] = [...track.marks].sort((a, b) => markCentre(a) - markCentre(b));
      expect(span(first)[1]).toBeLessThan(span(second)[0]);
      const key = track.marks.filter((m) => m.key);
      expect(key).toHaveLength(1);
      expect(key[0]).toBe(track.patternId === 'mae-ni' ? second : first);
    }
  });

  it('draws ながら as two actions at once on two lanes, the main action under it', () => {
    const marks = get('nagara').tracks[0].marks;
    expect(marks.map((m) => (m.kind === 'span' ? [m.lane, m.from, m.to, m.label?.meaning, m.key ?? false] : null))).toEqual([
      [0, 0.1, 0.9, undefined, true],
      [1, 0.1, 0.9, 'Main action', false],
    ]);
  });

  it('draws ている in progress around now, a state from a change through now, and a habit as ticks through now', () => {
    const teIru = get('te-iru');
    const now = teIru.now as number;
    const [progress, state, habit] = teIru.tracks.map((t) => t.marks);
    expect(progress.map((m) => [m.kind, span(m)[0] < now && span(m)[1] > now])).toEqual([['span', true]]);
    expect(state.map((m) => m.kind)).toEqual(['point', 'span']);
    expect(span(state[0])[0]).toBe(span(state[1])[0]);
    expect(span(state[0])[0] < now && span(state[1])[1] > now).toBe(true);
    expect(habit.map((m) => [m.kind, span(m)[0] < now && span(m)[1] > now])).toEqual([['ticks', true]]);
  });

  it('draws もう done before now, まだ〜ていません not done by now, まだ alone running through now', () => {
    const mouMada = get('mou-mada');
    const now = mouMada.now as number;
    const [already, notYet, still] = mouMada.tracks.map((t) => t.marks[0]);
    expect([already.label?.meaning, already.kind, span(already)[1] < now]).toEqual(['Already', 'span', true]);
    expect([notYet.label?.meaning, notYet.kind === 'point' && notYet.hollow, span(notYet)[0] === now]).toEqual(['Not yet', true, true]);
    expect([still.label?.meaning, still.kind, span(still)[0] < now && span(still)[1] > now]).toEqual(['Still', 'span', true]);
  });

  it('says the whole diagram in words', () => {
    expect(timelineSummary(get('order'))).toBe(
      'Dictionary form + 前に: 読んだ; then 寝る前に. た-form + 後で: 仕事が終わった後で; then 行く. て-form + から: 手を洗ってから; then 食べる. てから stresses the order',
    );
    expect(timelineSummary(get('mou-mada'))).toBe('もう + 〜ました, already, before now. まだ + 〜ていません, not yet, not by now. まだ寝ています, still, through now');
    expect(timelineSummary(get('tokoro'))).toBe(
      '出かけるところ, about to, before the action; 食べているところ, in the middle of, during the action; 帰ったところ, just did, after the action',
    );
    expect(timelineSummary(get('nagara'))).toBe('音楽を聞きながら; 勉強します, main action, at the same time. The same person does both');
  });
});

describe('labelSlots', () => {
  it('centres a label with room, inside the row and short of its neighbours', () => {
    const [only] = labelSlots([0.5]);
    expect([only.left, only.width, only.align]).toEqual([expect.closeTo(0.1), expect.closeTo(0.8), 'center']);
    // Room on both sides: centred, as wide as the nearer side allows.
    const [a, b] = labelSlots([0.24, 0.72]);
    expect([a.left, a.width, a.align]).toEqual([expect.closeTo(0), expect.closeTo(0.48), 'center']);
    expect([b.left, b.width, b.align]).toEqual([expect.closeTo(0.48), expect.closeTo(0.48), 'center']);
    // Squeezed by an end: it takes the room on the other side and leans to its end.
    const [c, d] = labelSlots([0.05, 0.95]);
    expect([c.left, c.width, c.align]).toEqual([expect.closeTo(0), expect.closeTo(0.45), 'left']);
    expect([d.left, d.width, d.align]).toEqual([expect.closeTo(0.55), expect.closeTo(0.45), 'right']);
  });

  it('keeps the order given and never overlaps', () => {
    const centres = [0.8, 0.1, 0.45, 0.5];
    const slots = labelSlots(centres);
    const sorted = slots.map((s, i) => ({ ...s, x: centres[i] })).sort((p, q) => p.x - q.x);
    for (let i = 0; i < sorted.length; i++) {
      expect(sorted[i].left).toBeLessThanOrEqual(sorted[i].x);
      expect(sorted[i].left + sorted[i].width).toBeGreaterThanOrEqual(sorted[i].x);
      if (i > 0) expect(sorted[i].left).toBeGreaterThanOrEqual(sorted[i - 1].left + sorted[i - 1].width - 1e-9);
    }
  });
});
