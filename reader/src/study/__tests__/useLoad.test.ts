import { describe, expect, it } from 'vitest';

import { loadedPart, reloadOnReturn, STALE_AFTER_MS } from '../useLoad';

describe('a Study page coming back to the front', () => {
  const now = new Date(2026, 10, 24, 15, 0);

  it('keeps what it shows after a short look elsewhere on the same day', () => {
    expect(reloadOnReturn('2026-11-24', now.getTime() - 60_000, now)).toBe(false);
    expect(reloadOnReturn('2026-11-24', null, now)).toBe(false);
  });

  it('loads again on a new day, after a long while, or when it never loaded', () => {
    expect(reloadOnReturn('2026-11-23', now.getTime() - 60_000, now)).toBe(true);
    expect(reloadOnReturn('2026-11-24', now.getTime() - STALE_AFTER_MS, now)).toBe(true);
    expect(reloadOnReturn(null, null, now)).toBe(true);
  });

  it('hands a part of a loaded value on, and loading or a failure as they are', () => {
    expect(loadedPart({ state: 'ready', value: { hub: 1 } }, (v) => v.hub)).toEqual({ state: 'ready', value: 1 });
    expect(loadedPart({ state: 'loading' }, (v: { hub: number }) => v.hub)).toEqual({ state: 'loading' });
    expect(loadedPart({ state: 'failed', message: 'x' }, (v: { hub: number }) => v.hub)).toEqual({ state: 'failed', message: 'x' });
  });
});
