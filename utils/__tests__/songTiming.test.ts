import { editOffset, lyricAt, offsetAt, readMarks, videoAt, type SongOffset } from '../songTiming';

const flat = (baseMs: number): SongOffset => ({ baseMs, marks: [] });

describe('one shift for the song', () => {
  it('is the same everywhere, there and back', () => {
    expect(offsetAt(flat(500), 90_000)).toBe(500);
    expect(videoAt(flat(500), 10_000)).toBe(10_500);
    expect(lyricAt(flat(500), 10_500)).toBe(10_000);
  });
});

describe('from a line on', () => {
  // the video leaves out 1.6 s before the line at 60 s
  const cut = editOffset(flat(0), 'here', 60_000, -1600);
  // the video adds 10 s before the line at 60 s
  const added = editOffset(flat(0), 'here', 60_000, 10_000);

  it('leaves the lines before it alone', () => {
    expect(cut).toEqual({ baseMs: 0, marks: [{ fromMs: 60_000, offsetMs: -1600 }] });
    expect(videoAt(cut, 59_000)).toBe(59_000);
    expect(videoAt(cut, 60_000)).toBe(58_400);
    expect(videoAt(cut, 120_000)).toBe(118_400);
  });

  it('the lyric time follows the video through the change', () => {
    expect(lyricAt(cut, 58_000)).toBe(58_000);
    expect(lyricAt(cut, 58_400)).toBe(60_000);
    expect(lyricAt(added, 59_000)).toBe(59_000);
    expect(lyricAt(added, 65_000)).toBe(59_999); // the added part: the next line waits
    expect(lyricAt(added, 70_000)).toBe(60_000);
  });

  it('the same line is changed again, not marked twice; a later mark stays', () => {
    const two = editOffset(cut, 'here', 90_000, 3000);
    expect(editOffset(two, 'here', 60_000, -1100).marks).toEqual([
      { fromMs: 60_000, offsetMs: -1100 },
      { fromMs: 90_000, offsetMs: 3000 },
    ]);
  });

  it('a change for the whole song moves every part by the same', () => {
    expect(editOffset(cut, 'song', 60_000, -1100)).toEqual({ baseMs: 500, marks: [{ fromMs: 60_000, offsetMs: -1100 }] });
  });
});

describe('readMarks', () => {
  it('reads what was stored in order, and nothing from nonsense', () => {
    const marks = [{ fromMs: 9000, offsetMs: 100 }, { fromMs: 5000, offsetMs: 0 }];
    expect(readMarks(JSON.stringify(marks))).toEqual([marks[1], marks[0]]);
    for (const bad of [null, undefined, '', '{', '{}', '[1,null,{"fromMs":"x"}]']) expect(readMarks(bad)).toEqual([]);
  });
});
