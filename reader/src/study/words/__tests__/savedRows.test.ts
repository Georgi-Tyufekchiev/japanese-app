// A word's saved lines: one row per text, the word marked by which dictionary word it is, each moment's key kept.
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));
vi.mock('@/services/db/connection', () => ({ getDatabase: () => ({}) }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

import { savedRow, savedTexts } from '../WordPane';

const line = (key: string, text: string, startMs: number): SavedLine => ({
  key,
  text,
  translation: `English ${key}`,
  translationBy: null,
  card: null,
  wordId: 5,
  sourceKind: 'youtube',
  sourceRef: 'videoAAAAAA',
  sourceTitle: 'A',
  startMs,
  endMs: startMs + 1,
  createdAt: '',
  updatedAt: '',
});

const piece = (id: number): Piece => ({ kind: 'word', text: 'x', start: 0, match: { word: { id }, steps: [] } as never, furigana: [], alternatives: [] });

describe('a word’s saved lines', () => {
  const lines = [line('b', '雨。', 2), line('a', '雨。', 1), line('c', '雪。', 3)];

  it('are one row per text', () => {
    expect(savedTexts(lines).map((records) => records.map((r) => r.key))).toEqual([['b', 'a'], ['c']]);
  });

  it('mark the word by its id and keep every moment’s key', () => {
    const breakdown: SentenceBreakdown = { text: '雨。', pieces: [piece(1), piece(5)], kanji: {} };
    const row = savedRow(5, savedTexts(lines)[0], breakdown);
    expect(row.highlight).toEqual([1]);
    expect([row.savedKey, row.english, row.occurrences?.map((m) => m.keys[0])]).toEqual(['b', 'English b', ['a']]);
  });
});
