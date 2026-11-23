import { describe, expect, it } from 'vitest';

import { API_LIMITS, checkApiRequest, checkSqlRequest } from '../protocol';

describe('the api level (pc-reader.md 6.3, 10.3)', () => {
  it('accepts the overlay calls with their arguments', () => {
    expect(checkApiRequest({ id: 1, kind: 'api', call: 'breakdown', lines: ['今日は。', ''] })).toEqual({
      id: 1,
      kind: 'api',
      call: 'breakdown',
      lines: ['今日は。', ''],
    });
    expect(checkApiRequest({ id: 2, kind: 'api', call: 'knowledge', wordIds: [1234500, 99] }).call).toBe('knowledge');
    expect(checkApiRequest({ id: 3, kind: 'api', call: 'setKnown', wordId: 1234500, known: true }).call).toBe('setKnown');
  });

  it('keeps only the arguments it knows', () => {
    const request = checkApiRequest({ id: 1, kind: 'api', call: 'setKnown', wordId: 5, known: false, sql: 'DROP TABLE x' });
    expect(request).toEqual({ id: 1, kind: 'api', call: 'setKnown', wordId: 5, known: false });
  });

  it('refuses unknown calls, SQL, bad arguments and oversized tracks', () => {
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'exec', sql: 'DELETE FROM srs_cards' })).toThrow('Unknown call');
    expect(() => checkApiRequest({ id: 1, kind: 'sql', op: 'run', sql: 'DELETE FROM srs_cards', params: [] })).toThrow();
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'knowledge', wordIds: ['1; DROP'] })).toThrow();
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'knowledge', wordIds: [-1] })).toThrow();
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'setKnown', wordId: 5, known: 'yes' })).toThrow();
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'breakdown', lines: ['x'.repeat(API_LIMITS.lineChars + 1)] })).toThrow();
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'breakdown', lines: new Array(API_LIMITS.lines + 1).fill('a') })).toThrow();
    expect(() => checkApiRequest(null)).toThrow();
  });

  it('checks "Save to…": a word, list ids, and a list name of reasonable length', () => {
    expect(checkApiRequest({ id: 1, kind: 'api', call: 'places', wordIds: [1234500] }).call).toBe('places');
    expect(checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [1234500, 99], myWords: true, listIds: [3], newList: 'Enjoy Japanese · words', line: null })).toEqual({
      id: 1,
      kind: 'api',
      call: 'save',
      wordIds: [1234500, 99],
      myWords: true,
      listIds: [3],
      newList: 'Enjoy Japanese · words',
      line: null,
    });
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: true, listIds: ['x'], newList: null })).toThrow('Bad lists');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: true, listIds: [], newList: '   ' })).toThrow('Bad list name');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: true, listIds: [], newList: 'x'.repeat(81) })).toThrow('Bad list name');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: 'yes', listIds: [], newList: null })).toThrow('Bad words');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [], myWords: true, listIds: [], newList: null })).toThrow('Bad words');
  });

  it('keeps a line with one word, its fields checked', () => {
    const line = { text: '昨日は映画を見た。', translation: 'I saw a movie.', sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: 'Enjoy', startMs: 1000, endMs: 2500 };
    const save = (extra: object) => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: true, listIds: [], newList: null, ...extra });
    expect(save({ line: { ...line, extra: 'dropped' } })).toMatchObject({ line });
    expect((save({ line: { ...line, extra: 'dropped' } }) as { line: object }).line).not.toHaveProperty('extra');
    expect(() => save({ wordIds: [5, 6], line })).toThrow('one word');
    expect(() => save({ line: { ...line, sourceKind: 'evil' } })).toThrow('source');
    expect(() => save({ line: { ...line, sourceRef: '"><script>' } })).toThrow('source');
    expect(() => save({ line: { ...line, text: '' } })).toThrow('text');
    expect(() => save({ line: { ...line, endMs: 500 } })).toThrow('times');
  });

  it('mines a line on its own, its fields checked, and takes one back by its key', () => {
    const line = { text: '昨日は映画を見た。', translation: '', sourceKind: 'netflix', sourceRef: '81651201', sourceTitle: 'A show', startMs: 1000, endMs: 2500 };
    expect(checkApiRequest({ id: 1, kind: 'api', call: 'saveLine', line })).toMatchObject({ id: 1, kind: 'api', call: 'saveLine', line: { text: line.text, sourceKind: 'netflix', startMs: 1000 } });
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'saveLine', line: { ...line, text: '' } })).toThrow('text');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'saveLine', line: null })).toThrow();
    expect(checkApiRequest({ id: 2, kind: 'api', call: 'deleteLine', key: 'netflix:81651201:1000:line:abc' })).toMatchObject({ key: 'netflix:81651201:1000:line:abc' });
    expect(() => checkApiRequest({ id: 2, kind: 'api', call: 'deleteLine', key: '' })).toThrow('Bad line');
    expect(() => checkApiRequest({ id: 2, kind: 'api', call: 'deleteLine', key: 'x'.repeat(301) })).toThrow('Bad line');
  });

  it('asks for the lines mined from one video by a known source and a plain reference', () => {
    expect(checkApiRequest({ id: 3, kind: 'api', call: 'minedKeys', sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', extra: 1 })).toEqual({
      id: 3,
      kind: 'api',
      call: 'minedKeys',
      sourceKind: 'youtube',
      sourceRef: 'IxcAKhB3_HI',
    });
    expect(() => checkApiRequest({ id: 3, kind: 'api', call: 'minedKeys', sourceKind: 'tv', sourceRef: 'IxcAKhB3_HI' })).toThrow('Bad source');
    expect(() => checkApiRequest({ id: 3, kind: 'api', call: 'minedKeys', sourceKind: 'youtube', sourceRef: "x' OR 1" })).toThrow('Bad source');
    expect(() => checkApiRequest({ id: 3, kind: 'api', call: 'minedKeys', sourceKind: 'youtube', sourceRef: 'x'.repeat(201) })).toThrow('Bad source');
  });

  it('keeps a line’s clip only as base64 text, for a key, within the size', () => {
    const ok = checkApiRequest({ id: 1, kind: 'api', call: 'saveClip', key: 'youtube:abcdefghijk:1000:line:abc', data: 'GkXfow==' });
    expect(ok).toMatchObject({ call: 'saveClip', key: 'youtube:abcdefghijk:1000:line:abc', data: 'GkXfow==' });
    for (const data of ['', 'not base64!', '<img onerror=x>', 5, 'A'.repeat(400_001)]) {
      expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'saveClip', key: 'k', data })).toThrow('Bad clip');
    }
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'saveClip', key: '', data: 'AAAA' })).toThrow('Bad line');
    expect(checkApiRequest({ id: 1, kind: 'api', call: 'getClip', key: 'k' })).toMatchObject({ call: 'getClip', key: 'k' });
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'getClip', key: 'x'.repeat(301) })).toThrow('Bad line');
  });

  it('marks many words at once, within a bulk action’s size', () => {
    expect(checkApiRequest({ id: 1, kind: 'api', call: 'setKnownMany', wordIds: [5, 6], known: true })).toEqual({
      id: 1,
      kind: 'api',
      call: 'setKnownMany',
      wordIds: [5, 6],
      known: true,
    });
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'setKnownMany', wordIds: new Array(API_LIMITS.bulkWords + 1).fill(5), known: true })).toThrow();
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'setKnownMany', wordIds: [5], known: 1 })).toThrow();
  });

  it('an api call is never mistaken for SQL', () => {
    expect(() => checkSqlRequest({ id: 1, kind: 'api', call: 'breakdown', lines: [] })).toThrow();
  });
});
