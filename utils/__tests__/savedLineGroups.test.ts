import { savedLineIndex, songsOfSavedLine } from '../savedLineReels';
import { groupSavedLines, savedLineKey, type SavedLine } from '../savedLines';
import type { FeedLine } from '../reelsFeed';

// Invented lines only.
const saved = (over: Partial<SavedLine>): SavedLine => {
  const line = {
    text: '月が出た',
    translation: '',
    translationBy: null,
    card: null,
    wordId: 1,
    sourceKind: 'youtube' as const,
    sourceRef: 'abcDEF12345',
    sourceTitle: 'Band · Road',
    startMs: 1000,
    endMs: 3000,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  };
  return { ...line, key: savedLineKey(line) };
};

describe('groupSavedLines', () => {
  it('gives one entry per text and source, with every record and word, newest first', () => {
    const first = saved({ wordId: 1 });
    const second = saved({ wordId: 2, text: ' 月が出た ', createdAt: '2026-12-03T00:00:00.000Z' });
    const chorus = saved({ wordId: 1, startMs: 90000, createdAt: '2026-12-02T00:00:00.000Z' });
    const other = saved({ sourceRef: 'zzzDEF12345', createdAt: '2026-11-01T00:00:00.000Z' });
    const netflix = saved({ sourceKind: 'netflix', createdAt: '2026-10-01T00:00:00.000Z' });
    const groups = groupSavedLines([first, netflix, chorus, other, second]);
    expect(groups.map((g) => g.records)).toEqual([[second, chorus, first], [other], [netflix]]);
    expect(groups[0].wordIds).toEqual([2, 1]);
  });

  it('takes composed and decomposed kana as the same text', () => {
    expect(groupSavedLines([saved({ text: 'が'.normalize('NFD') }), saved({ text: 'が', wordId: 2 })])).toHaveLength(1);
  });

  it('takes the English from the newest record that has one, a human one first', () => {
    const human = saved({ wordId: 1, translation: 'The moon rose', createdAt: '2026-12-01T00:00:00.000Z' });
    const ai = saved({ wordId: 2, translation: 'Moon came out', translationBy: 'ai:x', createdAt: '2026-12-02T00:00:00.000Z' });
    const none = saved({ wordId: 3, createdAt: '2026-12-03T00:00:00.000Z' });
    expect(groupSavedLines([human, ai, none])[0].line).toMatchObject({ key: none.key, translation: 'The moon rose', translationBy: null });
    expect(groupSavedLines([ai, none])[0].line).toMatchObject({ translation: 'Moon came out', translationBy: 'ai:x' });
  });
});

describe('a saved line in Reels', () => {
  const line = (i: number, text: string, tMs: number): FeedLine => ({ i, text, jp: true, tMs, pieces: [], repeat: 1, firstIndex: i });
  const lines = [line(0, '空を見る', 1000), line(1, '月が出た', 10000), line(2, '道を歩く', 20000), line(3, '月が出た', 60000)];

  it('finds the song by its video or its LRCLIB id', () => {
    const songs = [
      { lrclibId: 1, videoId: 'abcDEF12345' },
      { lrclibId: 2, videoId: null },
    ];
    expect(songsOfSavedLine(saved({}), songs)).toEqual([songs[0]]);
    expect(songsOfSavedLine(saved({ sourceKind: 'song', sourceRef: 'lrclib:2' }), songs)).toEqual([songs[1]]);
    expect(songsOfSavedLine(saved({ sourceKind: 'song', sourceRef: '123456789' }), songs)).toEqual([]);
    expect(songsOfSavedLine(saved({ sourceKind: 'netflix' }), songs)).toEqual([]);
  });

  it('finds the line by its text, the nearest time when it is sung again', () => {
    expect(savedLineIndex({ text: '月が出た', startMs: 59500 }, lines, lines, null)).toBe(3);
    expect(savedLineIndex({ text: '月が出た', startMs: 9800 }, lines, lines, null)).toBe(1);
    // on the video's clock, 30 s later than the lyric's
    expect(savedLineIndex({ text: '月が出た', startMs: 90000 }, lines, lines, { baseMs: 30000, marks: [] })).toBe(3);
    expect(savedLineIndex({ text: '雨', startMs: 0 }, lines, lines, null)).toBeNull();
  });

  it('finds a line inside a phrase, and a phrase the lines are no longer joined as', () => {
    const phrase = { ...lines[0], text: '空を見る 月が出た', until: 1 };
    const phrases = [phrase, lines[2], lines[3]];
    expect(savedLineIndex({ text: '空を見る 月が出た', startMs: 1000 }, lines, phrases, null)).toBe(0);
    expect(savedLineIndex({ text: '月が出た 道を歩く', startMs: 10000 }, lines, lines, null)).toBe(1);
  });
});
