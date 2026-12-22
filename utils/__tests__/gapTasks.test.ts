import { answer, begin, finishWait, openTask, pickSense, placeTile, retryPlan, startRound, tick, waitOn, type RoundState } from '../gapRound';
import { lineTask, mixTasks, orderChunks, tileFits, type LineTask } from '../gapTasks';
import type { FeedLine, FeedSong, PieceKind, SongPiece } from '../reelsFeed';

// Invented fixtures only, never real lyrics.
const p = (surface: string, wordId: number | null, kind: PieceKind = wordId === null ? 'grammar' : 'word'): SongPiece => ({
  surface,
  reading: null,
  kind,
  wordId,
  gloss: wordId === null ? null : `gloss ${wordId}`,
  furigana: [{ text: surface, reading: null }],
});
const line = (i: number, pieces: SongPiece[], extra?: Partial<FeedLine>): FeedLine => ({
  i,
  tMs: 2000 + i * 4000,
  text: pieces.map((x) => x.surface).join(''),
  jp: true,
  repeat: 1,
  firstIndex: i,
  pieces,
  ...extra,
});
const long = (i: number): FeedLine => line(i, [p('あおぞら', 10 * i + 1), p('を', null), p('とおく', 10 * i + 2), p('みあげて', 10 * i + 3), p('うたった', 10 * i + 4)]);
const song: FeedSong = { slug: 'invented', lines: Array.from({ length: 9 }, (_, i) => long(i)) };
const ENGLISH = ['I looked up far away', 'Sang to the blue sky', 'A song for the clouds', 'Under a wide sky', 'We walk to the sea', 'The rain will stop', 'Hold on to the wind', 'Tomorrow is near us', 'Good night little star'];
const english = Object.fromEntries(ENGLISH.map((text, i) => [i, text]));

describe('orderChunks', () => {
  it('cuts a line into words with their particles', () => {
    expect(orderChunks(long(0))).toEqual([[0, 1], [2], [3], [4]]);
  });
  it('joins the shortest neighbours when there are more than six', () => {
    const chunks = orderChunks(line(0, ['あさ', 'ひる', 'よる', 'そら', 'うみ', 'やま', 'かわの'].map((t, n) => p(t, n + 1))));
    expect(chunks).toHaveLength(6);
    expect(chunks?.flat()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it('leaves out a line that is too short, too long or partly English', () => {
    expect(orderChunks(line(0, [p('あお', 1), p('そら', 2)]))).toBeNull();
    expect(orderChunks(line(0, [p('ながいことば'.repeat(3), 1), p('ことば', 2), p('ながいうた', 3)]))).toBeNull();
    expect(orderChunks(line(0, [p('あお', 1), p('Sky', null, 'unknown'), p('そら', 2), p('うみ', 3)]))).toBeNull();
  });
});

describe('lineTask', () => {
  it('never lays the tiles out as the answer', () => {
    for (let seed = 0; seed < 60; seed++) {
      const task = lineTask(song, 0, 'order', null, seed) as LineTask;
      expect([...task.tiles].sort()).toEqual([0, 1, 2, 3]);
      expect(task.tiles).not.toEqual([0, 1, 2, 3]);
    }
  });
  it('two chunks that read the same stand for each other', () => {
    const twice: FeedSong = { slug: 's', lines: [line(0, [p('ゆめ', 1), p('みて', 2), p('ゆめ', 1), p('さめて', 3)])] };
    const task = lineTask(twice, 0, 'order', null, 1) as LineTask;
    expect(task.tiles.filter((_, n) => tileFits(twice.lines[0], task, n))).toHaveLength(2);
  });
  it('asks a meaning among three different ones, its own among them', () => {
    const task = lineTask(song, 2, 'sense', english, 5) as LineTask;
    expect(new Set(task.options).size).toBe(3);
    expect(task.options[task.correct]).toBe(ENGLISH[2]);
  });
  it('no meaning without English of its own', () => {
    expect(lineTask(song, 2, 'sense', null, 5)).toBeNull();
    expect(lineTask(song, 2, 'sense', { ...english, 3: ENGLISH[2] }, 5)).toBeNull(); // shared with the next line
    expect(lineTask(song, 0, 'sense', { 0: ENGLISH[0], 1: ENGLISH[1] }, 5)).toBeNull(); // nothing to choose from
  });
  it('a chorus sung again is no wrong answer', () => {
    const chorus: FeedSong = { ...song, lines: song.lines.map((l) => (l.i === 5 ? { ...l, firstIndex: 2 } : l)) };
    for (let seed = 0; seed < 30; seed++) expect(lineTask(chorus, 2, 'sense', english, seed)?.options).not.toContain(ENGLISH[5]);
  });
});

test('Mix: one line in three asks for the whole line, the two kinds in turn', () => {
  const tasks = mixTasks(song, [0, 1, 2, 3, 4, 5, 6, 7, 8], english, 3);
  expect(Object.entries(tasks).map(([li, t]) => [Number(li), t.kind])).toEqual([[2, 'order'], [5, 'sense'], [8, 'order']]);
  expect(Object.values(mixTasks(song, [0, 1, 2, 3, 4, 5], null, 3)).map((t) => t.kind)).toEqual(['order', 'order']);
});

describe('a line task in the round', () => {
  const NOW = 1_000_000;
  /** Plays to line `li` with every gap before it answered right. */
  function reach(li: number): RoundState {
    let s = begin(startRound(song, () => 'new', { mode: 'mix', level: 'one', wait: false, hasVideo: true, seed: 3, nowMs: NOW, english }).state).state;
    let now = NOW;
    for (let ms = 2000; s.cur < li; ms += 250) {
      now += 2000;
      if (openTask(s)) s = done(s, now);
      const at = s.active?.choices.findIndex((c) => c.correct) ?? -1;
      if (at >= 0) s = answer(s, at, ms, now).state;
      if (s.waiting) s = finishWait({ ...s, resumeAfterCard: true }).state;
      s = tick(s, ms, now).state;
    }
    return s;
  }
  function done(state: RoundState, now: number): RoundState {
    let s = state;
    for (let guard = 0; guard < 10 && openTask(s); guard++) {
      const task = openTask(s) as LineTask;
      s = task.kind === 'sense' ? pickSense(s, task.correct, now).state : placeTile(s, task.tiles.findIndex((_, n) => !task.used.includes(n) && tileFits(s.song.lines[s.cur], task, n)), now).state;
    }
    return s;
  }
  const next = (s: RoundState, ok: boolean): number => {
    const task = openTask(s) as LineTask;
    return task.tiles.findIndex((_, n) => !task.used.includes(n) && tileFits(s.song.lines[s.cur], task, n) === ok);
  };

  it('the song waits for it, whatever Wait for me says', () => {
    const s = reach(2);
    expect(s.cur).toBe(2);
    expect(openTask(s)?.kind).toBe('order');
    expect(s.active).toBeNull();
    expect(waitOn(s)).toBe(true);
    const held = tick(s, 14_300, NOW * 2);
    expect(held.state.waiting).toBe(true);
    expect(held.commands).toEqual([{ type: 'pause' }]);
  });

  it('built without a mistake: Perfect, the line is clear, and the song goes on from just before the next line', () => {
    const waiting = tick(reach(2), 14_300, NOW * 2).state;
    let s = waiting;
    const events = [];
    while (openTask(s)) {
      const r = placeTile(s, next(s, true), NOW * 2);
      events.push(...r.events);
      s = r.state;
    }
    expect(events.map((e) => e.type)).toEqual(['tile', 'tile', 'tile', 'tile', 'task', 'lineClear']);
    expect(s.run.perfect).toBe(waiting.run.perfect + 1);
    expect(s.resumeAfterCard).toBe(true);
    expect(finishWait(s).commands).toEqual([{ type: 'seek', lyricMs: 13_400 }, { type: 'play' }]);
  });

  it('a wrong tile is shaken off; the third one is a miss, and Retry my misses asks the line again', () => {
    let s = tick(reach(2), 14_300, NOW * 2).state;
    const first = placeTile(s, next(s, false), NOW * 2);
    expect(first.events).toEqual([{ type: 'tile', li: 2, ok: false, tile: next(s, false) }]);
    expect(openTask(first.state)?.used).toEqual([]);
    s = first.state;
    s = placeTile(s, next(s, false), NOW * 2).state;
    s = placeTile(s, next(s, false), NOW * 2).state;
    expect(openTask(s)).toBeNull();
    expect(s.lines[2].task?.status).toBe('miss');
    expect(s.run.miss).toBe(1);
    const plan = retryPlan(s);
    expect(plan?.tasks).toEqual({ 2: 'order' });
    const again = startRound(song, () => 'new', { mode: 'mix', level: 'one', wait: true, hasVideo: false, seed: 9, nowMs: NOW, retry: plan, english }).state;
    expect(again.total).toBe(1);
    expect(openTask(again)?.kind).toBe('order');
  });

  it('a meaning: one pick, right or missed', () => {
    const s = tick(reach(5), 26_300, NOW * 3).state;
    const task = openTask(s) as LineTask;
    expect(task.kind).toBe('sense');
    expect(pickSense(s, task.correct, NOW * 3).events[0]).toMatchObject({ type: 'task', judgement: 'perfect', late: false });
    const wrong = pickSense(s, (task.correct + 1) % 3, NOW * 3);
    expect(wrong.events[0]).toMatchObject({ type: 'task', judgement: null, late: false });
    // the song answers with the whole line once more
    expect(finishWait(wrong.state).commands[0]).toMatchObject({ type: 'playRange' });
  });

  it('a report from before the seek back does not undo the step to the next line', () => {
    const s = reach(3);
    expect(s.cur).toBe(3);
    expect(tick(s, 13_500, NOW * 2).state).toBe(s);
  });
});
