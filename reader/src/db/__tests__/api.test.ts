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
    expect(checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [1234500, 99], myWords: true, listIds: [3], newList: 'Enjoy Japanese · words' })).toEqual({
      id: 1,
      kind: 'api',
      call: 'save',
      wordIds: [1234500, 99],
      myWords: true,
      listIds: [3],
      newList: 'Enjoy Japanese · words',
    });
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: true, listIds: ['x'], newList: null })).toThrow('Bad lists');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: true, listIds: [], newList: '   ' })).toThrow('Bad list name');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: true, listIds: [], newList: 'x'.repeat(81) })).toThrow('Bad list name');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [5], myWords: 'yes', listIds: [], newList: null })).toThrow('Bad words');
    expect(() => checkApiRequest({ id: 1, kind: 'api', call: 'save', wordIds: [], myWords: true, listIds: [], newList: null })).toThrow('Bad words');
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
