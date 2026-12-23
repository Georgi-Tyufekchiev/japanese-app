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
  choicesVisible,
  echoCandidates,
  finish,
  finishWait,
  fireEcho,
  modeOf,
  nextLine,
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
  tick,
  waitOn,
  type GapMode,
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
  mode: 'read',
  level: 'one',
  wait: true,
  hasVideo: true,
  seed: 11,
  nowMs: NOW0,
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
        d.apply(answer(s, pick(s, policy(s)), d.lyric, d.now));
      } else if (s.resumeAfterCard) {
        d.apply(finishWait(s));
      } else {
        d.apply(resumePlay(s));
      }
    } else {
      if (early && s.active && choicesVisible(s)) {
        d.now += 1000;
        d.apply(answer(s, pick(s, policy(s)), d.lyric, d.now));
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
      else d.apply(answer(s, pick(s, verdict), null, d.now));
    } else {
      d.apply(nextLine(s, d.now));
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
  answer(t.state, pick(t.state, true), 2500, NOW0 + 10);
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

test('wait on: the line is held until it was sung, then "Your turn" and a pause; an answer then is Good; resume plays', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 1900);
  expect(d.state.cur).toBe(-1);
  playTo(d, 2500);
  expect(d.state.cur).toBe(0);
  expect(d.state.active?.li).toBe(0);
  expect(d.state.lines[0].visited).toBe(true);
  // line 1 starts at 6000 but line 0 is held until its pause point 6500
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
  const r = d.apply(answer(d.state, pick(d.state, true), 6500, d.now));
  const hit = r.events[0];
  expect(hit).toMatchObject({ type: 'hit', judgement: 'good', points: 100, combo: 1, fever: false, li: 0 });
  expect(r.events[1]).toEqual({ type: 'lineClear', li: 0 });
  expect(d.state.resumeAfterCard).toBe(true);
  expect(d.state.active).toBeNull();
  // the word card shows, then the screen calls finishWait: no miss, so the video goes on
  const fw = d.apply(finishWait(d.state));
  // from just before the next line, so its start is heard
  expect(fw.commands).toEqual([{ type: 'seek', lyricMs: 5400 }, { type: 'play' }]);
  expect(d.state.waiting).toBe(false);
  playTo(d, 6600);
  expect(d.state.cur).toBe(1);
  expect(d.state.active?.li).toBe(1);
});

test('answering early is judged by how much of the line had passed: Perfect, Great, Good', () => {
  const judgeAt = (lyric: number): string | undefined => {
    const d = start(knowing({}));
    d.apply(begin(d.state));
    playTo(d, 2250);
    d.apply(answer(d.state, pick(d.state, true), lyric, d.now));
    return d.eventsOf('hit')[0]?.judgement;
  };
  // line 0: 2000 to 6000
  expect(judgeAt(2500)).toBe('perfect'); // 12%
  expect(judgeAt(3600)).toBe('perfect'); // 40%
  expect(judgeAt(4500)).toBe('great'); // 62%
  expect(judgeAt(5500)).toBe('good'); // 87%
});

test('a wrong answer is a miss with the right button named; the word is logged missed; the combo breaks', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 2500);
  const choices = d.state.active?.choices;
  const r = d.apply(answer(d.state, pick(d.state, false), 2500, d.now));
  expect(r.events).toHaveLength(1);
  expect(r.events[0]).toMatchObject({ type: 'miss', reason: 'wrong', li: 0, holdMs: REVEAL_MISS_MS, choices });
  expect(d.state.run).toMatchObject({ miss: 1, combo: 0 });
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
  const hold = d.apply(answer(d.state, pick(d.state, true), 6500, d.now));
  expect(hold.events[0]).toMatchObject({ type: 'hit', holdMs: REVEAL_OK_MS });
  expect(d.state.active?.pi).not.toBe(first); // the next gap of the line
  const tooSoon = answer(d.state, pick(d.state, true), 6500, d.now + REVEAL_OK_MS - 1);
  expect(tooSoon.state).toBe(d.state);
  expect(tooSoon.events).toEqual([]);
  const later = answer(d.state, pick(d.state, true), 6500, d.now + REVEAL_OK_MS);
  expect(later.events[0]).toMatchObject({ type: 'hit' });
  // Reduce Motion: a right answer holds nothing
  const rm = start(knowing({}), { reduceMotion: true });
  rm.apply(begin(rm.state));
  playTo(rm, 2500);
  expect(rm.apply(answer(rm.state, pick(rm.state, true), 2500, rm.now)).events[0]).toMatchObject({ holdMs: 0 });
});

test('after a miss at the pause the whole line is heard once more, then the video goes on', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 6500);
  d.apply(answer(d.state, pick(d.state, false), 6500, d.now));
  expect(d.state.resumeAfterCard).toBe(true);
  const fw = d.apply(finishWait(d.state));
  expect(fw.commands).toEqual([{ type: 'playRange', fromMs: 1400, toMs: 6300 }]);
  expect(d.state.replaying).toBe(true);
  expect(d.state.lines[0].replayed).toBe(true);
  // the clock is held while the clip plays
  expect(tick(d.state, 3000, d.now).state).toBe(d.state);
  const done = d.apply(replayDone(d.state));
  expect(done.commands).toEqual([{ type: 'seek', lyricMs: 5400 }, { type: 'play' }]);
  expect(d.state.waiting).toBe(false);
  expect(d.state.replaying).toBe(false);
  // once only
  expect(finishWait(d.state).commands).toEqual([]);
});

test('Replay line is free: no points, the combo stays, the first speed is frozen; then "Your turn" again', () => {
  const d = start(knowing({}));
  d.apply(begin(d.state));
  playTo(d, 2250);
  const before = d.state.run;
  const r = d.apply(replay(d.state, 3000, d.now)); // 25% in
  expect(r.commands).toEqual([{ type: 'playRange', fromMs: 1400, toMs: 6300 }]);
  expect(d.state.replaying).toBe(true);
  expect(d.state.lines[0].frozen).toBeCloseTo(0.25);
  expect(d.state.run).toEqual(before);
  expect(replay(d.state, 3000, d.now).state).toBe(d.state); // not while a clip plays
  const done = d.apply(replayDone(d.state));
  expect(done.events).toEqual([{ type: 'yourTurn', li: 0 }]);
  expect(d.state.waiting).toBe(true);
  // the answer at the pause is still Perfect-worthy? waiting makes it Good: the freeze is for answers before the pause
  const d2 = start(knowing({}));
  d2.apply(begin(d2.state));
  playTo(d2, 2250);
  d2.apply(replay(d2.state, 3000, d2.now));
  d2.state = { ...d2.state, replaying: false, replayKind: null }; // the clip ended, the video plays on
  d2.apply(answer(d2.state, pick(d2.state, true), 5800, d2.now)); // 95% of the line, but frozen at 25%
  expect(d2.eventsOf('hit')[0].judgement).toBe('perfect');
});

// ---- video, wait off ----

test('wait off: leaving a line with an open gap is a miss (late) and the combo breaks', () => {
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
  d.apply(answer(d.state, pick(d.state, false), 10500, d.now));
  expect(d.state.missedIds[6]).toBe(true);
  playTo(d, 18500);
  expect(d.state.cur).toBe(4);
  expect(d.state.lines[4].gaps).toEqual([{ pi: 1, status: null, judgement: null, retry: true }]);
  expect(d.state.active).toMatchObject({ li: 4, pi: 1, retry: true });
  expect(d.state.total).toBe(7);
  // answering it right clears it from the missed words
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, true), 18500, d.now));
  expect(d.state.missedIds[6]).toBeUndefined();
  expect(d.state.wordLog[6].got).toBe(true);
});

// ---- Listen and Mix ----

test('Listen hides the buttons until the pause; an answer before it is ignored; Listen waits even with Wait for me off', () => {
  const d = start(knowing({}), { mode: 'listen', wait: false });
  d.apply(begin(d.state));
  playTo(d, 2500);
  expect(modeOf(d.state, 0)).toBe('listen');
  expect(waitOn(d.state)).toBe(true);
  expect(choicesVisible(d.state)).toBe(false);
  const ignored = answer(d.state, 0, 2500, d.now);
  expect(ignored.state).toBe(d.state);
  expect(ignored.events).toEqual([]);
  playTo(d, 6500);
  expect(d.state.waiting).toBe(true);
  expect(choicesVisible(d.state)).toBe(true);
  expect(d.apply(answer(d.state, pick(d.state, true), 6500, d.now)).events[0]).toMatchObject({ type: 'hit', judgement: 'good' });
  // no video: no listening trick, the buttons show at once
  const t = startRound(song, knowing({}), base({ mode: 'listen', hasVideo: false })).state;
  expect(choicesVisible(t)).toBe(true);
  expect(waitOn(t)).toBe(true); // wait is on in base; the option decides without a video
  expect(waitOn({ ...t, wait: false })).toBe(false);
});

test('Mix: each gap line gets a type; Listen lines wait; without a video there is no Listen', () => {
  const video = startRound(song, knowing({}), base({ mode: 'mix', seed: 'mixed' })).state;
  const types = video.order.map((li) => video.lines[li].type);
  expect(new Set(types).size).toBeGreaterThan(1);
  expect(video.order.map((li) => modeOf(video, li))).toEqual(types);
  const text = startRound(song, knowing({}), base({ mode: 'mix', seed: 'mixed', hasVideo: false })).state;
  expect(text.order.every((li) => text.lines[li].type !== 'listen')).toBe(true);
  // a Mix listen line waits with Wait for me off, and a read line does not
  const listenLi = video.order.find((li) => video.lines[li].type === 'listen') as number;
  const readLi = video.order.find((li) => video.lines[li].type === 'read');
  expect(waitOn({ ...video, wait: false, cur: listenLi })).toBe(true);
  if (readLi != null) expect(waitOn({ ...video, wait: false, cur: readLi })).toBe(false);
});

// ---- Echo ----

test('Echo: a word answered earlier is paid +20 once when it is sung again; never a gap of its line', () => {
  const k = knowing({ 1: 'learning', 3: 'learning' });
  // line 0: gap あおぞら (1). Line 6 (あおぞら, ひかり): both learning; choose a seed where the gap is ひかり (pi 1), so あおぞら echoes.
  const seed = seedWhere(k, 'one', (g) => g[0]?.[0] === 0 && g[6]?.[0] === 1);
  const d = start(k, { seed });
  d.apply(begin(d.state));
  playTo(d, 2500);
  const wordId = d.state.active?.piece.wordId;
  expect(wordId).toBe(1);
  expect(echoCandidates(d.state, 6)).toEqual([]); // not answered yet
  d.apply(answer(d.state, pick(d.state, true), 2500, d.now));
  expect(d.state.answeredAt[1]).toBe(0);
  expect(echoCandidates(d.state, 6)).toEqual([0]);
  expect(echoCandidates(d.state, 0)).toEqual([]); // not in the line it was answered in
  const score = d.state.run.score;
  const combo = d.state.run.combo;
  const e = d.apply(fireEcho(d.state, 6, 0));
  expect(e.events).toEqual([{ type: 'echo', li: 6, pi: 0, points: 20 }]);
  expect(d.state.run.score).toBe(score + 20);
  expect(d.state.run.combo).toBe(combo);
  expect(d.state.run.echo).toBe(1);
  expect(d.state.echoed['6:0']).toBe(true);
  expect(echoCandidates(d.state, 6)).toEqual([]);
  expect(fireEcho(d.state, 6, 0).state).toBe(d.state); // once
  expect(fireEcho(d.state, 6, 1).state).toBe(d.state); // the gap of line 6 is no echo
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
  // wait is on: the line pauses at 6500+..; answer, resume, and the next tick after the line is done jumps ahead
  playTo(d, 10500);
  expect(d.state.waiting).toBe(true);
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, true), d.lyric, d.now));
  d.apply(finishWait(d.state));
  const jump = tick(d.state, 11000, d.now + 250);
  expect(jump.commands).toEqual([{ type: 'seek', lyricMs: 16500 }]);
  // throttled: no second jump within 1.5 s
  const again = tick(jump.state, 11250, d.now + 500);
  expect(again.commands).toEqual([]);
  // a retry round has no best
  expect(bestResult({ ...(first.state.end as NonNullable<RoundState['end']>), retry: true }, 0).isBest).toBe(false);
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
  expect(nextLine(d.state, d.now).state).toBe(d.state); // the gap is open
  expect(tick(d.state, 3000, d.now).state).toBe(d.state); // no video clock
  const s = d.apply(skipLine(d.state));
  expect(s.events[0]).toMatchObject({ type: 'miss', reason: 'late', li: 0 });
  expect(d.state.active).toBeNull();
  d.apply(nextLine(d.state, d.now));
  expect(d.state.cur).toBe(1);
  expect(d.state.active?.li).toBe(1);
  playText(d, () => true);
  expect(d.state.phase).toBe('review'); // the skipped word is reviewed
  expect(d.state.end?.miss).toBe(1);
});

test('text mode: the judgement goes by the time since the gap opened', () => {
  const quick = startRound(song, knowing({}), base({ hasVideo: false, nowMs: 5000 })).state;
  expect(answer(quick, pick(quick, true), null, 6000).events[0]).toMatchObject({ judgement: 'perfect' }); // 10%
  expect(answer(quick, pick(quick, true), null, 10000).events[0]).toMatchObject({ judgement: 'great' }); // 50%
  expect(answer(quick, pick(quick, true), null, 14000).events[0]).toMatchObject({ judgement: 'good' }); // 90%
});

// ---- the end: summary, rank, review ----

test('a perfect round: rank S, no review, the summary says what was right, nothing was saved', () => {
  const d = new Driver(startRound(song, knowing({}), base({ wait: false })).state);
  playVideo(d, () => true, true);
  expect(d.state.phase).toBe('ended');
  expect(d.eventsOf('finished')).toHaveLength(1);
  expect(d.eventsOf('ended')).toHaveLength(1);
  const end = d.state.end as NonNullable<RoundState['end']>;
  expect(end).toMatchObject({ rank: 'S', accuracy: 100, perfectRun: true, miss: 0, retry: false, shareBefore: d.state.shareBefore });
  expect(end.perfect + end.great + end.good).toBe(7);
  expect(end.maxCombo).toBe(7);
  expect(end.score).toBeGreaterThan(0);
  expect(end.rightWordIds).toHaveLength(7);
  expect(end.words.every((x) => x.got)).toBe(true);
  expect(d.commands.at(-1)).toEqual({ type: 'pause' });
  expect(d.state.active).toBeNull();
  expect(bestResult(end, 0)).toEqual({ isBest: true, best: end.score });
  expect(bestResult(end, end.score)).toEqual({ isBest: false, best: end.score });
  expect(bestResult(end, undefined).isBest).toBe(true);
});

test('a round with misses and slow answers: the review asks those words, Meaning style, 3 choices, then the end', () => {
  const d = new Driver(startRound(song, knowing({}), base()).state);
  // right at the pause (Good, but the video waited: not slow), except lines 3 and 5 wrong
  playVideo(d, (s) => s.active?.li !== 3 && s.active?.li !== 5);
  expect(d.state.phase).toBe('review');
  const end = d.state.end as NonNullable<RoundState['end']>;
  expect(end.miss).toBe(2);
  expect(end.rank).toBe('C');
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
  expect(answer(d.state, 0, null, d.now).state).toBe(d.state);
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
  expect(d.state.end?.rank).toBe('C');
  // finishing a running round by hand
  const running = startRound(song, knowing({}), base({ hasVideo: false })).state;
  const f = finish(running);
  expect(f.events[0]).toEqual({ type: 'finished' });
  expect(f.state.phase).toBe('ended'); // nothing was answered: no words to review
  expect(f.state.end).toMatchObject({ score: 0, rank: 'C', accuracy: 0, words: [] });
});

test('a Good answer while the video runs is a slow word: it is reviewed even though it was right', () => {
  const d = new Driver(startRound(song, knowing({}), base({ wait: false })).state);
  d.apply(begin(d.state));
  playTo(d, 5800);
  d.now += 1000;
  d.apply(answer(d.state, pick(d.state, true), 5800, d.now)); // 95% of line 0: Good, not waiting
  const id = d.eventsOf('hit')[0].wordId;
  expect(d.state.wordLog[id]).toMatchObject({ got: true, slow: true });
  d.apply(finish(d.state));
  expect(d.state.phase).toBe('review');
  expect(d.state.review?.ids).toContain(id);
  expect((d.state.end as NonNullable<RoundState['end']>).rightWordIds).toContain(id);
});

test('modes and options are carried in the state', () => {
  const modes: GapMode[] = ['read', 'listen', 'mix'];
  for (const mode of modes) {
    const s = startRound(song, knowing({}), base({ mode, level: 'all' })).state;
    expect(s.mode).toBe(mode);
    expect(s.level).toBe('all');
    expect(s.songId).toBe('invented-round');
  }
});

test("a doubtful word is no gap of a round, so neither a word of the end's review", () => {
  const unsure: FeedSong = { slug: 'unsure', lines: song.lines.map((l) => ({ ...l, pieces: l.pieces.map((p) => (p.wordId === 1 || p.wordId === 3 ? { ...p, uncertain: true as const } : p)) })) };
  const round = startRound(unsure, () => 'new', base({ level: 'all', hasVideo: false })).state;
  expect(Object.values(round.lines).flatMap((l) => l.gaps).length).toBeGreaterThan(0);
  for (const [li, l] of Object.entries(round.lines)) for (const g of l.gaps) expect(unsure.lines[Number(li)].pieces[g.pi].uncertain).toBeUndefined();
});
