import type { FeedLine } from '../reelsFeed';
import { startSession } from '../reelsSession';
import { savedStartMs, startLineAt, startLineByIndex, startSessionOn } from '../reelsStart';

const line = (i: number, tMs: number | null, extra: Partial<FeedLine> = {}): FeedLine => ({ i, tMs, text: `line ${i}`, jp: true, repeat: 1, firstIndex: i, pieces: [], ...extra });
const lines = [line(0, 10_000), line(1, 14_000), line(2, 18_000), line(3, 22_000, { firstIndex: 1 }), line(4, 26_000)];

describe('savedStartMs', () => {
  it('is the clip start on the video clock for a song with a video (lead-in 300 ms, plus the offset)', () => {
    expect(savedStartMs(lines, 1, 2000)).toBe(14_000 - 300 + 2000);
    expect(savedStartMs(lines, 1, -20_000)).toBe(0);
  });
  it('is the line time on the lyric clock without a video', () => {
    expect(savedStartMs(lines, 2, null)).toBe(18_000);
  });
  it('is null for a line with no time', () => {
    expect(savedStartMs([line(0, null)], 0, null)).toBeNull();
    expect(savedStartMs([line(0, null)], 0, 0)).toBeNull();
  });
});

describe('startLineAt', () => {
  it('finds the line whose saved time it is (video clock)', () => {
    const at = savedStartMs(lines, 2, 1500) as number;
    expect(startLineAt(lines, at, 1500)?.i).toBe(2);
  });
  it('finds the line whose saved time it is (lyric clock)', () => {
    expect(startLineAt(lines, 18_000, null)?.i).toBe(2);
  });
  it('takes the nearest line at or before a time between two', () => {
    expect(startLineAt(lines, 20_000, null)?.i).toBe(2);
  });
  it('allows a little slack when the offset has moved a tenth of a second', () => {
    expect(startLineAt(lines, 17_800, null)?.i).toBe(2);
  });
  it('skips a repeat (a line that is not the first of its group has no card of its own)', () => {
    expect(startLineAt(lines, 22_000, null)?.i).toBe(2);
  });
  it('is null when every line is after it, or none has a time', () => {
    expect(startLineAt(lines, 5000, null)).toBeNull();
    expect(startLineAt([line(0, null)], 5000, null)).toBeNull();
  });
});

describe('startSessionOn', () => {
  const song = { slug: '7', lines: Array.from({ length: 30 }, (_, i) => line(i, i * 4000, { pieces: [{ surface: `ご${i}`, reading: null, kind: 'word' as const, wordId: i + 1, gloss: 'g', furigana: [] }] })) };
  const session = startSession([song], { knowledge: new Map(), video: [], savedFrom: {} }, 3);

  it('puts a line card of that line first, with the feed after it', () => {
    const on = startSessionOn(session, '7', song.lines[29]);
    expect(on.cards[0]).toMatchObject({ type: 'line', key: '7:29' });
    expect(on.cards.filter((c) => c.type === 'line' && c.key === '7:29')).toHaveLength(1);
    expect(on.cards.length).toBeGreaterThanOrEqual(session.cards.length);
  });
  it('moves the card the feed already has instead of doubling it', () => {
    const first = session.cards.find((c) => c.type === 'line');
    if (!first) throw new Error('no line card');
    const target = song.lines.find((l) => `7:${l.firstIndex}` === first.key) as FeedLine;
    const on = startSessionOn(session, '7', target);
    expect(on.cards[0]).toBe(first);
    expect(on.cards).toHaveLength(session.cards.length);
  });
});

describe('startLineByIndex', () => {
  it('finds the line by its number, or the first line of its group', () => {
    expect(startLineByIndex(lines, 2)?.i).toBe(2);
    expect(startLineByIndex(lines, 3)?.i).toBe(1);
  });
  it('is null for a number the song does not have or a line without Japanese', () => {
    expect(startLineByIndex(lines, 9)).toBeNull();
    expect(startLineByIndex([line(0, 1000, { jp: false })], 0)).toBeNull();
  });
});
