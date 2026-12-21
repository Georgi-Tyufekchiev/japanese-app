import type { FeedCard, FeedLine, SongPiece, WordKnowledge } from '../reelsFeed';
import {
  SWEEP_DIM,
  VIDEO_OVERSCAN,
  coverFrame,
  glossLabel,
  hashOf,
  hslToHex,
  lineCards,
  lineStatus,
  lyricFontSize,
  newWordIds,
  pieceBrightness,
  pieceWindows,
  placeBubble,
  posterFrame,
  posterUrl,
  songTitleOnly,
  statusParts,
  titleGradient,
  underlineOf,
} from '../reelsView';

const piece = (id: number | null, kind: SongPiece['kind'] = 'word', surface = `ご${id}`): SongPiece => ({
  surface,
  reading: null,
  kind,
  wordId: id,
  gloss: `gloss ${id}; other`,
  furigana: [{ text: surface, reading: null }],
});
const line = (pieces: SongPiece[]): FeedLine => ({ i: 0, tMs: 0, text: 'invented', jp: true, repeat: 1, firstIndex: 0, pieces });
const known = (entries: [number, WordKnowledge][]) => new Map(entries);

describe('placeBubble', () => {
  const screen = { width: 390, height: 844 };
  const bubble = { width: 220, height: 180 };

  it('sits above the word, centred on it', () => {
    const spot = placeBubble({ x: 100, y: 500, width: 60, height: 40 }, bubble, screen);
    expect(spot.placement).toBe('above');
    expect(spot.left).toBe(100 + 30 - 110);
    expect(spot.top).toBe(500 - 180 - 12);
  });

  it('goes below when there is no room above', () => {
    const spot = placeBubble({ x: 100, y: 60, width: 60, height: 40 }, bubble, screen);
    expect(spot.placement).toBe('below');
    expect(spot.top).toBe(60 + 40 + 12);
  });

  it('keeps clear of the rail on the right and of the left edge', () => {
    const right = placeBubble({ x: 330, y: 500, width: 40, height: 40 }, bubble, screen);
    expect(right.left + bubble.width).toBeLessThanOrEqual(screen.width - 72);
    const left = placeBubble({ x: 0, y: 500, width: 20, height: 40 }, bubble, screen);
    expect(left.left).toBe(10);
  });

  it('stays inside the screen vertically, under the top inset', () => {
    const spot = placeBubble({ x: 100, y: 30, width: 60, height: 40 }, bubble, screen, { topInset: 100 });
    expect(spot.top).toBeGreaterThanOrEqual(100);
    const low = placeBubble({ x: 100, y: 840, width: 60, height: 40 }, { width: 220, height: 300 }, screen);
    expect(low.top + 300).toBeLessThanOrEqual(screen.height);
  });
});

describe('the karaoke sweep', () => {
  it('gives each piece a window in proportion to its letters, end to end', () => {
    const w = pieceWindows([{ surface: 'あい' }, { surface: 'う' }, { surface: 'えおかき' }]);
    expect(w[0]).toEqual({ start: 0, end: 2 / 7 });
    expect(w[1].start).toBeCloseTo(2 / 7);
    expect(w[2].end).toBe(1);
    for (let n = 1; n < w.length; n++) expect(w[n].start).toBeCloseTo(w[n - 1].end);
  });

  it('a piece is dim before its window, bright after it, and brightens in between', () => {
    const win = { start: 0.2, end: 0.6 };
    expect(pieceBrightness(win, 0)).toBe(SWEEP_DIM);
    expect(pieceBrightness(win, 0.2)).toBe(SWEEP_DIM);
    expect(pieceBrightness(win, 0.4)).toBeCloseTo((SWEEP_DIM + 1) / 2);
    expect(pieceBrightness(win, 0.6)).toBe(1);
    expect(pieceBrightness(win, 1)).toBe(1);
    expect(SWEEP_DIM).toBe(0.7);
  });
});

describe('words in a line', () => {
  const pieces = [piece(1), piece(2), piece(2), piece(3), piece(null, 'grammar', 'が'), piece(null, 'punct', ' '), piece(4, 'unknown')];
  const k = known([
    [1, 'new'],
    [2, 'learning'],
    [3, 'known'],
  ]);

  it('underlines new words amber, saved ones dotted, known ones and the rest not at all', () => {
    expect(pieces.map((p) => underlineOf(p, k))).toEqual(['new', 'saved', 'saved', 'none', 'none', 'none', 'none']);
  });

  it('a word the learner has no entry for is new', () => {
    expect(underlineOf(piece(9), known([]))).toBe('new');
  });

  it('lists the distinct new words in order', () => {
    expect(newWordIds(line([piece(1), piece(5), piece(1), piece(2)]), k)).toEqual([1, 5]);
  });

  it('says how many are new and saved, or "All words known"', () => {
    expect(statusParts(lineStatus(line(pieces), k))).toEqual([
      { tone: 'new', text: '1 new word' },
      { tone: 'saved', text: '1 saved' },
    ]);
    expect(statusParts(lineStatus(line([piece(1), piece(5)]), known([])))).toEqual([{ tone: 'new', text: '2 new words' }]);
    expect(statusParts(lineStatus(line([piece(3)]), k))).toEqual([{ tone: 'known', text: 'All words known' }]);
  });

  it('shows a gloss up to its first ; , or (', () => {
    expect(glossLabel('to eat; to live on')).toBe('to eat');
    expect(glossLabel('good (adj)')).toBe('good');
    expect(glossLabel(null)).toBe('');
  });
});

describe('the screen', () => {
  it('sizes the lyric from the width: 22 to 32', () => {
    expect(lyricFontSize(320)).toBe(22);
    expect(lyricFontSize(390)).toBe(29);
    expect(lyricFontSize(1024)).toBe(32);
  });

  it('drops the artist from "Artist - Title" titles', () => {
    expect(songTitleOnly('Invented', 'Invented - Song')).toBe('Song');
    expect(songTitleOnly('Invented', 'Song')).toBe('Song');
    expect(songTitleOnly('', 'A - B')).toBe('A - B');
  });

  it('keeps only line cards (R5)', () => {
    const l = line([piece(1)]);
    const cards: FeedCard[] = [
      { type: 'line', slug: 'a', line: l, key: 'a:0' },
      { type: 'remember', slug: 'a', line: l, answerPiece: piece(1), key: 'a:0' },
      { type: 'quiz', kind: 'hear', slug: 'a', line: l, answerPiece: piece(1), choices: [piece(1), piece(2), piece(3)], key: 'a:0' },
    ];
    expect(lineCards(cards).map((c) => c.type)).toEqual(['line']);
  });
});

describe('the cover', () => {
  it('a song without a video gets a gradient from its title: the same every time, three hex colours', () => {
    const a = titleGradient('Invented Song');
    expect(titleGradient('Invented Song')).toEqual(a);
    expect(a).toHaveLength(3);
    for (const c of a) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(hashOf('abc')).toBe(hashOf('abc'));
    expect(titleGradient('Another Song')).not.toEqual(a);
  });

  it('converts hsl to hex', () => {
    expect(hslToHex(0, 100, 50)).toBe('#ff0000');
    expect(hslToHex(120, 100, 50)).toBe('#00ff00');
    expect(hslToHex(240, 100, 50)).toBe('#0000ff');
    expect(hslToHex(0, 0, 100)).toBe('#ffffff');
  });

  it('the video is 16:9 at the screen height (overscanned), centred; the poster picture lines up with it', () => {
    const screen = { width: 390, height: 844 };
    const v = coverFrame(screen);
    expect(v.height).toBeCloseTo(844 * VIDEO_OVERSCAN);
    expect(v.width / v.height).toBeCloseTo(16 / 9);
    expect(v.x + v.width / 2).toBeCloseTo(195);
    expect(v.y + v.height / 2).toBeCloseTo(422);
    const p = posterFrame(screen);
    expect(p.width / p.height).toBeCloseTo(4 / 3);
    // the 16:9 picture inside the 4:3 thumbnail is the middle 75% of its height: it is the video's frame
    expect(p.height * 0.75).toBeCloseTo(v.height);
    expect(p.width).toBeCloseTo(v.width);
    expect(p.y + p.height / 2).toBeCloseTo(422);
    expect(posterUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });
});
