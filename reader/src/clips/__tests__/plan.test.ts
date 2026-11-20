import { describe, expect, it } from 'vitest';

import { CLIP_LIMITS, ClipPlanner, ClipRing, clipWindow, type PlanStep, type PlannerCue } from '../plan';

const cues: PlannerCue[] = [
  { startMs: 1000, endMs: 3000 },
  { startMs: 3200, endMs: 5000 },
  { startMs: 20_000, endMs: 22_000 },
];

/** Plays from `from` to `to` (video ms) at one tick per 40 ms of both clocks. */
function play(planner: ClipPlanner, list: PlannerCue[], from: number, to: number, extra: Partial<{ rate: number; ad: boolean; playing: boolean }> = {}) {
  const steps: PlanStep[] = [];
  for (let t = from; t <= to; t += 40) steps.push(...planner.tick(list, { timeMs: t, wallMs: t, playing: true, rate: 1, ad: false, ...extra }));
  return steps;
}

describe('a line’s recording window', () => {
  it('runs from the end of the line before, at most 800 ms and at least 100 ms ahead, to 300 ms after the line', () => {
    expect(clipWindow(cues, 0)).toEqual({ fromMs: 200, toMs: 3300 });
    // 3000 is the line before's end: the window starts there, 200 ms ahead of 3200.
    expect(clipWindow(cues, 1)).toEqual({ fromMs: 3000, toMs: 5300 });
    // A long gap: no more than 800 ms before.
    expect(clipWindow(cues, 2)).toEqual({ fromMs: 19_200, toMs: 22_300 });
  });

  it('is never later than 100 ms before the line, nor before 0', () => {
    expect(clipWindow([{ startMs: 50, endMs: 900 }], 0)).toEqual({ fromMs: 0, toMs: 1200 });
    expect(clipWindow([{ startMs: 0, endMs: 1000 }, { startMs: 1000, endMs: 2000 }], 1)).toEqual({ fromMs: 900, toMs: 2300 });
  });

  it('is none for a line of more than the longest window, or an index that is not there', () => {
    expect(clipWindow([{ startMs: 0, endMs: CLIP_LIMITS.maxMs }], 0)).toBeNull();
    expect(clipWindow(cues, 9)).toBeNull();
  });
});

describe('the planner', () => {
  it('starts a recording at the start of its window and finishes it after the line, line by line', () => {
    const steps = play(new ClipPlanner(), cues, 0, 6000);
    expect(steps).toEqual([
      { kind: 'start', index: 0 },
      { kind: 'start', index: 1 },
      { kind: 'finish', index: 0 },
      { kind: 'finish', index: 1 },
    ]);
  });

  it('runs two recordings together where windows overlap, and does not start a line twice', () => {
    const planner = new ClipPlanner();
    const steps = play(planner, cues, 0, 3100);
    expect(steps.filter((s) => s.kind === 'start').map((s) => s.index)).toEqual([0, 1]);
    expect(play(planner, cues, 3120, 3400)).toEqual([{ kind: 'finish', index: 0 }]);
  });

  it('throws a recording away when the video is sped up, showing an ad, or jumps', () => {
    for (const change of [{ rate: 1.5 }, { ad: true }]) {
      const planner = new ClipPlanner();
      play(planner, cues, 0, 1500);
      expect(play(planner, cues, 1540, 1580, change)).toContainEqual({ kind: 'discard', index: 0 });
      // Resumed in the middle of the line: not started again half way in.
      expect(play(planner, cues, 1620, 3400).filter((s) => s.index === 0)).toEqual([]);
    }
    const planner = new ClipPlanner();
    play(planner, cues, 0, 1500);
    expect(planner.tick(cues, { timeMs: 100, wallMs: 1540, playing: true, rate: 1, ad: false })).toContainEqual({ kind: 'discard', index: 0 });
  });

  it('holds a recording through a pause in the line and goes on when the video plays on from there', () => {
    const planner = new ClipPlanner();
    play(planner, cues, 0, 1500);
    // A word looked up: the video waits at 1540 for two seconds of real time.
    const paused: PlanStep[] = [];
    for (let wall = 1540; wall <= 3540; wall += 40) paused.push(...planner.tick(cues, { timeMs: 1540, wallMs: wall, playing: false, rate: 1, ad: false }));
    expect(paused).toEqual([{ kind: 'hold', index: 0 }]);
    const on: PlanStep[] = [];
    for (let t = 1580, wall = 3580; t <= 3400; t += 40, wall += 40) on.push(...planner.tick(cues, { timeMs: t, wallMs: wall, playing: true, rate: 1, ad: false }));
    expect(on.filter((s) => s.index === 0)).toEqual([
      { kind: 'resume', index: 0 },
      { kind: 'finish', index: 0 },
    ]);
  });

  it('finishes a recording at once when the video pauses after its line was said (auto-pause)', () => {
    const planner = new ClipPlanner();
    play(planner, cues, 0, 3040);
    expect(planner.tick(cues, { timeMs: 3040, wallMs: 3080, playing: false, rate: 1, ad: false })).toContainEqual({ kind: 'finish', index: 0 });
  });

  it('throws a held recording away when the video is seeked during the pause', () => {
    const planner = new ClipPlanner();
    play(planner, cues, 0, 1500);
    planner.tick(cues, { timeMs: 1540, wallMs: 1540, playing: false, rate: 1, ad: false });
    expect(planner.tick(cues, { timeMs: 900, wallMs: 1580, playing: false, rate: 1, ad: false })).toContainEqual({ kind: 'discard', index: 0 });
    // Played on from the new place, mid-window: not resumed.
    expect(planner.tick(cues, { timeMs: 940, wallMs: 1620, playing: true, rate: 1, ad: false }).filter((s) => s.kind === 'resume')).toEqual([]);
  });

  it('records a line again when the video is played from before its window', () => {
    const planner = new ClipPlanner();
    play(planner, cues, 0, 1500);
    planner.tick(cues, { timeMs: 100, wallMs: 1540, playing: true, rate: 1, ad: false });
    const again = [];
    for (let t = 140, wall = 1580; t <= 3500; t += 40, wall += 40) again.push(...planner.tick(cues, { timeMs: t, wallMs: wall, playing: true, rate: 1, ad: false }));
    expect(again.filter((s) => s.kind === 'finish').map((s) => s.index)).toEqual([0]);
  });

  it('does not start on a seek that lands inside the line', () => {
    const planner = new ClipPlanner();
    planner.tick(cues, { timeMs: 0, wallMs: 0, playing: true, rate: 1, ad: false });
    const steps: PlanStep[] = [];
    // The video's clock is at 2000 after 40 ms of real time, then plays on.
    for (let i = 1; i <= 40; i++) steps.push(...planner.tick(cues, { timeMs: 1960 + i * 40, wallMs: i * 40, playing: true, rate: 1, ad: false }));
    expect(steps.some((s) => s.index === 0 && s.kind !== 'discard')).toBe(false);
  });

  it('does not mistake a slow tick for a jump when the video kept playing', () => {
    const planner = new ClipPlanner();
    play(planner, cues, 0, 1500);
    // The tab was throttled: one tick a second later, in both clocks.
    const steps = planner.tick(cues, { timeMs: 2540, wallMs: 2580, playing: true, rate: 1, ad: false });
    expect(steps).not.toContainEqual({ kind: 'discard', index: 0 });
  });

  it('answers the recordings to throw away when reset', () => {
    const planner = new ClipPlanner();
    play(planner, cues, 0, 1500);
    expect(planner.reset()).toEqual([{ kind: 'discard', index: 0 }]);
  });
});

describe('the ring', () => {
  it('keeps the last ten and replaces a line recorded again', () => {
    const ring = new ClipRing<number>();
    for (let i = 0; i < 12; i++) ring.set(`l${i}`, i);
    expect(ring.size).toBe(CLIP_LIMITS.keep);
    expect(ring.get('l0')).toBeUndefined();
    expect(ring.get('l2')).toBe(2);
    ring.set('l2', 99);
    ring.set('l12', 12);
    expect(ring.get('l2')).toBe(99);
    expect(ring.get('l3')).toBeUndefined();
  });
});
