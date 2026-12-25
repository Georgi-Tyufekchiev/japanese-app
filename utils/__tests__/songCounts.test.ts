import type { FeedLine, SongPiece } from '../reelsFeed';
import { countSong, coverage, totalCounts, type MetItem } from '../songCounts';

const piece = (surface: string, wordId: number | null, extra: Partial<SongPiece> = {}): SongPiece => ({
  surface,
  reading: null,
  kind: 'word',
  wordId,
  gloss: null,
  furigana: [],
  ...extra,
});
const line = (i: number, text: string, pieces: SongPiece[], jp = true): FeedLine => ({ i, text, jp, startMs: null, pieces }) as unknown as FeedLine;

describe('countSong', () => {
  it('counts a chorus once, an item once a line, and leaves doubtful words and English out', () => {
    const chorus = [piece('空', 1), piece('空', 1), piece('人々', 2), piece('雨', 3, { uncertain: true }), piece('よ', null, { kind: 'particle' as SongPiece['kind'] })];
    const counts = countSong([
      line(0, '空 空 人々 雨よ', chorus),
      line(1, '空空人々雨よ', chorus),
      line(2, '空へ', [piece('空', 1)]),
      line(3, 'blue 海', [piece('海', 4)], false),
    ]);
    expect(Object.fromEntries(counts.kanji)).toEqual({ 空: 2, 人: 1, 雨: 1 });
    expect(Object.fromEntries(counts.words)).toEqual({ '1': 2, '2': 1 });
  });

  it('counts the grammar the lesson page would confirm', () => {
    const tagged = piece('てくる', null, { patterns: ['te-kuru', 'no-such-pattern'] });
    expect(Object.fromEntries(countSong([line(0, '見えてくる', [tagged])]).grammar)).toEqual({ 'te-kuru': 1 });
  });
});

describe('totalCounts and coverage', () => {
  const song = (kanji: Record<string, number>) => ({ kanji: new Map(Object.entries(kanji)), words: new Map(), grammar: new Map() });

  it('adds the songs up in a stable order', () => {
    const songs = [song({ b: 1, c: 2, a: 1 }), song({ b: 1, d: 2, a: 1 })];
    const order = totalCounts(songs).kanji.map((i) => `${i.key}${i.lines}/${i.songs}`);
    expect(order).toEqual(['a2/2', 'b2/2', 'c2/1', 'd2/1']);
    expect(totalCounts([...songs].reverse()).kanji.map((i) => i.key)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('shares out the times met, and names the five most met that are not known', () => {
    const item = (key: string, lines: number, state: MetItem['state']): MetItem => ({ key, lines, songs: 1, state });
    const items = [item('a', 10, 'known'), item('b', 4, 'learning'), ...['c', 'd', 'e', 'f', 'g'].map((k) => item(k, 1, 'new'))];
    const result = coverage(items);
    expect(result).toMatchObject({ percent: 52, withNext: 94 });
    expect(result?.next.map((i) => i.key)).toEqual(['b', 'c', 'd', 'e', 'f']);
    expect(coverage([item('a', 3, 'known')])).toEqual({ percent: 100, withNext: 100, next: [] });
    expect(coverage([])).toBeNull();
  });
});
