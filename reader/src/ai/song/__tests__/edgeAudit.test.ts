import { afterEach, expect, it, vi } from 'vitest';

import { DIGEST, ENGLISH, LINES, prepare, song, world } from './fakes';

/** The cases of an outside audit: a wrong price, a withheld line coming back, and a model tag switched mid-run. */

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  vi.unstubAllGlobals();
});

it('restoring the original model cannot publish results from a switched tag', async () => {
  const w = world();
  const req = song(LINES.slice(0, 2));
  w.server.answer = (t) => {
    if (t === LINES[0]) {
      w.server.digest = 'b'.repeat(64);
      return ENGLISH[t];
    }
    return 'This is a different model.';
  };
  expect((await prepare(w.jobs, req)).state).toBe('stale');
  w.server.digest = DIGEST;
  w.server.answer = (t) => ENGLISH[t];
  w.server.asked.length = 0;
  const replay = await prepare(w.boot(), req);
  expect(replay.rows[1]?.english).toBe(ENGLISH[LINES[1]]);
});

it('neighbor leakage withheld after new source English is not resurrected from an old revision', async () => {
  const w = world();
  const req = song(LINES.slice(0, 2));
  w.server.answer = (t) => (t === LINES[0] ? 'I was watching white clouds. The bird flies.' : 'The sky was cloudy.');
  const first = await prepare(w.jobs, req);
  expect(first.state).toBe('ready');
  req.rows[1].english = ENGLISH[LINES[1]];
  const rerun = await prepare(w.jobs, req);
  expect(rerun.unresolved).toBe(1);
  const reopened = await w.boot().status(req);
  expect(reopened.rows).toHaveLength(0);
});

it('the same amount check catches a changed price when quantity stays the same', async () => {
  const w = world();
  w.server.answer = () => '2 tickets cost 900 yen.';
  const r = await prepare(w.jobs, song(['切符は2枚で500円です。']));
  expect(r.rows).toHaveLength(0);
});

it('preserves the correct two quantities and requires no new generation on replay', async () => {
  const w = world();
  w.server.answer = () => '2 tickets cost 500 yen.';
  const req = song(['切符は2枚で500円です。']);
  const first = await prepare(w.jobs, req);
  expect(first.state).toBe('ready');
  expect(first.rows[0].english).toBe('2 tickets cost 500 yen.');
  expect((await prepare(w.boot(), req)).rows).toEqual(first.rows);
  expect(w.server.asked).toHaveLength(1);
});

it('unrelated human English protects only its own row', async () => {
  const w = world();
  const req = song(LINES.slice(0, 2));
  expect((await prepare(w.jobs, req)).state).toBe('ready');
  req.rows[1].english = 'Clouds filled the sky.';
  const second = await prepare(w.jobs, req);
  expect(second.rows).toEqual([{ index: 0, english: ENGLISH[LINES[0]] }]);
  expect(w.server.asked).toHaveLength(2);
});
