import type { FeedLine, SongPiece, WordKnowledge } from '../reelsFeed';
import {
  SWEEP_DIM,
  VIDEO_OVERSCAN,
  coverFrame,
  coverSquare,
  glossLabel,
  hashOf,
  hslToHex,
  lineStatus,
  lineClusters,
  lineFontSize,
  lyricFontSize,
  newWordIds,
  pieceBrightness,
  pieceWindows,
  posterLargeUrl,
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

  it('leaves out a word the line leaves open, unless it also stands clear in it', () => {
    const open = (id: number) => ({ ...piece(id), uncertain: true as const, options: [] });
    expect(newWordIds(line([open(1), open(5), piece(5), { ...piece(6), uncertain: true as const }]), () => undefined)).toEqual([5]);
  });

  it('leaves out a word whose meaning is in doubt, with or without other words to choose from', () => {
    const meant = { ...piece(1), uncertain: true as const };
    expect(newWordIds(line([meant, piece(5)]), () => undefined)).toEqual([5]);
    expect(newWordIds(line([meant]), () => undefined)).toEqual([]);
    // the clear twin of the same word still counts
    expect(newWordIds(line([meant, piece(1)]), () => undefined)).toEqual([1]);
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

describe('coverSquare', () => {
  it('puts the middle square of both thumbnails over the square', () => {
    const { small, large } = coverSquare(270);
    // the large one is the 16:9 picture itself; the small one has it in the middle 75% of its height
    expect(large).toEqual({ x: -105, y: 0, width: 480, height: 270 });
    expect(small).toEqual({ x: -105, y: -45, width: 480, height: 360 });
    expect(posterLargeUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');
  });
});

describe('lineClusters', () => {
  const p = (surface: string, kind: 'word' | 'grammar' | 'unknown' | 'punct' = 'word') => ({ surface, reading: null, kind, wordId: null, gloss: null, furigana: [] });
  const shown = (pieces: ReturnType<typeof p>[]) => lineClusters(pieces).map((c) => c.pieces.map((n) => pieces[n].surface).join('') + (c.space ? '_' : ''));

  it('breaks between Japanese words, and turns a space into a gap after the word before it', () => {
    expect(shown([p('月'), p('の', 'grammar'), p('光'), p(' ', 'punct'), p('go', 'unknown'), p('　', 'punct'), p('on', 'unknown')])).toEqual(['月の', '光_', 'go_', 'on']);
  });

  it('a particle stays with its word, unless the two would be too wide for a row', () => {
    expect(shown([p('冷たい'), p('風'), p('を', 'grammar'), p('吸い込む')])).toEqual(['冷たい', '風を', '吸い込む']);
    expect(shown([p('風'), p(' ', 'punct'), p('を', 'grammar')])).toEqual(['風_', 'を']);
    expect(shown([p('インスピレーション'), p('を', 'grammar')])).toEqual(['インスピレーション', 'を']);
  });

  it('keeps an English word with its apostrophe, and marks with their word', () => {
    expect(shown([p('can', 'unknown'), p("'", 'punct'), p('t', 'unknown'), p(' ', 'punct'), p('stop', 'unknown'), p(',', 'punct'), p(' ', 'punct'), p('(', 'punct'), p('止める'), p(')', 'punct')])).toEqual(["can't_", 'stop,_', '(止める)']);
  });

  it('a line that starts with a space has no gap before it', () => {
    expect(shown([p(' ', 'punct'), p('空')])).toEqual(['空']);
    expect(lineClusters([])).toEqual([]);
  });
});

describe('lineFontSize', () => {
  it('sings a short line large and steps a long one down, never under 22', () => {
    expect(lineFontSize(390, 6)).toBe(33);
    expect(lineFontSize(390, 18)).toBe(29);
    expect(lineFontSize(390, 40)).toBe(25);
    expect(lineFontSize(320, 40)).toBe(22);
  });
});
