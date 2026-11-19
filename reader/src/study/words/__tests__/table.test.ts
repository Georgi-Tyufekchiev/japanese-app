import { describe, expect, it } from 'vitest';

import type { Word } from '@/types/kanji';

import { actionTargets, clickRow, NO_SELECTION, nextSort, sortWords } from '../table';

const word = (id: number, fields: Partial<Word>): Word => ({
  id,
  word: '',
  reading: '',
  furigana: [],
  senses: [],
  meaning: '',
  jlpt: null,
  vocabJlpt: null,
  rank: 0,
  conjugation: null,
  usage: 0,
  pitch: [],
  ...fields,
});

const words = [
  word(1, { word: '食べる', reading: 'たべる', meaning: 'to eat', jlpt: 5, vocabJlpt: 5, usage: 300, knowledge: 'learning' }),
  word(2, { word: '番線', reading: 'ばんせん', meaning: 'track number', jlpt: null, vocabJlpt: null, usage: 2, knowledge: 'new' }),
  word(3, { word: '静か', reading: 'しずか', meaning: 'quiet', jlpt: 5, vocabJlpt: 5, usage: 120, knowledge: 'known' }),
];
const ids = (list: Word[]) => list.map((w) => w.id);

describe('the words table', () => {
  it('sorts by a column, keeping the loaded order for ties', () => {
    expect(ids(sortWords(words, { column: 'order', descending: false }))).toEqual([1, 2, 3]);
    expect(ids(sortWords(words, { column: 'state', descending: true }))).toEqual([3, 1, 2]);
    expect(ids(sortWords(words, { column: 'usage', descending: false }))).toEqual([1, 3, 2]);
    expect(ids(sortWords(words, { column: 'jlpt', descending: false }))).toEqual([1, 3, 2]);
    expect(ids(sortWords(words, { column: 'meaning', descending: false }))).toEqual([3, 1, 2]);
    expect(nextSort({ column: 'state', descending: false }, 'state')).toEqual({ column: 'state', descending: true });
    expect(nextSort({ column: 'state', descending: true }, 'word')).toEqual({ column: 'word', descending: false });
  });

  it('selects like a file manager: click, Ctrl-click, Shift-click', () => {
    const rows = [10, 11, 12, 13, 14];
    let s = clickRow(NO_SELECTION, rows, 11);
    expect([...s.ids]).toEqual([11]);
    s = clickRow(s, rows, 13, { shift: true });
    expect([...s.ids]).toEqual([11, 12, 13]);
    s = clickRow(s, rows, 12, { ctrl: true });
    expect([...s.ids].sort()).toEqual([11, 13]);
    s = clickRow(s, rows, 14, { shift: true, ctrl: true });
    expect([...s.ids].sort()).toEqual([11, 12, 13, 14]);
    expect([...clickRow(s, rows, 10).ids]).toEqual([10]);
  });

  it('applies an action to the selection, or to a row outside it', () => {
    const s = clickRow(clickRow(NO_SELECTION, [1, 2, 3], 1), [1, 2, 3], 2, { ctrl: true });
    expect(actionTargets(s, 2).sort()).toEqual([1, 2]);
    expect(actionTargets(s, 3)).toEqual([3]);
  });
});
