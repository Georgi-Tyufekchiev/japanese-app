import { describe, expect, it } from 'vitest';

import {
  emptyWatchLog,
  MAX_ENTRIES,
  minutesByDay,
  showSummaries,
  validateWatchLog,
  withComprehension,
  withWatched,
  type WatchSource,
} from '../watchLog';

const a: WatchSource = { site: 'youtube', videoId: 'aaa', title: 'Episode 1', show: 'Show' };
const b: WatchSource = { site: 'youtube', videoId: 'bbb', title: 'Episode 2', show: 'Show' };

describe('watch log', () => {
  it('adds playing time per day and ignores nothing-to-add', () => {
    let log = withWatched(emptyWatchLog(), a, '2026-11-01', 30, '2026-11-01T10:00:00Z');
    log = withWatched(log, a, '2026-11-01', 90, '2026-11-01T10:05:00Z');
    log = withWatched(log, a, '2026-11-02', 60, '2026-11-02T10:00:00Z');
    expect(withWatched(log, a, '2026-11-02', 0, 'x')).toBe(log);
    expect([...minutesByDay(log)]).toEqual([['2026-11-01', 2], ['2026-11-02', 1]]);
    expect(log.entries['youtube:aaa'].firstAt).toBe('2026-11-01T10:00:00Z');
  });

  it('keeps the latest comprehension and never more known than words', () => {
    let log = withComprehension(emptyWatchLog(), a, 100, 40, '2026-11-01T10:00:00Z');
    log = withComprehension(log, a, 100, 55, '2026-11-08T10:00:00Z');
    expect(log.entries['youtube:aaa']).toMatchObject({ words: 100, known: 55 });
    expect(withComprehension(log, a, 0, 0, 'x')).toBe(log);
    expect(withComprehension(log, a, 10, 99, 'x').entries['youtube:aaa'].known).toBe(10);
  });

  it('summarises a show over its episodes in the order first watched', () => {
    let log = withComprehension(emptyWatchLog(), b, 50, 40, '2026-11-02T00:00:00Z');
    log = withComprehension(log, a, 100, 50, '2026-11-01T00:00:00Z');
    log = withWatched(log, a, '2026-11-01', 600, '2026-11-01T00:10:00Z');
    expect(showSummaries(log)).toEqual([
      { show: 'Show', minutes: 10, episodes: [{ title: 'Episode 1', percent: 50 }, { title: 'Episode 2', percent: 80 }] },
    ]);
  });

  it('forgets the longest-unwatched videos past the cap', () => {
    let log = emptyWatchLog();
    for (let i = 0; i <= MAX_ENTRIES; i++)
      log = withWatched(log, { ...a, videoId: `v${i}` }, '2026-11-01', 1, `2026-11-01T00:00:${String(i).padStart(4, '0')}Z`);
    expect(Object.keys(log.entries)).toHaveLength(MAX_ENTRIES);
    expect(log.entries['youtube:v0']).toBeUndefined();
  });

  it('survives a round trip and drops damaged entries', () => {
    const log = withComprehension(withWatched(emptyWatchLog(), a, '2026-11-01', 5, 't'), a, 10, 4, 't');
    expect(validateWatchLog(JSON.parse(JSON.stringify(log)))).toEqual(log);
    const damaged = validateWatchLog({ version: 1, entries: { x: { site: 1 }, ...log.entries } });
    expect(Object.keys(damaged.entries)).toEqual(['youtube:aaa']);
    expect(() => validateWatchLog({ version: 3 })).toThrow();
  });
});
