import {
  clipMarked,
  clipText,
  lineIndexOf,
  lineTranslation,
  lyricCandidates,
  lyricLink,
  onSavedClock,
  lyricPool,
  markedPieceIndexes,
  markFromPieces,
  markWord,
  rotationCandidates,
  sentenceWordCandidates,
  songMatchLines,
  translationCredit,
  type MatchLine,
} from '../dailyLines';

// Invented lines only: no real lyrics in the repository.
const songLines: MatchLine[] = [
  { i: 0, tMs: 1000, text: 'そらにうたう、ことり' },
  { i: 1, tMs: 5000, text: 'みちを歩こう' },
  { i: 2, tMs: 9000, text: 'みちを歩こう' },
];

describe('rotation', () => {
  it('lists every index once, starting at the day`s pick, and is stable', () => {
    const a = rotationCandidates('2026-12-21', 7);
    expect(a).toEqual(rotationCandidates('2026-12-21', 7));
    expect([...a].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(rotationCandidates('2026-12-21', 7, 3)).toEqual(a.slice(0, 3));
    expect(rotationCandidates('2026-12-21', 0)).toEqual([]);
  });

  it('picks the sentence word from the ids sorted, whatever the order given', () => {
    const ids = [300, 100, 200, 100];
    expect(sentenceWordCandidates(ids, '2026-12-21')).toEqual(sentenceWordCandidates([100, 200, 300], '2026-12-21'));
    expect(sentenceWordCandidates(ids, '2026-12-21')).toHaveLength(3);
    expect(sentenceWordCandidates([], '2026-12-21')).toEqual([]);
  });

  it('pools only song and youtube lines with a word, oldest first', () => {
    const line = (key: string, createdAt: string, sourceKind = 'song', wordId: number | null = 1, text = '見本のうた') => ({ key, createdAt, sourceKind, wordId, text });
    const pool = lyricPool([
      line('c', '2026-03-01'),
      line('b', '2026-02-01', 'youtube'),
      line('x', '2026-01-01', 'netflix'),
      line('n', '2026-01-02', 'song', null),
      line('a', '2026-02-01', 'song'),
    ]);
    expect(pool.map((l) => l.key)).toEqual(['a', 'b', 'c']);
    expect(lyricCandidates(pool, '2026-12-21')).toHaveLength(3);
    expect(lyricCandidates([], '2026-12-21')).toEqual([]);
    // a mostly English line only when there is nothing else
    const english = line('e', '2026-01-01', 'song', 1, '見本 is all I can see now');
    expect(lyricPool([...pool, english]).map((l) => l.key)).toEqual(['a', 'b', 'c']);
    expect(lyricPool([english]).map((l) => l.key)).toEqual(['e']);
  });
});

describe('marking', () => {
  it('cuts around the highlighted pieces', () => {
    const pieces = [
      { text: 'これは', start: 0 },
      { text: '見本', start: 3 },
      { text: 'です。', start: 5 },
    ];
    expect(markFromPieces('これは見本です。', pieces, [1])).toEqual({ before: 'これは', marked: '見本', after: 'です。' });
    expect(markFromPieces('これは見本です。', pieces, [])).toBeNull();
    expect(markFromPieces('短い', pieces, [2])).toBeNull();
  });

  it('finds the written form or the reading in a saved line', () => {
    expect(markWord('ここに見本がある', { word: '見本', reading: 'みほん' })).toEqual({ before: 'ここに', marked: '見本', after: 'がある' });
    expect(markWord('ここにみほんがある', { word: '見本', reading: 'みほん' })).toEqual({ before: 'ここに', marked: 'みほん', after: 'がある' });
  });

  it('marks the stem of a conjugated word, but not a short kana stem', () => {
    expect(markWord('みちを歩いた', { word: '歩く', reading: 'あるく' })).toEqual({ before: 'みちを', marked: '歩', after: 'いた' });
    expect(markWord('たべたい', { word: 'たべる', reading: 'たべる' })).toEqual({ before: 'たべたい', marked: '', after: '' });
  });

  it('leaves the line whole when the word is not in it', () => {
    expect(markWord('そらにうたう', { word: '見本', reading: 'みほん' })).toEqual({ before: 'そらにうたう', marked: '', after: '' });
  });

  it('cuts a long line around the word and keeps short ones', () => {
    const line = { before: 'あ'.repeat(100), marked: '見本', after: 'い'.repeat(100) };
    const cut = clipMarked(line, 40);
    expect(cut.marked).toBe('見本');
    expect(Array.from(cut.before + cut.marked + cut.after).length).toBeLessThanOrEqual(42);
    expect(cut.before.startsWith('\u2026')).toBe(true);
    expect(cut.after.endsWith('\u2026')).toBe(true);
    const short = { before: 'a', marked: 'b', after: 'c' };
    expect(clipMarked(short, 40)).toBe(short);
    expect(clipText('abcdef', 4)).toBe('abc\u2026');
  });
});

describe('translation of a saved line', () => {
  const human = { source: 'lyricstranslate', lines: { 0: 'Singing in the sky, little bird', 1: 'Let us walk the road', 2: 'Let us walk the road again' } };

  it('finds the song line by its text and returns the credit', () => {
    expect(lineTranslation(songLines, human, 'そらに うたう、ことり', null)).toEqual({ text: 'Singing in the sky, little bird', by: 'LyricsTranslate' });
  });

  it('takes the repeat nearest the saved time', () => {
    expect(lineTranslation(songLines, human, 'みちを歩こう', 8800)?.text).toBe('Let us walk the road again');
    expect(lineTranslation(songLines, human, 'みちを歩こう', 5200)?.text).toBe('Let us walk the road');
  });

  it('refuses a machine translation', () => {
    expect(lineTranslation(songLines, { ...human, source: 'machine' }, 'みちを歩こう', null)).toBeNull();
    expect(translationCredit('machine')).toBeNull();
    expect(translationCredit('ccl')).toBe('Color Coded Lyrics');
  });

  it('gives nothing for a line the song lacks, an empty English line or no translation', () => {
    expect(lineTranslation(songLines, human, 'ぜんぜんちがう', null)).toBeNull();
    expect(lineTranslation(songLines, { source: 'ccl', lines: { 0: '  ' } }, 'そらにうたう、ことり', null)).toBeNull();
    expect(lineTranslation(songLines, null, 'みちを歩こう', null)).toBeNull();
  });

  it('reads the stored lines, else makes them from the LRC', () => {
    const stored = JSON.stringify([{ i: 0, tMs: 100, text: 'ひとつ', jp: true, pieces: [] }]);
    expect(songMatchLines({ linesJson: stored, lrc: null, durationSec: 0 })).toEqual([{ i: 0, tMs: 100, text: 'ひとつ' }]);
    const fromLrc = songMatchLines({ linesJson: 'not json', lrc: '[00:01.00]ひとつ\n[00:05.00]ふたつ', durationSec: 10 });
    expect(fromLrc.map((l) => l.text)).toEqual(['ひとつ', 'ふたつ']);
    expect(songMatchLines({ linesJson: null, lrc: null, durationSec: 0 })).toEqual([]);
  });

  it('builds the Reels link', () => {
    expect(lyricLink(3, 61_500)).toBe('/reels?songId=3&at=61500');
    expect(lyricLink(3, null)).toBe('/reels?songId=3');
    expect(lyricLink(3, 61_500, 12)).toBe('/reels?songId=3&line=12');
  });

  it('compares a saved time on the clock of the video: a long intro is no other repeat', () => {
    const songLines = [
      { i: 0, tMs: 1000, text: 'ひとつ' },
      { i: 1, tMs: null, text: 'ふたつ' },
      { i: 2, tMs: 40_000, text: 'ひとつ' },
    ];
    // the first ひとつ, saved from a video whose song starts 30 s in
    const video = { videoId: 'abcDEF12345', offsetMs: 30_000, offsetMarks: [] };
    const saved = 31_000 - 600;
    expect(lineIndexOf(songLines, 'ひとつ', saved)).toBe(2);
    expect(lineIndexOf(onSavedClock(songLines, video), 'ひとつ', saved)).toBe(0);
    expect(onSavedClock(songLines, { ...video, offsetMarks: [{ fromMs: 20_000, offsetMs: 45_000 }] }).map((l) => l.tMs)).toEqual([31_000, null, 85_000]);
    expect(onSavedClock(songLines, { ...video, offsetMs: null })).toEqual(songLines);
    expect(onSavedClock(songLines, { ...video, videoId: null })).toEqual(songLines);
  });

  it('finds the song line a saved line is, the nearest of repeats', () => {
    const songLines = [
      { i: 0, tMs: 1000, text: 'ひとつ' },
      { i: 1, tMs: 5000, text: 'ふたつ' },
      { i: 2, tMs: 40_000, text: 'ひとつ' },
    ];
    expect(lineIndexOf(songLines, 'ふたつ', null)).toBe(1);
    expect(lineIndexOf(songLines, 'ひとつ', 39_000)).toBe(2);
    expect(lineIndexOf(songLines, 'ひとつ', 2000)).toBe(0);
    expect(lineIndexOf(songLines, 'みっつ', 2000)).toBeNull();
    // a phrase of two lines, as Reels saves it
    expect(lineIndexOf(songLines, 'ひとつ ふたつ', null)).toBe(0);
    const lines = { 0: 'One', 1: 'Two' };
    expect(lineTranslation(songLines, { source: 'ccl', lines }, 'ひとつ ふたつ', null)?.text).toBe('One / Two');
    expect(lineTranslation(songLines, { source: 'ccl', lines: { 0: 'One' } }, 'ひとつ ふたつ', null)).toBeNull();
  });
});

describe('markedPieceIndexes', () => {
  const word = (text: string, start: number, id: number) => ({ kind: 'word', text, start, match: { word: { id }, steps: [] } }) as never;
  const punct = (text: string, start: number) => ({ kind: 'punctuation', text, start }) as never;
  const pieces = [word('私', 0, 1), word('は', 1, 2), word('食べた', 2, 3), punct('。', 5)];
  it('takes the pieces that overlap the marked text', () => {
    expect(markedPieceIndexes(pieces, { before: '私は', marked: '食べた', after: '。' }, 3)).toEqual([2]);
    expect(markedPieceIndexes(pieces, { before: '私', marked: 'は食', after: 'べた。' }, 9)).toEqual([1, 2]);
  });
  it('falls back to the pieces of the word, and to none', () => {
    expect(markedPieceIndexes(pieces, { before: '私は食べた。', marked: '', after: '' }, 1)).toEqual([0]);
    expect(markedPieceIndexes(pieces, { before: '私は食べた。', marked: '', after: '' }, 9)).toEqual([]);
  });
});
