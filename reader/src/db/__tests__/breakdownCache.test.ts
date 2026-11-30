import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('__BUILD_ID__', 'test');

/** A minimal IndexedDB whose open fails the first `failures` times, then gives an empty store. */
function fakeIndexedDb(failures: number) {
  let opens = 0;
  const store = { get: () => request(undefined), put: () => request(undefined), count: () => request(0), createIndex: () => undefined };
  function request<T>(value: T) {
    const r: { result: T; onsuccess?: () => void } = { result: value };
    queueMicrotask(() => r.onsuccess?.());
    return r;
  }
  return {
    opens: () => opens,
    indexedDB: {
      open: () => {
        opens += 1;
        const failing = opens <= failures;
        const r: { result: unknown; error: Error | null; onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void } = {
          result: { createObjectStore: () => store, transaction: () => ({ objectStore: () => store }) },
          error: failing ? new Error('blocked') : null,
        };
        queueMicrotask(() => (failing ? r.onerror?.() : r.onsuccess?.()));
        return r;
      },
    },
  };
}

describe('the breakdown cache opens its database', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('tries again after a failed open instead of staying off', async () => {
    vi.stubGlobal('__BUILD_ID__', 'test');
    const fake = fakeIndexedDb(1);
    vi.stubGlobal('indexedDB', fake.indexedDB);
    const { cachedBreakdown } = await import('../breakdownCache');
    const compute = vi.fn(async () => []);
    // The lookup's open fails; the save that follows asks again, and with no memoised failure it gets a database.
    await cachedBreakdown(['a'], compute);
    await new Promise((r) => setTimeout(r, 0));
    expect(fake.opens()).toBe(2);
    await cachedBreakdown(['b'], compute);
    expect(fake.opens()).toBe(2); // the second open is kept
  });
});
