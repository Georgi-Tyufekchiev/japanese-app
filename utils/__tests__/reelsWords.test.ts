import type { FeedLine, LearnEntry, SongPiece } from '../reelsFeed';
import { rowLabel, wordRows } from '../reelsWords';

// Invented words only.
const piece = (id: number, reading: string | null = null): SongPiece => ({
  surface: `ご${id}`,
  reading,
  kind: 'word',
  wordId: id,
  gloss: `gloss ${id}; more`,
  furigana: [{ text: `ご${id}`, reading }],
});
const line = (text: string): FeedLine => ({ i: 0, tMs: 0, text, jp: true, repeat: 1, firstIndex: 0, pieces: [] });
const entry = (id: number, slug = 'a'): LearnEntry => ({ wordId: id, piece: piece(id, id === 2 ? 'ごに' : null), slug, line: line(`line ${id}`), key: `${slug}:${id}` });
const titles = { a: 'Night', b: 'Dawn' };

describe('the Words sheet rows', () => {
  it('lists only words that are in My words, in order', () => {
    const rows = wordRows([entry(1), entry(2), entry(3)], new Set([1, 3]), titles, new Map(), new Set());
    expect(rows.map((r) => r.wordId)).toEqual([1, 3]);
  });

  it('a word with only a flashcard is not listed (its remove would do nothing)', () => {
    expect(wordRows([entry(1)], new Set(), titles, new Map(), new Set())).toEqual([]);
  });

  it('gives each row its word, reading, gloss, song, pips and the line to play', () => {
    const [row] = wordRows([entry(2, 'b')], new Set([2]), titles, new Map([[2, 2]]), new Set());
    expect(row).toMatchObject({
      wordId: 2,
      surface: 'ご2',
      reading: 'ごに',
      gloss: 'gloss 2; more',
      songTitle: 'Dawn',
      slug: 'b',
      key: 'b:2',
      lineText: 'line 2',
      pips: 2,
      recognised: false,
    });
    expect(row.entry.wordId).toBe(2);
  });

  it('pips are 0 for a word never met, and never above 3', () => {
    const rows = wordRows([entry(1), entry(2)], new Set([1, 2]), titles, new Map([[2, 9]]), new Set());
    expect(rows.map((r) => r.pips)).toEqual([0, 3]);
  });

  it('an empty list when nothing is saved', () => {
    expect(wordRows([], new Set([1]), titles, new Map(), new Set())).toEqual([]);
  });

  it('VoiceOver reads the word, reading, first meaning, song and pips', () => {
    const [row] = wordRows([entry(2, 'b')], new Set([2]), titles, new Map([[2, 1]]), new Set());
    expect(rowLabel(row)).toBe('ご2, ごに, gloss 2, Dawn, met 1 of 3 times');
    const [known] = wordRows([entry(2, 'b')], new Set([2]), titles, new Map([[2, 1]]), new Set([2]));
    expect(rowLabel(known)).toBe('ご2, ごに, gloss 2, Dawn, met 1 of 3 times, recognised');
  });
});
