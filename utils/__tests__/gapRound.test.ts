import { chooseGaps, readableShare, type GapLevel } from '../gapGame';
import {
  REVEAL_MISS_MS,
  REVEAL_OK_MS,
  REVIEW_HOLD_MISS_MS,
  REVIEW_HOLD_OK_MS,
  answer,
  begin,
  bestResult,
  canStart,
  finish,
  finishWait,
  goToLine,
  hasOpen,
  nextLine,
  pastLines,
  replay,
  replayDone,
  resumePlay,
  retryPlan,
  reviewAnswer,
  reviewNext,
  reviewPiece,
  skipLine,
  skipReview,
  startRound,
  stepTarget,
  tick,
  type PlayerCommand,
  type RoundEvent,
  type RoundOptions,
  type RoundState,
  type RoundStep,
} from '../gapRound';
import type { FeedLine, FeedSong, Knowledge, PieceKind, SongPiece, WordKnowledge } from '../reelsFeed';

// Invented fixtures only, never real lyrics. Times are ms.

function w(surface: string, wordId: number): SongPiece {
  return { surface, reading: null, kind: 'word', wordId, gloss: `gloss ${wordId}`, furigana: [{ text: surface, reading: null }] };
}
function other(kind: PieceKind, surface: string): SongPiece {
  return { surface, reading: null, kind, wordId: null, gloss: null, furigana: [{ text: surface, reading: null }] };
}
function line(i: number, tMs: number | null, pieces: SongPiece[], extra?: Partial<FeedLine>): FeedLine {
  return { i, tMs, text: pieces.map((p) => p.surface).join(''), jp: true, repeat: 1, firstIndex: i, pieces, ...extra };
}

const song: FeedSong = {
  slug: 'invented-round',
  lines: [
    line(0, 2000, [w('あおぞら', 1), other('grammar', 'の'), w('そらいろ', 2)]),
    line(1, 6000, [w('ひかり', 3), w('ゆうやけ', 4), w('うみなり', 5)]),
    line(2, 10000, [w('くもり', 6), w('ゆうやけ', 4)]),
    line(3, 14000, [w('はなびら', 8), w('かぜのうた', 9)]),
    line(4, 18000, [w('あまやどり', 7), w('くもり', 6)]),
    line(5, 22000, [w('ほしぞら', 10), w('つきあかり', 11)]),
    line(6, 26000, [w('あおぞら', 1), w('ひかり', 3)]),
  ],
};

const knowing =
  (map: Record<number, WordKnowledge>): Knowledge =>
  (id) =>
    map[id] ?? 'new';

const NOW0 = 1_000_000;
const base = (over?: Partial<RoundOptions>): RoundOptions => ({
  level: 'one',
  wait: true,
  hasVideo: true,
  seed: 11,
  ...over,
});

/** A little driver: applies the reducer's steps, remembers every command and event. */
class Driver {
  state: RoundState;
  commands: PlayerCommand[] = [];
  events: RoundEvent[] = [];
  lyric = -500;
  now = NOW0;
  constructor(state: RoundState) {
    this.state = state;
  }
  apply(r: RoundStep): RoundStep {
    this.state = r.state;
    this.commands.push(...r.commands);
    this.events.push(...r.events);
    return r;
  }
  eventsOf<T extends RoundEvent['type']>(type: T): Extract<RoundEvent, { type: T }>[] {
    return this.events.filter((e): e is Extract<RoundEvent, { type: T }> => e.type === type);
  }
}

const start = (knowledge: Knowledge, opts?: Partial<RoundOptions>): Driver => {
  const r = startRound(song, knowledge, base(opts));
  const d = new Driver(r.state);
  d.commands.push(...r.commands);
  d.events.push(...r.events);
  return d;
};

/** Index of a right (or wrong) button of the active gap. */
function pick(state: RoundState, right: boolean): number {
  const choices = (state.active as NonNullable<RoundState['active']>).choices;
  return choices.findIndex((c) => c.correct === right);
}

/** Moves the clock to `lyricMs` in 250 ms ticks (what the player bridge sends), stopping when the round waits or ends. */
function playTo(d: Driver, lyricMs: number): void {
  while (d.lyric < lyricMs && d.state.phase === 'running' && !d.state.waiting && !d.state.replaying) {
    d.lyric = Math.min(lyricMs, d.lyric + 250);
    d.now += 250;
    const r = d.apply(tick(d.state, d.lyric, d.now));
    for (const c of r.commands) if (c.type === 'seek') d.lyric = c.lyricMs;
  }
}

/** Plays a whole video round: `policy` says whether the gap is answered right; answers come at the pause unless `early`. */
function playVideo(d: Driver, policy: (s: RoundState) => boolean, early = false): void {
  d.apply(begin(d.state));
  let guard = 0;
  while (d.state.phase === 'running' && guard++ < 5000) {
    const s = d.state;
    if (s.replaying) {
      d.apply(replayDone(s));
    } else if (s.waiting) {
      if (s.active) {
        d.now += 1000; // past any reveal hold
        d.apply(answer(s, pick(s, policy(s)), d.now));
      } else if (s.resumeAfterCard) {
        d.apply(finishWait(s));
      } else {
        d.apply(resumePlay(s));
      }
    } else {
      if (early && s.active) {
        d.now += 1000;
        d.apply(answer(s, pick(s, policy(s)), d.now));
      }
      d.lyric += 250;
      d.now += 250;
      const r = d.apply(tick(d.state, d.lyric, d.now));
      for (const c of r.commands) if (c.type === 'seek') d.lyric = c.lyricMs;
    }
  }
}

/** Plays a text-mode round: every line is answered by `policy`, then Next. */
function playText(d: Driver, policy: (s: RoundState, n: number) => boolean | 'skip'): void {
  let n = 0;
  let guard = 0;
  while (d.state.phase === 'running' && guard++ < 200) {
    const s = d.state;
    if (s.active) {
      const verdict = policy(s, n++);
      d.now += 1000;
      if (verdict === 'skip') d.apply(skipLine(s));
      else d.apply(answer(s, pick(s, verdict), d.now));
    } else {
      d.apply(nextLine(s));
    }
  }
}

const seedWhere = (knowledge: Knowledge, level: GapLevel, ok: (gaps: Record<number, number[]>) => boolean): number => {
  for (let seed = 0; seed < 300; seed++) {
    if (ok(chooseGaps(song, knowledge, { level, seed }))) return seed;
  }
  throw new Error('no seed found');
};

// ---- start ----

test('a video round is ready (pause) until begin, which rewinds and plays; nothing is known or saved by it', () => {
  const r = startRound(song, knowing({}), base());
  expect(r.state.phase).toBe('ready');
  expect(r.commands).toEqual([{ type: 'pause' }]);
  expect(canStart(r.state)).toBe(true);
  expect(r.state.total).toBe(7);
  expect(r.state.order).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(r.state.shareBefore).toBe(readableShare(song, knowing({})));
  expect(tick(r.state, 3000, NOW0).state).toBe(r.state); // not running yet: nothing happens
  const b = begin(r.state);
  expect(b.state.phase).toBe('running');
  expect(b.commands).toEqual([{ type: 'rewind' }, { type: 'play' }]);
  expect(begin(b.state).commands).toEqual([]);
});

test('a song without gaps cannot start', () => {
  const plain: FeedSong = { slug: 'p', lines: [{ i: 0, tMs: 1000, text: 'la la', jp: false, repeat: 1, firstIndex: 0, pieces: [] }] };
  expect(canStart(startRound(plain, knowing({}), base()).state)).toBe(false);
});

test('the same seed gives the same round; the steps never change the state they are given', () => {
  const a = startRound(song, knowing({}), base()).state;
  const b = startRound(song, knowing({}), base()).state;
  expect(a).toEqual(b);
  const snapshot = JSON.stringify(a);
  const r = begin(a);
  const t = tick(r.state, 2500, NOW0);
  const snap2 = JSON.stringify(t.state);
  answer(t.state, pick(t.state, true), NOW0 + 10);
  expect(JSON.stringify(a)).toBe(snapshot);
  expect(JSON.stringify(t.state)).toBe(snap2);
  // a whole round twice, same results
  const run = (): RoundState => {
    const d = new Driver(startRound(song, knowing({}), base({ seed: 'abc' })).state);
    playVideo(d, () => true);
    return d.state;
  };
  expect(run()).toEqual(run());
});

// ---- video, wait on ----

test('wait on: the line is held until it was sung, then "Your turn" and a pause; answered, it is sung again and the song plays on', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 1900);
  expect(d.state.cur).toBe(-1);
  playTo(d, 2500);
  expect(d.state.cur).toBe(0);
  expect(d.state.active?.li).toBe(0);
  expect(d.state.lines[0].visited).toBe(true);
  // line 1 starts at 6000 but line 0 is held until its pause point 6300
  playTo(d, 6250);
  expect(d.state.cur).toBe(0);
  expect(d.state.waiting).toBe(false);
  playTo(d, 6500);
  expect(d.state.waiting).toBe(true);
  expect(d.commands.at(-1)).toEqual({ type: 'pause' });
  expect(d.eventsOf('yourTurn')).toEqual([{ type: 'yourTurn', li: 0 }]);
  expect(d.state.lines[0].sung).toBe(true);
  // ticks do nothing while waiting
  expect(tick(d.state, 7000, d.now).state).toBe(d.state);
  const r = d.apply(answer(d.state, pick(d.state, true), d.now));
  expect(r.events[0]).toMatchObject({ type: 'hit', li: 0 });
  expect(r.events[1]).toEqual({ type: 'lineClear', li: 0 });
  expect(d.state.run).toEqual({ right: 1, miss: 0 });
  expect(d.state.resumeAfterCard).toBe(true);
  expect(d.state.active).toBeNull();
  // a moment later the screen calls finishWait: the line from its start, played on, with no clip and no pause
  const fw = d.apply(finishWait(d.state));
  expect(fw.commands).toEqual([{ type: 'seek', lyricMs: 1400 }, { type: 'play' }]);
  expect(d.state.waiting).toBe(false);
  expect(d.state.replaying).toBe(false);
  expect(finishWait(d.state).commands).toEqual([]); // once
});

/** Line 0 answered at its pause point and finishWait done: the video is on its way back to 1400. */
function answeredAtPause(right = true, opts?: Partial<RoundOptions>): Driver {
  const d = start(knowing({}), opts);
  d.apply(begin(d.state));
  playTo(d, 6500);
  d.apply(answer(d.state, pick(d.state, right), d.now));
  d.apply(finishWait(d.state));
  d.lyric = 1400;
  d.commands.length = 0;
  return d;
}

test.each([
  ['right', true],
  ['missed', false],
])('%s at the pause: the line is heard again, a report from before the seek changes nothing, and no pause comes before the next line', (_name, right) => {
  const d = answeredAtPause(right);
  expect(tick(d.state, 6500, d.now).state).toBe(d.state); // still the old place
  expect(d.state.cur).toBe(0);
  // from 600 ms before the line: not taken back to the line before, not re-asked
  const landed = d.apply(tick(d.state, 1400, d.now));
  expect(landed.commands).toEqual([]);
  expect(d.state.cur).toBe(0);
  expect(d.state.active).toBeNull();
  playTo(d, 5750);
  expect(d.state.cur).toBe(0);
  expect(d.commands).toEqual([]); // no stop at this line's end, and no seek
  playTo(d, 6500);
  expect(d.state.cur).toBe(1);
  expect(d.state.active?.li).toBe(1); // the next line is asked as usual
  expect(d.commands).toEqual([]);
  playTo(d, 10500);
  expect(d.state.waiting).toBe(true);
  expect(d.commands).toEqual([{ type: 'pause' }]);
});

test('answered while the line is still sung: it is sung to its end, then from its start again, once', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 2500);
  d.apply(answer(d.state, pick(d.state, true), d.now));
  expect(d.state.lines[0].again).toBe('due');
  expect(d.state.resumeAfterCard).toBe(false);
  d.commands.length = 0;
  playTo(d, 5750);
  expect(d.commands).toEqual([]); // not before the line's end
  const r = d.apply(tick(d.state, 6000, d.now));
  expect(r.commands).toEqual([{ type: 'seek', lyricMs: 1400 }, { type: 'play' }]);
  expect(d.state.lines[0].again).toBe('done');
  expect(d.state.cur).toBe(0);
  d.commands.length = 0;
  d.lyric = 1400;
  playTo(d, 6500);
  expect(d.commands).toEqual([]); // once only, and no pause
  expect(d.state.cur).toBe(1);
});

/** Answers right every gap of the line the round is on. */
function answerLine(d: Driver): void {
  while (d.state.active) {
    d.now += 1000;
    d.apply(answer(d.state, pick(d.state, true), d.now));
  }
}

test('a line with two gaps is sung again only after the last one', () => {
  const d = start(knowing({ 3: 'learning', 4: 'learning' }), { level: 'all' });
  d.apply(begin(d.state));
  playTo(d, 6500);
  // line 0 first: all its gaps
  answerLine(d);
  d.apply(finishWait(d.state));
  d.lyric = 1400;
  playTo(d, 7000);
  expect(d.state.active?.li).toBe(1);
  expect(d.state.lines[1].gaps.length).toBeGreaterThan(1);
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, true), d.now));
  expect(d.state.lines[1].again).toBeNull();
  answerLine(d);
  expect(d.state.lines[1].again).toBe('due');
});

test('the last asked line is heard once more before the round finishes, at its end', () => {
  const d = new Driver(startRound(song, knowing({}), base()).state);
  d.apply(begin(d.state));
  let guard = 0;
  while (guard++ < 2000 && !(d.state.cur === 6 && d.state.waiting)) {
    if (d.state.waiting && d.state.active) {
      d.now += 1000;
      d.apply(answer(d.state, pick(d.state, true), d.now));
    } else if (d.state.waiting) {
      d.apply(finishWait(d.state));
      d.lyric = (d.commands.filter((c) => c.type === 'seek').at(-1) as { lyricMs: number }).lyricMs;
    } else {
      playTo(d, d.lyric + 250);
    }
  }
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, true), d.now));
  d.apply(finishWait(d.state));
  // line 6 is the last: 26000 to 32000
  expect(d.commands.slice(-2)).toEqual([{ type: 'seek', lyricMs: 25400 }, { type: 'play' }]);
  expect(tick(d.state, 32300, d.now).state).toBe(d.state); // from before the seek: not over
  d.lyric = 25400;
  playTo(d, 31750);
  expect(d.state.phase).toBe('running');
  playTo(d, 32000);
  expect(d.state.phase).toBe('ended');
});

test('answered early on the last line: the round does not finish at its end but after the second hearing', () => {
  const short: FeedSong = { slug: 'short', lines: [song.lines[0]] };
  let s = begin(startRound(short, knowing({}), base()).state).state;
  s = tick(s, 2500, NOW0).state;
  s = answer(s, pick(s, true), NOW0).state;
  const back = tick(s, 8000, NOW0); // the only line ends at 8000
  expect(back.commands).toEqual([{ type: 'seek', lyricMs: 1400 }, { type: 'play' }]);
  expect(back.state.phase).toBe('running');
  expect(tick(back.state, 8100, NOW0).state.phase).toBe('running');
  const landed = tick(back.state, 1500, NOW0).state;
  expect(tick(landed, 8000, NOW0).state.phase).toBe('ended');
});

test('Wait for me off: the song never stops and nothing is sung again', () => {
  const d = start(knowing({}), { wait: false });
  d.apply(begin(d.state));
  playTo(d, 2500);
  d.commands.length = 0;
  d.apply(answer(d.state, pick(d.state, true), d.now));
  expect(d.state.lines[0].again).toBeNull();
  expect(d.state.resumeAfterCard).toBe(false);
  playTo(d, 6500);
  expect(d.state.cur).toBe(1);
  expect(d.commands).toEqual([]);
});

test('Wait for me turned off while the song waits: it goes on from just before the next line', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 6500);
  const off: RoundState = { ...d.state, wait: false };
  expect(resumePlay(off).commands).toEqual([{ type: 'seek', lyricMs: 5400 }, { type: 'play' }]);
  // answered just before it was turned off: no second hearing
  const answered = answer(d.state, pick(d.state, true), d.now).state;
  const r = finishWait({ ...answered, wait: false });
  expect(r.commands).toEqual([{ type: 'seek', lyricMs: 5400 }, { type: 'play' }]);
  expect(r.state.lines[0].again).toBeNull();
});

test('a wrong answer is a miss with the right button named; the word is logged missed', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 2500);
  const choices = d.state.active?.choices;
  const r = d.apply(answer(d.state, pick(d.state, false), d.now));
  expect(r.events).toHaveLength(1);
  expect(r.events[0]).toMatchObject({ type: 'miss', reason: 'wrong', li: 0, holdMs: REVEAL_MISS_MS, choices });
  expect(d.state.run).toEqual({ right: 0, miss: 1 });
  const id = (r.events[0] as { wordId: number }).wordId;
  expect(d.state.wordLog[id].got).toBe(false);
  expect(d.state.missedIds[id]).toBe(true);
});

test('buttons are locked during the reveal hold, shorter for a right answer, none with Reduce Motion', () => {
  const d = start(knowing({ 3: 'learning', 4: 'learning' }), { level: 'all' });
  d.apply(begin(d.state));
  playTo(d, 6250); // line 1 has two gaps (3 and 4), line 0 has none open... line 0 is answered below
  // line 0 was left open (wait on holds it); go to the pause and answer both of its gaps
  expect(d.state.cur).toBe(0);
  playTo(d, 6500);
  expect(d.state.waiting).toBe(true);
  const first = d.state.active?.pi;
  const hold = d.apply(answer(d.state, pick(d.state, true), d.now));
  expect(hold.events[0]).toMatchObject({ type: 'hit', holdMs: REVEAL_OK_MS });
  expect(d.state.active?.pi).not.toBe(first); // the next gap of the line
  const tooSoon = answer(d.state, pick(d.state, true), d.now + REVEAL_OK_MS - 1);
  expect(tooSoon.state).toBe(d.state);
  expect(tooSoon.events).toEqual([]);
  const later = answer(d.state, pick(d.state, true), d.now + REVEAL_OK_MS);
  expect(later.events[0]).toMatchObject({ type: 'hit' });
  // Reduce Motion: a right answer holds nothing
  const rm = start(knowing({}), { reduceMotion: true });
  rm.apply(begin(rm.state));
  playTo(rm, 2500);
  expect(rm.apply(answer(rm.state, pick(rm.state, true), rm.now)).events[0]).toMatchObject({ holdMs: 0 });
});

test('Replay on a line with something open: the clip, then "Your turn" again', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 2250);
  const r = d.apply(replay(d.state));
  expect(r.commands).toEqual([{ type: 'playRange', fromMs: 1400, toMs: 6300 }]);
  expect(d.state.replaying).toBe(true);
  expect(replay(d.state).state).toBe(d.state); // not while a clip plays
  expect(tick(d.state, 3000, d.now).state).toBe(d.state); // the clock is held while the clip plays
  const done = d.apply(replayDone(d.state));
  expect(done.events).toEqual([{ type: 'yourTurn', li: 0 }]);
  expect(d.state.waiting).toBe(true);
});

test('answered during a Replay clip: the line is then sung again from its start and plays on', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 2250);
  d.apply(replay(d.state));
  d.apply(answer(d.state, pick(d.state, true), d.now));
  expect(d.apply(replayDone(d.state)).commands).toEqual([{ type: 'seek', lyricMs: 1400 }, { type: 'play' }]);
  expect(d.state.waiting).toBe(false);
  expect(d.state.replaying).toBe(false);
});

test('Replay on an answered line: back to its start and on, no clip and no pause; a mid-line press is the second hearing', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 2500);
  d.apply(answer(d.state, pick(d.state, true), d.now));
  const r = d.apply(replay(d.state));
  expect(r.commands).toEqual([{ type: 'seek', lyricMs: 1400 }, { type: 'play' }]);
  expect(d.state.replaying).toBe(false);
  d.commands.length = 0;
  d.lyric = 1400;
  playTo(d, 6500);
  expect(d.commands).toEqual([]); // not sung a third time by itself
  expect(d.state.cur).toBe(1);
  // and again during the second hearing, when the learner asks
  const again = answeredAtPause();
  playTo(again, 3000);
  expect(again.apply(replay(again.state)).commands).toEqual([{ type: 'seek', lyricMs: 1400 }, { type: 'play' }]);
});

// ---- video, wait off ----

test('wait off: leaving a line with an open gap is a miss (late)', () => {
  const d = start(knowing({}), { wait: false });
  d.apply(begin(d.state));
  playTo(d, 2500);
  expect(d.state.active?.li).toBe(0);
  playTo(d, 6000);
  const late = d.eventsOf('miss');
  expect(late).toHaveLength(1);
  expect(late[0]).toMatchObject({ reason: 'late', li: 0, choices: null });
  expect(d.state.lines[0].gaps[0].status).toBe('late');
  expect(d.state.cur).toBe(1);
  expect(d.state.run.miss).toBe(1);
  expect(d.state.waiting).toBe(false);
});

test('a missed word comes back in a later line as its gap (marked retry), even when the plan had another word there', () => {
  const k = knowing({ 6: 'learning', 7: 'learning' });
  // line 2 (くもり, ゆうやけ): gap くもり (learning). Line 4 (あまやどり, くもり): both learning, pick a seed where the plan is あまやどり.
  const seed = seedWhere(k, 'one', (g) => g[2]?.[0] === 0 && g[4]?.[0] === 0);
  const d = start(k, { wait: false, seed });
  d.apply(begin(d.state));
  playTo(d, 10500);
  expect(d.state.active).toMatchObject({ li: 2, pi: 0 });
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, false), d.now));
  expect(d.state.missedIds[6]).toBe(true);
  playTo(d, 18500);
  expect(d.state.cur).toBe(4);
  expect(d.state.lines[4].gaps).toEqual([{ pi: 1, status: null, retry: true }]);
  expect(d.state.active).toMatchObject({ li: 4, pi: 1, retry: true });
  expect(d.state.total).toBe(7);
  // answering it right clears it from the missed words
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, true), d.now));
  expect(d.state.missedIds[6]).toBeUndefined();
  expect(d.state.wordLog[6].got).toBe(true);
});

// ---- retry ----

test('Retry my misses: the plan holds only the missed gaps; the round starts just before the first, and skips ahead between lines', () => {
  const k = knowing({});
  const first = new Driver(startRound(song, k, base({ seed: 5 })).state);
  playVideo(first, (s) => s.active?.li !== 1 && s.active?.li !== 4); // miss lines 1 and 4
  expect(first.state.phase).toBe('review');
  const plan = retryPlan(first.state);
  expect(plan).not.toBeNull();
  expect(Object.keys((plan as NonNullable<typeof plan>).plan).map(Number)).toEqual([1, 4]);
  expect(Object.values((plan as NonNullable<typeof plan>).plan).every((p) => p.length === 1)).toBe(true);

  const r = startRound(song, k, base({ seed: 6, retry: plan }));
  const d = new Driver(r.state);
  expect(d.state.retry).toBe(true);
  expect(d.state.order).toEqual([1, 4]);
  expect(d.state.total).toBe(2);
  const b = d.apply(begin(d.state));
  expect(b.commands).toEqual([{ type: 'seek', lyricMs: 4500 }, { type: 'play' }]);
  // the same gap as before, not a new choice
  d.lyric = 4500;
  playTo(d, 6500);
  expect(d.state.active?.li).toBe(1);
  expect(d.state.active?.pi).toBe((plan as NonNullable<typeof plan>).plan[1][0]);
  // wait is on: the line pauses; answered, it is sung again, and only past its end does the round skip ahead
  playTo(d, 10500);
  expect(d.state.waiting).toBe(true);
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, true), d.now));
  d.apply(finishWait(d.state));
  expect(d.commands.slice(-2)).toEqual([{ type: 'seek', lyricMs: 5400 }, { type: 'play' }]);
  d.commands.length = 0;
  d.lyric = 5400;
  playTo(d, 9750);
  expect(d.commands).toEqual([]);
  const jump = tick(d.state, 10000, d.now + 2000);
  expect(jump.commands).toEqual([{ type: 'seek', lyricMs: 16500 }]);
  // throttled: no second jump within 1.5 s
  const again = tick(jump.state, 10250, d.now + 2250);
  expect(again.commands).toEqual([]);
  // a retry round has no best
  expect(bestResult({ ...(first.state.end as NonNullable<RoundState['end']>), retry: true }, 0).save).toBe(false);
});

test('a perfect round has no retry plan', () => {
  const d = new Driver(startRound(song, knowing({}), base()).state);
  playVideo(d, () => true);
  expect(retryPlan(d.state)).toBeNull();
});

// ---- text mode ----

test('text mode: a line at a time; Next waits for the answer; Skip lets the gap go; the last Next ends the round', () => {
  const d = new Driver(startRound(song, knowing({}), base({ hasVideo: false })).state);
  expect(d.state.phase).toBe('running');
  expect(d.state.cur).toBe(0);
  expect(d.state.active?.li).toBe(0);
  expect(nextLine(d.state).state).toBe(d.state); // the gap is open
  expect(tick(d.state, 3000, d.now).state).toBe(d.state); // no video clock
  const s = d.apply(skipLine(d.state));
  expect(s.events[0]).toMatchObject({ type: 'miss', reason: 'late', li: 0 });
  expect(d.state.active).toBeNull();
  d.apply(nextLine(d.state));
  expect(d.state.cur).toBe(1);
  expect(d.state.active?.li).toBe(1);
  playText(d, () => true);
  expect(d.state.phase).toBe('review'); // the skipped word is reviewed
  expect(d.state.end).toMatchObject({ right: 6, asked: 7, perfectRun: false });
});

// ---- the end: summary, best, review ----

test('a perfect round: no review, the summary says what was right, nothing was saved', () => {
  const d = new Driver(startRound(song, knowing({}), base({ wait: false })).state);
  playVideo(d, () => true, true);
  expect(d.state.phase).toBe('ended');
  expect(d.eventsOf('finished')).toHaveLength(1);
  expect(d.eventsOf('ended')).toHaveLength(1);
  const end = d.state.end as NonNullable<RoundState['end']>;
  expect(end).toMatchObject({ right: 7, asked: 7, perfectRun: true, retry: false, shareBefore: d.state.shareBefore });
  expect(end.rightWordIds).toHaveLength(7);
  expect(end.words.every((x) => x.got)).toBe(true);
  expect(d.commands.at(-1)).toEqual({ type: 'pause' });
  expect(d.state.active).toBeNull();
});

test('the best is the percentage right: saved when higher, new only when it beats a saved one', () => {
  const end = { retry: false, right: 5, asked: 6 } as NonNullable<RoundState['end']>;
  expect(bestResult(end, null)).toEqual({ percent: 83, save: true, isNew: false }); // the first round beats nothing
  expect(bestResult(end, 80)).toEqual({ percent: 83, save: true, isNew: true });
  expect(bestResult(end, 83)).toEqual({ percent: 83, save: false, isNew: false });
  expect(bestResult({ ...end, right: 0 }, null)).toEqual({ percent: 0, save: false, isNew: false });
});

test('a missed word whose meaning the line leaves open is not in the review, which gives meanings as clues', () => {
  const openWords = new Set([8, 9, 10, 11]);
  const lines = song.lines.map((l) => ({ ...l, pieces: l.pieces.map((p) => (openWords.has(p.wordId ?? 0) ? { ...p, open: true as const } : p)) }));
  const d = new Driver(startRound({ ...song, lines }, knowing({}), base()).state);
  playVideo(d, (s) => s.active?.li !== 3 && s.active?.li !== 5);
  const end = d.state.end as NonNullable<RoundState['end']>;
  expect(end.words.filter((x) => !x.got && openWords.has(x.wordId))).toHaveLength(2); // still asked by ear, still a miss
  expect(d.state.phase).toBe('ended');
  expect(d.state.review).toBeNull();
});

test('a round with misses: the review asks those words, Meaning style, 3 choices, then the end', () => {
  const d = new Driver(startRound(song, knowing({}), base()).state);
  // right at the pause, except lines 3 and 5 wrong
  playVideo(d, (s) => s.active?.li !== 3 && s.active?.li !== 5);
  expect(d.state.phase).toBe('review');
  const end = d.state.end as NonNullable<RoundState['end']>;
  expect(end.asked - end.right).toBe(2);
  expect(end.perfectRun).toBe(false);
  // a word that was missed and then right in a later line counts as right: the last answer decides
  const missed = end.words.filter((x) => !x.got).length;
  expect(missed).toBe(2);
  expect(end.words.slice(0, missed).every((x) => !x.got)).toBe(true); // the missed first
  expect(end.words.slice(missed).every((x) => x.got)).toBe(true);
  expect(end.rightWordIds).toHaveLength(end.words.length - missed);
  const r = d.state.review as NonNullable<RoundState['review']>;
  expect(r.ids).toHaveLength(missed);
  expect(r.choices).toHaveLength(3);
  expect(r.choices.filter((c) => c.correct)).toHaveLength(1);
  expect(reviewPiece(d.state)?.wordId).toBe(r.ids[0]);
  // no gap round answers in the review
  expect(answer(d.state, 0, d.now).state).toBe(d.state);
  expect(reviewNext(d.state).state).toBe(d.state); // not answered yet
  // first question wrong, second right
  const wrong = d.apply(reviewAnswer(d.state, pick3(d.state, false)));
  expect(wrong.events[0]).toMatchObject({ type: 'reviewAnswer', ok: false, holdMs: REVIEW_HOLD_MISS_MS });
  expect(reviewAnswer(d.state, 0).state).toBe(d.state); // one answer per question
  d.apply(reviewNext(d.state));
  expect(d.state.review?.pos).toBe(1);
  expect(d.state.review?.picked).toBeNull();
  const right = d.apply(reviewAnswer(d.state, pick3(d.state, true)));
  expect(right.events[0]).toMatchObject({ ok: true, holdMs: REVIEW_HOLD_OK_MS });
  const last = d.apply(reviewNext(d.state));
  expect(last.events).toEqual([{ type: 'ended' }]);
  expect(d.state.phase).toBe('ended');
  expect(d.state.review).toBeNull();
  const words = (d.state.end as NonNullable<RoundState['end']>).words;
  expect(words.filter((x) => x.reviewed)).toHaveLength(1);
  // the knowledge was never touched: a right answer only lives in the round
  expect(readableShare(song, knowing({}))).toBe(d.state.shareBefore);
});

function pick3(state: RoundState, right: boolean): number {
  return (state.review as NonNullable<RoundState['review']>).choices.findIndex((c) => c.correct === right);
}

test('skipReview goes straight to the end; finish is only for a running round', () => {
  const d = new Driver(startRound(song, knowing({}), base({ hasVideo: false })).state);
  playText(d, () => false);
  expect(d.state.phase).toBe('review');
  expect(d.state.review?.ids.length).toBeLessThanOrEqual(10);
  expect(finish(d.state).state).toBe(d.state);
  const e = d.apply(skipReview(d.state));
  expect(e.events).toEqual([{ type: 'ended' }]);
  expect(d.state.phase).toBe('ended');
  // finishing a running round by hand
  const running = startRound(song, knowing({}), base({ hasVideo: false })).state;
  const f = finish(running);
  expect(f.events[0]).toEqual({ type: 'finished' });
  // the line on screen was asked and not answered: a miss, to be reviewed
  expect(f.state.phase).toBe('review');
  expect(f.state.end).toMatchObject({ right: 0, asked: 1 });
});

test('options are carried in the state', () => {
  const s = startRound(song, knowing({}), base({ level: 'all' })).state;
  expect(s.level).toBe('all');
  expect(s.songId).toBe('invented-round');
});

test("a doubtful word is no gap of a round, so neither a word of the end's review", () => {
  const unsure: FeedSong = { slug: 'unsure', lines: song.lines.map((l) => ({ ...l, pieces: l.pieces.map((p) => (p.wordId === 1 || p.wordId === 3 ? { ...p, uncertain: true as const } : p)) })) };
  const round = startRound(unsure, () => 'new', base({ level: 'all', hasVideo: false })).state;
  expect(Object.values(round.lines).flatMap((l) => l.gaps).length).toBeGreaterThan(0);
  for (const [li, l] of Object.entries(round.lines)) for (const g of l.gaps) expect(unsure.lines[Number(li)].pieces[g.pi].uncertain).toBeUndefined();
});

describe('the lines to look back at', () => {
  it('never holds a line that is not answered, nor one that reads the same', () => {
    const d = new Driver(startRound(song, knowing({}), base({ hasVideo: false })).state);
    expect(pastLines({ ...d.state, cur: -1 })).toEqual([]);
    const first = d.state.cur;
    // The line in play has its gap open: it is left out.
    expect(pastLines(d.state)).not.toContain(first);
    d.apply(answer(d.state, pick(d.state, true), d.now));
    expect(pastLines(d.state)).toContain(first);
    d.apply(nextLine(d.state));
    const cur = d.state.cur;
    expect(pastLines(d.state)).toContain(first);
    expect(pastLines(d.state)).not.toContain(cur);
    // The same words as the open line, earlier in the song (a chorus).
    const lines = d.state.song.lines.map((l) => (l.i === first ? { ...d.state.song.lines[cur], i: first } : l));
    expect(pastLines({ ...d.state, song: { ...d.state.song, lines } })).not.toContain(first);
  });

  it('leaves out lines without Japanese, and lines passed without being answered', () => {
    const lines = [line(0, 1000, [other('unknown', 'la la')]), ...song.lines.slice(1).map((l) => ({ ...l }))];
    const s = startRound({ ...song, lines }, knowing({}), base({ hasVideo: false })).state;
    const last = s.order[s.order.length - 1];
    const past = pastLines({ ...s, cur: last });
    expect(past).not.toContain(0);
    for (const li of s.order) expect(past).not.toContain(li);
  });
});

describe('the line before and the line after', () => {
  const go = (d: Driver, dir: -1 | 1) => {
    const r = d.apply(goToLine(d.state, dir, d.now));
    for (const c of r.commands) if (c.type === 'seek') d.lyric = c.lyricMs;
    return r;
  };
  /** Answers what is asked until the round is on line `li`. */
  const reach = (d: Driver, li: number) => {
    for (let n = 0; n < 60 && d.state.cur < li; n++) {
      playTo(d, d.lyric + 1000);
      while (d.state.active && d.state.cur < li) {
        d.now += 1000;
        d.apply(answer(d.state, pick(d.state, true), d.now));
      }
      const r = d.apply(finishWait(d.state));
      for (const c of r.commands) if (c.type === 'seek') d.lyric = c.lyricMs;
    }
    expect(d.state.cur).toBe(li);
  };
  // gaps only, so that every line is answered with `answer`
  const gapsOnly = (over?: Partial<RoundOptions>): Driver => {
    const d = start(knowing({}), over);
    const lines = Object.fromEntries(Object.entries(d.state.lines).map(([li, l]) => [li, l.task ? { ...l, task: null, gaps: [{ pi: 0, status: null, retry: false }] } : l]));
    d.state = { ...d.state, lines };
    d.apply(begin(d.state));
    return d;
  };

  it('an answered line is only sung, and the song goes on into the one that is still open', () => {
    const d = gapsOnly();
    reach(d, 3);
    const { right } = d.state.run;
    go(d, -1);
    go(d, -1);
    expect(d.state.cur).toBe(1);
    d.commands = [];
    d.events = [];
    playTo(d, 14_500);
    expect(d.state.cur).toBe(3);
    expect(d.commands).toEqual([]);
    expect(d.events).toEqual([]);
    expect(d.state.run).toEqual({ right, miss: 0 });
    expect(hasOpen(d.state, 3)).toBe(true);
    playTo(d, 19_000);
    expect(d.state.waiting).toBe(true);
  });

  it('a line left open is no miss: it is asked when come back to, and counts only at the end', () => {
    const d = gapsOnly();
    playTo(d, 2500);
    expect(d.state.active?.li).toBe(0);
    go(d, 1);
    expect(d.state.cur).toBe(1);
    expect(d.state.run.miss).toBe(0);
    go(d, -1);
    expect(d.state.active?.li).toBe(0);
    go(d, 1);
    d.events = [];
    const end = d.apply(finish(d.state)).state.end;
    expect(end).toMatchObject({ right: 0, asked: 2, perfectRun: false });
    expect(d.eventsOf('miss')).toHaveLength(0);
    expect(Object.keys(retryPlan(d.state)?.plan ?? {})).toEqual(['0', '1']);
  });

  it('without Wait for me a line the song passed is asked again; one answered wrong is not', () => {
    const d = gapsOnly({ wait: false });
    playTo(d, 2500);
    d.apply(answer(d.state, pick(d.state, false), d.now));
    playTo(d, 10_500); // line 1 went by without an answer
    expect(d.state.run).toEqual({ right: 0, miss: 2 });
    go(d, -1);
    expect(d.state.active?.li).toBe(1);
    expect(d.state.run.miss).toBe(1);
    d.now += 1000;
    d.apply(answer(d.state, pick(d.state, true), d.now));
    expect(d.state.run).toEqual({ right: 1, miss: 1 });
    go(d, -1);
    expect(d.state.active).toBeNull();
  });

  it('a position from before the step does not move the round; after a while any position counts', () => {
    const d = gapsOnly();
    reach(d, 3);
    go(d, -1);
    const s = d.state;
    expect(tick(s, 14_400, d.now + 100).state).toBe(s);
    expect(tick(s, 14_400, d.now + 2000).state.cur).toBe(3);
  });

  it('ends at the first line and at the last asked one, and gives way to a waiting line', () => {
    const d = gapsOnly();
    expect(d.state.cur).toBe(-1);
    expect(stepTarget(d.state, -1)).toBeNull();
    go(d, 1); // over the intro
    expect(d.state.cur).toBe(0);
    expect(stepTarget(d.state, -1)).toBeNull();
    playTo(d, 7000);
    expect(d.state.waiting).toBe(true);
    go(d, 1);
    expect(d.state).toMatchObject({ cur: 1, waiting: false });
    for (let n = 0; n < 10; n++) go(d, 1);
    expect(d.state.cur).toBe(d.state.lastGapLine);
    expect(stepTarget(d.state, 1)).toBeNull();
  });

  it('skips lines without words or a time, and never sticks on two lines at one time', () => {
    const d = gapsOnly();
    const lines = d.state.song.lines.map((l) => (l.i === 1 ? { ...l, tMs: 10_000 } : l.i === 3 ? { ...l, text: ' ' } : l.i === 4 ? { ...l, tMs: null } : l));
    const at = (cur: number) => ({ ...d.state, cur, song: { ...d.state.song, lines } });
    expect(stepTarget(at(0), 1)).toBe(2);
    expect(stepTarget(at(2), 1)).toBe(5);
    expect(stepTarget(at(2), -1)).toBe(0);
    expect(stepTarget(at(5), -1)).toBe(2);
  });

  it('a retry round goes between its own lines, back too', () => {
    const plan = { plan: { 0: [0], 3: [0], 6: [0] }, tasks: {} };
    const d = start(knowing({}), { retry: plan });
    d.apply(begin(d.state));
    go(d, 1);
    go(d, 1);
    expect(d.state.cur).toBe(3);
    go(d, -1);
    expect(d.state.cur).toBe(0);
    expect(hasOpen(d.state, 0)).toBe(true);
  });
});
