import { MAX_HINT_BYTES } from '../songHints';
import { lrclibIdOf, MAX_ASKED, readFromPc, readFromPhone } from '../songWire';

const song = 'a'.repeat(64);
const ask = { source: 'lrclib:42', song };

describe('readFromPhone', () => {
  it('reads the wanted songs, each once, and nothing more than the two keys', () => {
    expect(readFromPhone({ op: 'want', songs: [{ ...ask, title: 'x' }, ask, { source: 'lrclib:7', song }] })).toEqual({ op: 'want', songs: [ask, { source: 'lrclib:7', song }] });
    expect(readFromPhone({ op: 'want', songs: [] })).toEqual({ op: 'want', songs: [] });
    expect(lrclibIdOf('lrclib:42')).toBe(42);
  });

  it('leaves out broken entries and refuses what is no list', () => {
    const bad = [null, {}, { ...ask, source: 'lrclib:0' }, { ...ask, source: 'lrclib:9999999999999999' }, { ...ask, source: 'https://x.test' }, { ...ask, song: 'A'.repeat(64) }];
    expect(readFromPhone({ op: 'want', songs: bad })).toEqual({ op: 'want', songs: [] });
    expect(readFromPhone({ op: 'want', songs: Array(MAX_ASKED + 1).fill(ask) })).toBeNull();
    for (const x of [null, [], 'want', { op: 'want' }, { op: 'later', songs: [] }]) expect(readFromPhone(x)).toBeNull();
  });
});

describe('readFromPc', () => {
  it('reads where the songs stand, with numbers that make sense', () => {
    const read = (over: object) => {
      const got = readFromPc({ op: 'state', songs: [{ ...ask, state: 'running', done: 3, total: 9, reason: null, ...over }] });
      return got?.op === 'state' ? got.songs[0] : got;
    };
    expect(read({})).toEqual({ ...ask, state: 'running', done: 3, total: 9, reason: null });
    expect(read({ done: 12 })).toMatchObject({ done: 9 });
    expect(read({ done: -1, total: 1e9 })).toMatchObject({ done: 0, total: 0 });
    expect(read({ reason: 'off' })).toMatchObject({ reason: null });
    expect(read({ state: 'blocked', reason: 'ollama' })).toMatchObject({ state: 'blocked', reason: 'ollama' });
    // a reason of a later version is still a reason; a state of one says nothing
    expect(read({ state: 'failed', reason: 'moon' })).toMatchObject({ reason: 'failed' });
    expect(read({ state: 'dancing' })).toBeUndefined();
  });

  it('passes a file on, no larger than a file may be', () => {
    expect(readFromPc({ op: 'file', ...ask, text: '{}', more: 1 })).toEqual({ op: 'file', ...ask, text: '{}' });
    for (const x of [{ op: 'file', ...ask }, { op: 'file', source: 'x', song, text: '{}' }, { op: 'file', ...ask, text: 'x'.repeat(MAX_HINT_BYTES + 1) }, { op: 'want', songs: [] }, null]) expect(readFromPc(x)).toBeNull();
  });
});
