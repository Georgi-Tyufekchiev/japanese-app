import {
  afterTake,
  keepTake,
  nextCursor,
  parseSpeakSetKey,
  QUIET_PAUSE,
  repeatProgress,
  skipCursor,
  speakSetKey,
  takeKey,
  wordItem,
  wordText,
  type RepeatItem,
  type RepeatTake,
} from '../repeatAfterMe';

const word = (id: number, extra: Partial<Parameters<typeof wordItem>[0]> = {}) =>
  wordItem({
    id,
    word: '食べる',
    reading: 'たべる',
    furigana: [{ text: '食', reading: 'た' }, { text: 'べる' }],
    meaning: 'to eat',
    conjugation: 'v1',
    senses: [{ misc: [] }],
    ...extra,
  });
const line = (key: string): RepeatItem => ({ kind: 'line', key: `l${key}`, text: '雨が降っている。' });

describe('set keys', () => {
  it('round-trips every kind of set', () => {
    for (const ref of [{ kind: 'mine' }, { kind: 'lines' }, { kind: 'list', listId: 3 }, { kind: 'kanji', kanjiId: 0x98df }] as const) {
      expect(parseSpeakSetKey(speakSetKey(ref))).toEqual(ref);
    }
    expect(speakSetKey({ kind: 'list', listId: 12 })).toBe('list:12');
  });

  it('refuses anything else', () => {
    for (const key of [undefined, null, '', 'list', 'list:', 'list:0', 'list:-1', 'list:1.5', 'kanji:abc', 'words', ' mine']) {
      expect(parseSpeakSetKey(key)).toBeNull();
    }
  });
});

describe('the order of a set', () => {
  const items = [word(1), line('a'), word(2)];

  it('says a word, then its line, then the next item', () => {
    expect(nextCursor(items, { index: 0, part: 'word' }, true)).toEqual({ index: 0, part: 'line' });
    expect(nextCursor(items, { index: 0, part: 'line' }, true)).toEqual({ index: 1, part: 'line' });
    // A saved line is one prompt.
    expect(nextCursor(items, { index: 1, part: 'line' }, true)).toEqual({ index: 2, part: 'word' });
    expect(nextCursor(items, { index: 2, part: 'line' }, true)).toBeNull();
  });

  it('goes straight on when a word has no line', () => {
    expect(nextCursor(items, { index: 0, part: 'word' }, false)).toEqual({ index: 1, part: 'line' });
    expect(nextCursor(items, { index: 2, part: 'word' }, false)).toBeNull();
  });

  it('skips a word together with its line', () => {
    expect(skipCursor(items, { index: 0, part: 'word' })).toEqual({ index: 1, part: 'line' });
    expect(skipCursor(items, { index: 1, part: 'line' })).toEqual({ index: 2, part: 'word' });
    expect(skipCursor(items, { index: 2, part: 'word' })).toBeNull();
  });

  it('pauses after prompts in a row with nothing heard, and a take starts the count again', () => {
    let quiet = 0;
    for (let i = 1; i < QUIET_PAUSE; i += 1) {
      const step = afterTake(quiet, false);
      expect(step).toEqual({ quiet: i, pause: false });
      quiet = step.quiet;
    }
    expect(afterTake(quiet, false).pause).toBe(true);
    expect(afterTake(quiet, true)).toEqual({ quiet: 0, pause: false });
  });

  it('counts the item showing', () => {
    expect(repeatProgress(0, 12)).toBe('1 / 12');
    expect(repeatProgress(12, 12)).toBe('12 / 12');
  });
});

describe('takes', () => {
  const items = [word(1), line('a')];
  const take = (index: number, part: 'word' | 'line', uri: string): RepeatTake => ({
    key: takeKey(items, { index, part }),
    index,
    part,
    text: '',
    uri,
    durationMs: 900,
  });

  it('keeps the latest take of each prompt, in the order of the set', () => {
    let kept = keepTake([], take(1, 'line', 'c'));
    kept = keepTake(kept.takes, take(0, 'line', 'b'));
    kept = keepTake(kept.takes, take(0, 'word', 'a'));
    expect(kept.takes.map((t) => t.uri)).toEqual(['a', 'b', 'c']);
    const again = keepTake(kept.takes, take(0, 'word', 'a2'));
    expect(again.takes.map((t) => t.uri)).toEqual(['a2', 'b', 'c']);
    expect(again.replaced).toEqual(['a']);
  });
});

describe('a word as said and shown', () => {
  it('says the reading and shows the spelling with furigana', () => {
    const item = word(1);
    expect(item).toMatchObject({ kind: 'word', key: 'w1', wordId: 1, spoken: 'たべる', meaning: 'to eat' });
    expect(item.kind === 'word' && item.segments).toEqual([{ text: '食', reading: 'た' }, { text: 'べる' }]);
  });

  it('shows a word usually written in kana in kana, and a な-adjective with its な', () => {
    const kana = word(2, { word: '出来る', reading: 'できる', senses: [{ misc: ['uk'] }] });
    expect(kana.kind === 'word' && kana.segments).toEqual([{ text: 'できる' }]);
    const na = word(3, { word: '静か', reading: 'しずか', furigana: [{ text: '静', reading: 'しず' }, { text: 'か' }], conjugation: 'adj-na' });
    expect(na.kind === 'word' && wordText(na)).toBe('静かな');
    expect(kana.kind === 'word' && wordText(kana)).toBe('できる');
  });

  it('shows a の-adjective with its の', () => {
    const no = word(4, { word: '普通', reading: 'ふつう', furigana: [{ text: '普通', reading: 'ふつう' }], conjugation: 'adj-no' });
    expect(no.kind === 'word' && wordText(no)).toBe('普通の');
  });
});
