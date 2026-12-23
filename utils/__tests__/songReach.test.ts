import type { FeedLine, SongPiece, WordKnowledge } from '@/utils/reelsFeed';
import { countSongWords, easierFirst, percentKnown, type SongWords } from '@/utils/songReach';

const word = (wordId: number | null, over: Partial<SongPiece> = {}): SongPiece => ({ surface: 'x', reading: null, kind: 'word', wordId, gloss: null, furigana: [], ...over });
const line = (text: string, pieces: SongPiece[], jp = true): FeedLine => ({ i: 0, tMs: null, text, jp, repeat: 1, firstIndex: 0, pieces });
/** `n` different lines, each with these pieces. */
const lines = (n: number, ...pieces: SongPiece[]): FeedLine[] => Array.from({ length: n }, (_, i) => line(`うた${i}`, pieces));

/** 1 is known, 2 is being learned, anything else is new. */
const knowledge = new Map<number, WordKnowledge>([[1, 'known'], [2, 'learning']]);
const count = (of: readonly FeedLine[]) => countSongWords(of, knowledge);
const shown = (of: readonly FeedLine[]) => percentKnown(count(of));

interface Item {
  name: string;
  words?: SongWords;
  translated?: boolean;
}
const order = (...items: Item[]) =>
  easierFirst(
    items,
    (s) => s.words,
    (s) => !!s.translated,
  ).map((s) => s.name);

describe('the share of known words', () => {
  it('counts word pieces only, and learning is not known', () => {
    const of = lines(5, word(1), word(2), word(3), { ...word(null), kind: 'grammar' }, { ...word(null), kind: 'punct' });
    expect(count(of)).toEqual({ lines: 5, known: 5, resolved: 15, unresolved: 0 });
    expect(shown(of)).toBe(33);
  });

  it('a repeated chorus, spaced differently too, changes neither the number nor the rank', () => {
    const verse = lines(5, word(1), word(3));
    const chorus = line('しろい とり', [word(1), word(1)]);
    const once = [...verse, chorus];
    const often = [...once, chorus, line('しろい　とり', chorus.pieces as SongPiece[]), line('しろいとり', chorus.pieces as SongPiece[])];
    expect(count(once)).toEqual({ lines: 6, known: 7, resolved: 12, unresolved: 0 });
    expect(count(often)).toEqual(count(once));
  });

  it('leaves out lines that are not Japanese', () => {
    expect(count([line('la la', [word(1)], false)])).toEqual({ lines: 0, known: 0, resolved: 0, unresolved: 0 });
  });

  it('an uncertain word lowers the rank, not the shown number', () => {
    const sure = lines(5, word(1), word(3));
    const doubtful = lines(5, word(1), word(3), word(1, { uncertain: true }));
    expect(shown(doubtful)).toBe(shown(sure));
    expect(count(doubtful)).toEqual({ lines: 5, known: 5, resolved: 10, unresolved: 5 });
    expect(order({ name: 'doubtful', words: count(doubtful) }, { name: 'sure', words: count(sure) })).toEqual(['sure', 'doubtful']);
  });

  it('Japanese the breakdown could not identify is unresolved; English is not vocabulary', () => {
    const unknown = (surface: string): SongPiece => ({ ...word(null), kind: 'unknown', surface });
    expect(count(lines(5, word(1), unknown('ぽわりん'), unknown('baby')))).toEqual({ lines: 5, known: 5, resolved: 5, unresolved: 5 });
  });

  it('not enough to say: few lines, mostly unidentified, or nothing resolved', () => {
    expect(shown(lines(4, word(1)))).toBeNull();
    expect(shown(lines(5, word(1)))).toBe(100);
    expect(shown(lines(5, word(1), word(null)))).toBe(100); // as many resolved as not is still enough
    expect(shown(lines(5, word(1), word(null), word(null), word(null)))).toBeNull(); // one known among many unidentified
    expect(shown(lines(5, word(null)))).toBeNull();
    const three = lines(3, word(1), word(1), word(1));
    expect(count([...three, line('ゆき', [word(null)]), line('そら', [word(null)])]).lines).toBe(3); // a line of doubtful words only does not help
    expect(shown([])).toBeNull(); // an empty song
    expect(shown([line('♪', []), line('', [], false)])).toBeNull(); // an instrumental
  });
});

describe('easier first', () => {
  const words = (known: number, resolved = 10, unresolved = 0, n = 5): SongWords => ({ lines: n, known, resolved, unresolved });

  it('the largest share first; a song without a translation ranks by its words all the same', () => {
    expect(order({ name: 'hard', words: words(1), translated: true }, { name: 'easy', words: words(9) }, { name: 'middle', words: words(5) })).toEqual(['easy', 'middle', 'hard']);
  });

  it('a tie: the translated song first, then the list’s own order', () => {
    expect(order({ name: 'a', words: words(5) }, { name: 'b', words: words(5) }, { name: 'c', words: words(5), translated: true })).toEqual(['c', 'a', 'b']);
  });

  it('songs without enough to say stand last in the list’s own order', () => {
    expect(
      order({ name: 'short', words: words(10, 10, 0, 4) }, { name: 'empty', words: words(0, 0), translated: true }, { name: 'unread' }, { name: 'known', words: words(0) }),
    ).toEqual(['known', 'short', 'empty', 'unread']);
  });
});
