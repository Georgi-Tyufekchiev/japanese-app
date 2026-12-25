import {
  addEntry,
  closedEntry,
  freezeSeconds,
  MAX_ENTRIES,
  parseLog,
  parseMarker,
  redact,
  routeOf,
  screenName,
  shareText,
  sqlLabel,
  type ProblemEntry,
} from '../problemLog';

const entry = (over: Partial<ProblemEntry> = {}): ProblemEntry => ({
  at: '2026-12-25T18:00:00.000Z',
  kind: 'error',
  title: 'Error',
  screen: '/reels',
  detail: 'Error: no',
  version: '3.0.0',
  ...over,
});

test('a tick more than two seconds late is a freeze; a sleep of many minutes is not', () => {
  expect(freezeSeconds(0, 1000)).toBeNull();
  expect(freezeSeconds(0, 3000)).toBeNull();
  expect(freezeSeconds(0, 5000)).toBe(4);
  expect(freezeSeconds(0, 3_600_000)).toBeNull();
});

test('keys, addresses, queries and Japanese are taken out, and long text is cut', () => {
  const key = ['sk', 'proj', 'abcdefgh12345678'].join('-');
  const out = redact(`401 ${key} Bearer abc.def for a.b@example.co.uk at https://example.com/x?q=secret on 犬が走った。 end`);
  expect(out).toBe('401 [key] Bearer [key] for [email] at https://example.com/x?… on … end');
  expect(redact('x'.repeat(5000))).toHaveLength(1500);
});

test('a statement keeps its shape and loses its values', () => {
  expect(sqlLabel("SELECT *\n  FROM notes WHERE body = 'my note' AND id = ?")).toBe("SELECT * FROM notes WHERE body = '?' AND id = ?");
  expect(sqlLabel(`SELECT '${'secret '.repeat(200)}'`)).not.toContain('secret');
  expect(sqlLabel(`SELECT ${'a, '.repeat(100)}b`)).toHaveLength(120);
});

test('the same error within a minute is one entry with a count; freezes and later ones are their own', () => {
  let list = addEntry([], entry()).entries;
  list = addEntry(list, entry({ at: '2026-12-25T18:00:30.000Z' })).entries;
  expect(list).toEqual([entry({ count: 2 })]);
  list = addEntry(list, entry({ at: '2026-12-25T18:01:30.000Z' })).entries;
  expect(list).toHaveLength(2);
  const froze = entry({ kind: 'froze', title: 'Froze for 4 s', detail: undefined });
  expect(addEntry(addEntry(list, froze).entries, froze).entries).toHaveLength(4);
});

test('only the newest hundred are kept, newest first', () => {
  let list: ProblemEntry[] = [];
  for (let n = 0; n < MAX_ENTRIES + 5; n += 1) list = addEntry(list, entry({ detail: `Error: ${n}` })).entries;
  expect(list).toHaveLength(MAX_ENTRIES);
  expect(list[0].detail).toBe(`Error: ${MAX_ENTRIES + 4}`);
});

test('a marker left open is a death while in use; one that was away is not', () => {
  const marker = { screen: '/reels', since: entry().at, alive: entry().at, state: 'open' as const, trail: ['a'], version: '3.0.0' };
  expect(closedEntry(marker)).toMatchObject({ kind: 'closed', screen: '/reels', trail: ['a'] });
  expect(closedEntry({ ...marker, state: 'away' })).toBeNull();
});

test('a broken file reads as empty', () => {
  expect(parseLog('[{"at":')).toEqual([]);
  expect(parseLog('{}')).toEqual([]);
  expect(parseLog('[null, 1]')).toEqual([]);
  expect(parseMarker('nonsense')).toBeNull();
  expect(parseMarker('{"state":"open"}')).toBeNull();
});

test('screens are named by their route pattern', () => {
  expect(routeOf(['(tabs)', 'words', '[id]'])).toBe('/words/[id]');
  expect(routeOf(['(tabs)'])).toBe('/');
  expect(screenName('/over/word/[id]')).toBe('Word');
  expect(screenName('/something-new')).toBe('/something-new');
});

test('the shared text has the header and every entry', () => {
  const text = shareText([entry({ count: 3, trail: ['18:00:00 /reels'] })], ['KanjiApp 3.0.0', 'iOS 26 · iPhone']);
  expect(text).toContain('KanjiApp 3.0.0\niOS 26 · iPhone');
  expect(text).toContain('Error (3 times)\nReels (/reels)');
  expect(text).toContain('Before it:\n  18:00:00 /reels');
});
