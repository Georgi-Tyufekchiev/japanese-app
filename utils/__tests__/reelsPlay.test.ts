import {
  DOUBLE_TAP_MS,
  IDLE_PLAY,
  MIN_CLIP_MS,
  SEEK_GRACE_MS,
  classifyTap,
  effectiveOffsetMs,
  endTimerDelay,
  formatOffset,
  msUntilClipEnd,
  nudgeOffsetMs,
  offsetForLineNow,
  pieceChars,
  playStep,
  posterGone,
  reelClip,
  sweepFractionAt,
  sweepNeedsSync,
  timingUnsure,
  type PlayEvent,
  type PlayState,
  type ReelClip,
} from '../reelsPlay';

// Invented timings only.
const lines = [
  { tMs: 10_000 },
  { tMs: 14_000 },
  { tMs: 15_000 },
  { tMs: null },
];

describe('reelClip', () => {
  it('shifts the clip by the offset and keeps the line start for the sweep', () => {
    const c = reelClip(lines, 0, 2000, 10) as ReelClip;
    // clipSpan: the line is 10 s .. 14 s; offset 2 s, 0.6 s before, 0.8 s after
    expect(c.startMs).toBe(11_400);
    expect(c.endMs).toBe(16_300);
    expect(c.lineStartMs).toBe(12_000);
    // the line's own span is 4 s; 10 kana take 3.5 s at most
    expect(c.sweepMs).toBe(3500);
  });

  it('spreads the sweep over about a third of a second a kana, within the line', () => {
    expect((reelClip(lines, 0, 0, 4) as ReelClip).sweepMs).toBe(2500);
    expect((reelClip(lines, 0, 0, 9) as ReelClip).sweepMs).toBe(3150);
    expect((reelClip(lines, 0, 0, 20) as ReelClip).sweepMs).toBe(4000);
    // a short line (1 s) cannot sweep longer than it lasts
    expect((reelClip(lines, 1, 0, 20) as ReelClip).sweepMs).toBe(1000);
  });

  it('never starts before the video does', () => {
    const c = reelClip(lines, 0, -9800, 5) as ReelClip;
    expect(c.startMs).toBe(0);
  });

  it('is null for a line without timing, an unknown line and a clip under a second', () => {
    expect(reelClip(lines, 3, 0, 5)).toBeNull();
    expect(reelClip(lines, 9, 0, 5)).toBeNull();
    expect(MIN_CLIP_MS).toBe(1000);
    expect(reelClip(lines, 0, -100_000, 5)).toBeNull(); // the whole clip is before the video's start
  });
});

describe('offsets', () => {
  it('does not trust a long difference: the extra may be an outro or another cut', () => {
    expect(effectiveOffsetMs(null, 222, 200)).toBe(0);
  });

  it('uses the stored offset, else the one the video length suggests, else none', () => {
    expect(effectiveOffsetMs(1500, 250, 200)).toBe(1500);
    expect(effectiveOffsetMs(null, 212.04, 200)).toBe(12_000);
    expect(effectiveOffsetMs(undefined, 212.04, 200)).toBe(12_000);
    expect(effectiveOffsetMs(null, null, 200)).toBe(0);
    expect(effectiveOffsetMs(null, 200.5, 200)).toBe(0); // under 1.5 s longer: not an intro
    expect(effectiveOffsetMs(null, 300, 200)).toBe(0); // over 40 s longer: another video
    expect(effectiveOffsetMs(0, 212.04, 200)).toBe(0); // the learner chose 0: the video's length is not asked
  });

  it('"This line is now" puts the line start at the video time, in tenths of a second', () => {
    expect(offsetForLineNow(23_456, 10_000)).toBe(13_500);
    expect(offsetForLineNow(5000, 10_000)).toBe(-5000);
  });

  it('nudges by half a second and shows it', () => {
    expect(nudgeOffsetMs(1000, 500)).toBe(1500);
    expect(nudgeOffsetMs(0, -500)).toBe(-500);
    expect(formatOffset(1500)).toBe('+1.5 s');
    expect(formatOffset(-500)).toBe('-0.5 s');
    expect(formatOffset(0)).toBe('0 s');
  });

  it('counts the letters of a line', () => {
    expect(pieceChars([{ surface: 'ありがとう' }, { surface: '😀' }])).toBe(6);
  });
});

const clip: ReelClip = { startMs: 20_000, endMs: 24_000, lineStartMs: 20_300, sweepMs: 3000 };

/** Runs events through the state machine; returns the last state and every pause / meet it asked for. */
function run(events: PlayEvent[], from: PlayState = IDLE_PLAY) {
  let state = from;
  let pauses = 0;
  let meets = 0;
  for (const event of events) {
    const step = playStep(state, event);
    state = step.state;
    if (step.pause) pauses++;
    if (step.meet) meets++;
  }
  return { state, pauses, meets };
}

const start = (now: number, fresh = true): PlayEvent => ({ type: 'start', now, fresh });
const time = (ms: number, now: number): PlayEvent => ({ type: 'time', ms, now, clip });

describe('timingUnsure', () => {
  it('is never unsure with a stored offset (0 included) or an unknown video length', () => {
    expect(timingUnsure(0, 260, 200)).toBe(false);
    expect(timingUnsure(1500, 260, 200)).toBe(false);
    for (const sec of [null, undefined, 0]) expect(timingUnsure(null, sec, 200)).toBe(false);
  });

  it('is unsure from 1.5 s of difference, longer or shorter, however large', () => {
    expect(timingUnsure(null, 201.4, 200)).toBe(false);
    expect(timingUnsure(null, 198.6, 200)).toBe(false);
    expect(timingUnsure(null, 201.5, 200)).toBe(true);
    expect(timingUnsure(undefined, 198.5, 200)).toBe(true);
    expect(timingUnsure(null, 201.6, 200.1)).toBe(true); // 1.5 exactly, whatever the floats say
    expect(timingUnsure(null, 212, 200)).toBe(true); // shifted by a guess
    expect(timingUnsure(null, 260, 200)).toBe(true); // too long to shift: 0 is used
    expect(timingUnsure(null, 140, 200)).toBe(true);
  });
});

describe('playStep: swipe, seek, play, clip end, pause', () => {
  it('waits in seeking until the player really plays inside the clip', () => {
    // the player still says playing from the last card, and its old time is far away
    const r = run([{ type: 'state', state: 'playing' }, start(1000), time(5000, 1300), time(20_100, 1400), time(20_100, 1000 + SEEK_GRACE_MS - 1)]);
    expect(r.state.phase).toBe('seeking');
    expect(posterGone(r.state)).toBe(false);
    const ok = run([{ type: 'state', state: 'playing' }, start(1000), time(20_100, 1000 + SEEK_GRACE_MS)]);
    expect(ok.state.phase).toBe('playing');
    expect(posterGone(ok.state)).toBe(true);
  });

  it('does not play while the player is not playing', () => {
    const r = run([{ type: 'state', state: 'buffering' }, start(0), time(20_200, 2000)]);
    expect(r.state.phase).toBe('seeking');
  });

  it('pauses at the clip end and meets once', () => {
    const r = run([{ type: 'state', state: 'playing' }, start(0), time(20_300, 800), time(23_900, 4000), time(24_050, 4200), time(24_300, 4400)]);
    expect(r.state.phase).toBe('ended');
    expect(r.pauses).toBe(1);
    expect(r.meets).toBe(1);
    expect(posterGone(r.state)).toBe(false); // a video at rest shows YouTube's own button: the poster covers it
  });

  it('Replay on the same card gives no second meet; a new card does', () => {
    const first = run([{ type: 'state', state: 'playing' }, start(0), time(20_300, 800), time(24_100, 4000)]);
    expect(first.meets).toBe(1);
    const again = run([{ type: 'state', state: 'playing' }, start(5000, false), time(20_300, 5800), time(24_100, 9000)], first.state);
    expect(again.meets).toBe(0);
    expect(again.pauses).toBe(1);
    const fresh = run([{ type: 'state', state: 'playing' }, start(10_000, true), time(20_300, 10_800), time(24_100, 14_000)], again.state);
    expect(fresh.meets).toBe(1);
  });

  it('with loop it goes round: no pause, one meet, the picture stays, and the old end reported late says nothing', () => {
    const loop = (ms: number, now: number): PlayEvent => ({ type: 'time', ms, now, clip, loop: true });
    const playing = run([{ type: 'state', state: 'playing' }, start(0), loop(20_300, 800)]).state;
    const round = playStep(playing, { type: 'time', ms: 24_050, now: 4600, clip, loop: true });
    expect(round).toMatchObject({ pause: false, meet: true, again: true });
    expect(posterGone(round.state)).toBe(true);
    const late = playStep(round.state, { type: 'time', ms: 24_060, now: 4700, clip, loop: true });
    expect(late).toEqual({ state: round.state, pause: false, meet: false });
    const second = playStep(round.state, { type: 'time', ms: 24_050, now: 8700, clip, loop: true });
    expect(second).toMatchObject({ meet: false, again: true });
    // the learner opened a word meanwhile: this round is the last
    expect(playStep(round.state, { type: 'time', ms: 24_050, now: 8700, clip })).toMatchObject({ pause: true, meet: false, state: { phase: 'ended' } });
  });

  it('a seek that has not landed (the old time past the clip end) does not end the clip', () => {
    const r = run([{ type: 'state', state: 'playing' }, start(0), time(90_000, 100), time(90_000, 900)]);
    expect(r.state.phase).toBe('seeking');
    expect(r.pauses).toBe(0);
  });

  it('the video ending inside the clip ends the clip too', () => {
    const r = run([{ type: 'state', state: 'playing' }, start(0), time(20_300, 800), { type: 'state', state: 'ended' }]);
    expect(r.state.phase).toBe('ended');
    expect(r.meets).toBe(1);
  });

  it('covers the video again when it stops by itself, not while it buffers', () => {
    const playing = run([{ type: 'state', state: 'playing' }, start(0), time(20_300, 800)]).state;
    expect(posterGone(run([{ type: 'state', state: 'buffering' }], playing).state)).toBe(true);
    const paused = run([{ type: 'state', state: 'paused' }], playing).state;
    expect(posterGone(paused)).toBe(false);
    expect(posterGone(run([{ type: 'state', state: 'buffering' }], paused).state)).toBe(false);
    expect(posterGone(run([{ type: 'state', state: 'playing' }], paused).state)).toBe(true);
  });

  it('ignores time with no clip (no video, no timing) and in the ended phase', () => {
    expect(playStep(IDLE_PLAY, { type: 'time', ms: 1, now: 5, clip: null }).state).toBe(IDLE_PLAY);
    const ended = run([{ type: 'state', state: 'playing' }, start(0), time(20_300, 800), time(24_100, 900)]).state;
    expect(run([time(30_000, 2000)], ended).pauses).toBe(0);
  });
});

describe('msUntilClipEnd', () => {
  const clip = { startMs: 9700, endMs: 15_000, lineStartMs: 10_000, sweepMs: 3000 };
  it('is the time from the last report to the clip end, never below 0', () => {
    expect(msUntilClipEnd(14_800, clip)).toBe(200);
    expect(msUntilClipEnd(10_000, clip)).toBe(5000);
    expect(msUntilClipEnd(15_000, clip)).toBe(0);
    expect(msUntilClipEnd(16_200, clip)).toBe(0);
  });

  it('sets the pause timer only when the end is near, so a stalled video is not paused early', () => {
    expect(endTimerDelay(14_800, clip)).toBe(200);
    expect(endTimerDelay(14_400, clip)).toBe(600);
    expect(endTimerDelay(14_399, clip)).toBeNull();
    expect(endTimerDelay(15_300, clip)).toBe(0);
  });
});

describe('sweep', () => {
  it('is the part of the line sung, 0..1', () => {
    expect(sweepFractionAt(20_000, clip)).toBe(0);
    expect(sweepFractionAt(21_800, clip)).toBeCloseTo(0.5);
    expect(sweepFractionAt(30_000, clip)).toBe(1);
  });

  it('is started again only when the video drifts from the animation', () => {
    expect(sweepNeedsSync(null, 0.2, 0, 3000)).toBe(true);
    const anchor = { fraction: 0.2, at: 1000 };
    // 600 ms later the animation stands at 0.4; the video says 0.42: fine, 0.7: out of step
    expect(sweepNeedsSync(anchor, 0.42, 1600, 3000)).toBe(false);
    expect(sweepNeedsSync(anchor, 0.7, 1600, 3000)).toBe(true);
  });
});

describe('classifyTap', () => {
  const tap = (piece: number, at: number, card = 0) => ({ card, piece, at });
  it('a second tap on the same word within 300 ms is a double tap', () => {
    expect(classifyTap(tap(2, 1000), tap(2, 1000 + DOUBLE_TAP_MS))).toBe('double');
    expect(classifyTap(tap(2, 1000), tap(2, 1000 + DOUBLE_TAP_MS + 1))).toBe('single');
  });
  it('another word, another card or no earlier tap is a single tap', () => {
    expect(classifyTap(tap(2, 1000), tap(3, 1100))).toBe('single');
    expect(classifyTap(tap(2, 1000, 0), tap(2, 1100, 1))).toBe('single');
    expect(classifyTap(null, tap(2, 1100))).toBe('single');
  });
});
