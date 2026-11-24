import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { runtime: { connect: () => ({ disconnect: () => undefined }) } } }));

import { setDatabase } from '@/services/db/connection';
import { updateDrillSettings } from '@/services/db/drills';
import { getTodayPlan } from '@/services/db/today';
import { setLeitnerStatus, updateWritingSettings } from '@/services/db/writing';

import { engineDatabase } from '../../../db/engine';
import { openTestConnection } from '../../../db/__tests__/wasmSupport';
import { loadHub } from '../rounds';

// Today builds the rounds' facts from its plan (one loader for the page); Practice builds them from the queues.
describe("the rounds' facts", () => {
  beforeAll(async () => {
    const { engine } = await openTestConnection();
    setDatabase(engineDatabase(engine));
    await setLeitnerStatus('食'.codePointAt(0)!, 1);
    await setLeitnerStatus('水'.codePointAt(0)!, 2);
  });
  afterAll(() => setDatabase(null));

  const facts = (hub: Awaited<ReturnType<typeof loadHub>>) => ({
    counts: hub.counts,
    waiting: hub.waiting,
    dueElsewhere: hub.dueElsewhere,
    canLearnNew: hub.canLearnNew,
    started: hub.started,
  });

  it('are the same from the plan as from the queues', async () => {
    const now = new Date();
    const plan = await getTodayPlan(now);
    expect(facts(await loadHub(now, { plan }))).toEqual(facts(await loadHub(now)));
    expect((await loadHub(now, { plan })).counts.writing).toEqual(plan.writing);
  });

  it('count the kanji due outside a JLPT source, with or without the plan', async () => {
    await updateWritingSettings({ source: { kind: 'jlpt', level: 1 } });
    const now = new Date();
    const plan = await getTodayPlan(now);
    const fromPlan = await loadHub(now, { plan });
    expect(facts(fromPlan)).toEqual(facts(await loadHub(now)));
    expect(fromPlan.source).toEqual({ kind: 'jlpt', level: 1 });
    await updateWritingSettings({ source: { kind: 'all' } });
  });

  it("carry the drills' source, the Practice sheet's", async () => {
    expect((await loadHub()).drillSource).toEqual({ kind: 'started' });
    await updateDrillSettings({ source: { kind: 'mine' } });
    expect((await loadHub()).drillSource).toEqual({ kind: 'mine' });
  });
});
