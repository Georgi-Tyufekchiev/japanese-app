import type { Word } from '@/types/kanji';
import {
  cellVariants,
  isContentWord,
  matchPhotoCells,
  parseCell,
  pickExample,
  readPhotoLines,
  translationAfter,
  type ExampleLine,
} from '@/utils/photoWords';

/** A dictionary word for the fake lookup: entry `entry`, spelling index `spelling`. */
function word(entry: number, spelling: number, text: string, reading: string, extra: Partial<Word> = {}): Word {
  return {
    id: entry * 100 + spelling,
    word: text,
    reading,
    furigana: [],
    senses: [{ pos: ['n'], glosses: ['x'], misc: [] }],
    meaning: 'x',
    jlpt: null,
    rank: 30,
    conjugation: null,
    usage: 0,
    pitch: [],
    common: true,
    ...extra,
  } as Word;
}

const taberu = word(1358280, 0, '食べる', 'たべる', { rank: 25, usage: 762 });
const hou = word(1516930, 0, '方', 'ほう', { rank: 12, usage: 635 });
const kata = word(1516925, 0, '方', 'かた', { usage: 208 });
const hou2 = word(1517150, 0, '法', 'ほう', { usage: 49 });
const toire = word(1084810, 99, 'トイレ', 'トイレ');
const benkyou = word(1512670, 0, '勉強', 'べんきょう');

/** word_forms: each spelling and reading of each word. */
const FORMS = new Map<string, Word[]>();
for (const w of [taberu, hou, kata, hou2, toire, benkyou]) {
  for (const form of new Set([w.word, w.reading])) FORMS.set(form, [...(FORMS.get(form) ?? []), w]);
}
const lookup = (form: string) => FORMS.get(form) ?? [];

describe('readPhotoLines', () => {
  it('skips Latin-only lines as English and keeps Japanese cells and sentences', () => {
    const pieces = readPhotoLines(['食べる', 'たべる', 'to eat', '毎朝パンを食べます。', 'I eat bread every morning.', '— 12 —']);
    expect(pieces.map((p) => [p.kind, p.text])).toEqual([
      ['cell', '食べる'],
      ['cell', 'たべる'],
      ['english', 'to eat'],
      ['sentence', '毎朝パンを食べます。'],
      ['english', 'I eat bread every morning.'],
    ]);
  });

  it('splits a row read as one line into its cells, its English and its sentence', () => {
    const pieces = readPhotoLines(['1. 食べる たべる to eat 毎朝パンを食べます。']);
    expect(pieces.map((p) => [p.kind, p.text])).toEqual([
      ['cell', '食べる'],
      ['cell', 'たべる'],
      ['english', 'to eat'],
      ['sentence', '毎朝パンを食べます。'],
    ]);
    expect(pieces.every((p) => p.line === 0)).toBe(true);
  });

  it('takes a reading in brackets, whole or kanji by kanji, and drops a bracketed する or な', () => {
    expect(parseCell('食べる（たべる）')).toEqual({ text: '食べる', reading: 'たべる' });
    expect(parseCell('食べる(たべる)')).toEqual({ text: '食べる', reading: 'たべる' });
    expect(parseCell('食[た]べる')).toEqual({ text: '食べる', reading: 'たべる' });
    expect(parseCell('勉強（べんきょう）する')).toEqual({ text: '勉強する', reading: 'べんきょうする' });
    expect(parseCell('勉強（する）')).toEqual({ text: '勉強', reading: null });
    expect(parseCell('〜さん')).toEqual({ text: 'さん', reading: null });
    const [cell] = readPhotoLines(['方 （かた）']);
    expect(cell).toMatchObject({ kind: 'cell', text: '方', reading: 'かた' });
  });

  it('leaves out the header row of a table', () => {
    expect(readPhotoLines(['単語 読み方 意味 例文', '食べる'])).toEqual([{ kind: 'cell', text: '食べる', reading: null, line: 1 }]);
    // One heading alone may be a word on the page: kept.
    expect(readPhotoLines(['ことば'])).toHaveLength(1);
  });

  it('keeps a spaced-out sentence whole, without its spaces', () => {
    expect(readPhotoLines(['わたしは がくせいです。'])).toEqual([{ kind: 'sentence', text: 'わたしはがくせいです。', line: 0 }]);
  });

  it('tries a cell without its する or な, and with OCR katakana slips as hiragana', () => {
    expect(cellVariants('勉強する', 'べんきょうする').map((v) => v.text)).toEqual(['勉強する', '勉強']);
    expect(cellVariants('勉強する', 'べんきょうする')[1].reading).toBe('べんきょう');
    expect(cellVariants('食ベる', null).map((v) => v.text)).toContain('食べる');
  });
});

describe('matchPhotoCells', () => {
  it('takes a kana cell next to a kanji cell as its reading, which picks the entry', () => {
    const pieces = readPhotoLines(['方', 'かた', 'person', '方', 'direction']);
    const { matches, readings } = matchPhotoCells(pieces, lookup);
    expect(readings).toEqual(new Set([1]));
    expect(matches.map((m) => m.word?.id)).toEqual([kata.id, hou.id]);
  });

  it('takes a reading before the word too, and a kana word of its own stays a word', () => {
    const pieces = readPhotoLines(['たべる', '食べる', 'トイレ', 'toilet']);
    const { matches, readings } = matchPhotoCells(pieces, lookup);
    expect(readings).toEqual(new Set([0]));
    expect(matches.map((m) => m.word?.word)).toEqual(['食べる', 'トイレ']);
  });

  it('picks the common word for a kana cell, matches a する verb as its noun, and leaves unknown cells unmatched', () => {
    const pieces = readPhotoLines(['ほう', '勉強する', 'ロロロ', 'た']);
    const { matches } = matchPhotoCells(pieces, lookup);
    // The lone た is left out (furigana or a stray mark).
    expect(matches.map((m) => m.word?.word ?? null)).toEqual(['方', '勉強', null]);
  });
});

describe('examples and content words', () => {
  const lines = readPhotoLines(['食べる', '毎朝パンを食べます。', 'I eat bread every morning.', '飲む', '水を飲みます。']);
  const examples: ExampleLine[] = [
    { piece: 1, text: '毎朝パンを食べます。', line: 1, entries: new Set([1358280]), translation: translationAfter(lines, 1) },
    { piece: 4, text: '水を飲みます。', line: 4, entries: new Set([1]), translation: '' },
  ];

  it('picks the nearest longer line after the word that holds it, with the English after it', () => {
    expect(pickExample(taberu, '食べる', 0, examples)).toMatchObject({ text: '毎朝パンを食べます。', translation: 'I eat bread every morning.' });
    expect(pickExample(hou, '方', 0, examples)).toBeNull();
  });

  it('only takes English that reads like a sentence as a translation', () => {
    expect(translationAfter(readPhotoLines(['水を飲みます。', 'water']), 0)).toBe('');
    expect(translationAfter(readPhotoLines(['水を飲みます。', 'I drink water.']), 0)).toBe('I drink water.');
  });

  it('leaves particles, auxiliaries and lone kana out of a broken-down line', () => {
    expect(isContentWord({ senses: [{ pos: ['prt'], glosses: [], misc: [] }] }, 'を')).toBe(false);
    expect(isContentWord({ senses: [{ pos: ['cop', 'aux-v'], glosses: [], misc: [] }] }, 'です')).toBe(false);
    expect(isContentWord({ senses: [{ pos: ['n', 'adv'], glosses: [], misc: [] }] }, '毎朝')).toBe(true);
    expect(isContentWord({ senses: [{ pos: ['n'], glosses: [], misc: [] }] }, 'の')).toBe(false);
  });
});
