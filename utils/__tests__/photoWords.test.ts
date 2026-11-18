import type { Word } from '@/types/kanji';
import {
  cellVariants,
  deinflectedVariants,
  holdsWord,
  isContentWord,
  matchPhotoCells,
  notePhrase,
  parseCell,
  pickExample,
  readPhotoLines,
  sentenceBounds,
  tableOrder,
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

  it('keeps a spaced-out sentence whole, without its spaces, and where they were', () => {
    expect(readPhotoLines(['わたしは がくせいです。'])).toEqual([{ kind: 'sentence', text: 'わたしはがくせいです。', line: 0, breaks: [4] }]);
    expect(readPhotoLines(['ほんを　あげました。'])).toEqual([{ kind: 'sentence', text: 'ほんをあげました。', line: 0, breaks: [3] }]);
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

  const target = (w: Word, text: string, line: number) => ({ word: w, text, reading: null, line, row: 0 });

  it('picks the nearest longer line after the word that holds it, with the English after it', () => {
    expect(pickExample(target(taberu, '食べる', 0), examples)).toMatchObject({
      text: '毎朝パンを食べます。',
      translation: 'I eat bread every morning.',
    });
    expect(pickExample(target(hou, '方', 0), examples)).toBeNull();
  });

  it('only takes text that ends like a sentence as a translation, never a word gloss', () => {
    expect(translationAfter(readPhotoLines(['水を飲みます。', 'water']), 0)).toBe('');
    expect(translationAfter(readPhotoLines(['水を飲みます。', 'I drink water.']), 0)).toBe('I drink water.');
    // A table's Bulgarian glosses, however many words: not the example's translation.
    expect(translationAfter(readPhotoLines(['でんわを　かけます。', 'Звъня, обаждам се (по телефона)']), 0)).toBe('');
    expect(translationAfter(readPhotoLines(['おとうさんに　なにをあげますか。', 'Тате (обръщение)']), 0)).toBe('');
  });

  it('leaves particles, auxiliaries and lone kana out of a broken-down line', () => {
    expect(isContentWord({ senses: [{ pos: ['prt'], glosses: [], misc: [] }] }, 'を')).toBe(false);
    expect(isContentWord({ senses: [{ pos: ['cop', 'aux-v'], glosses: [], misc: [] }] }, 'です')).toBe(false);
    expect(isContentWord({ senses: [{ pos: ['n', 'adv'], glosses: [], misc: [] }] }, '毎朝')).toBe(true);
    expect(isContentWord({ senses: [{ pos: ['n'], glosses: [], misc: [] }] }, 'の')).toBe(false);
  });
});

describe('a kana-first table with kanji spellings in brackets (Agora)', () => {
  const ageru = word(1352320, 0, '上げる', 'あげる', { conjugation: 'v1', rank: 42 });
  const kariru = word(1323560, 0, '借りる', 'かりる', { conjugation: 'v1', rank: 13 });
  const karu = word(1592610, 0, '刈る', 'かる', { conjugation: 'v5r', rank: 30 });
  const kasu = word(1411160, 0, '貸す', 'かす', { conjugation: 'v5s' });
  const kakeru = word(1207610, 0, '掛ける', 'かける', { conjugation: 'v1', rank: 20 });
  const kakeru2 = word(1244720, 0, '駆ける', 'かける', { conjugation: 'v1', rank: 23 });
  const sumimasen = word(1295060, 99, 'すみません', 'すみません', { senses: [{ pos: ['int'], glosses: ['excuse me'], misc: [] }] });
  const sumu = word(1295070, 0, '済む', 'すむ', { conjugation: 'v5m' });
  const hana = word(1194500, 0, '花', 'はな');
  const hana2 = word(1486720, 0, '鼻', 'はな', { rank: 8 });
  const kami = word(1311530, 0, '紙', 'かみ', { rank: 3 });
  const te = word(1327190, 0, '手', 'て', { rank: 1 });
  const agora = new Map<string, Word[]>();
  for (const w of [ageru, kariru, karu, kasu, kakeru, kakeru2, sumimasen, sumu, hana, hana2, kami, te]) {
    for (const form of new Set([w.word, w.reading])) agora.set(form, [...(agora.get(form) ?? []), w]);
  }
  const look = (form: string) => agora.get(form) ?? [];

  it('reads the kana before a bracket as the reading of its kanji spelling, spaced or not, any brackets', () => {
    expect(parseCell('おしえます[教えます]')).toEqual({ text: '教えます', reading: 'おしえます' });
    expect(parseCell('はな［花］')).toEqual({ text: '花', reading: 'はな' });
    expect(readPhotoLines(['かします [貸します]'])).toEqual([{ kind: 'cell', text: '貸します', reading: 'かします', line: 0 }]);
    expect(readPhotoLines(['ちち [父] *'])).toEqual([{ kind: 'cell', text: '父', reading: 'ちち', line: 0 }]);
  });

  it('keeps any other bracket as a note on the cell, never a word of its own', () => {
    expect(parseCell('かけます（電話を～）')).toEqual({ text: 'かけます', reading: null, note: '電話を～' });
    expect(parseCell('ケータイ（でんわ）')).toEqual({ text: 'ケータイ', reading: null, note: 'でんわ' });
    expect(readPhotoLines(['ケータイ (でんわ)'])).toEqual([{ kind: 'cell', text: 'ケータイ', reading: null, line: 0, note: 'でんわ' }]);
    expect(readPhotoLines(['かけます (電話を〜)'])[0]).toMatchObject({ text: 'かけます', note: '電話を〜' });
    expect(notePhrase({ text: 'かけます', reading: null, note: '電話を～' })).toBe('電話をかけます');
    expect(notePhrase({ text: 'ケータイ', reading: null, note: 'でんわ' })).toBeNull();
  });

  it('skips Cyrillic like English, and drops the stray marks', () => {
    const pieces = readPhotoLines(['СЕДМИ УРОК', 'Дума Превод Пример', 'あげます Давам ほんを　あげました。', '2']);
    expect(pieces.map((p) => p.kind)).toEqual(['english', 'english', 'cell', 'english', 'sentence']);
  });

  it('undoes the ます form, the reading the same way as the spelling', () => {
    expect(deinflectedVariants('教えます', 'おしえます')[0]).toEqual({ text: '教える', reading: 'おしえる', type: 'v1', steps: 1 });
    expect(deinflectedVariants('あげました', null).map((v) => v.text)).toContain('あげる');
  });

  it('matches a ます form by its dictionary form, the bracket deciding the entry, the common one without it', () => {
    const pieces = readPhotoLines(['あげます', 'かります [借ります]', 'かします［貸します］', 'かけます', 'はな [花]', 'て [手]', 'すみません']);
    const { matches } = matchPhotoCells(pieces, look);
    expect(matches.map((m) => m.word?.word ?? null)).toEqual(['上げる', '借りる', '貸す', '掛ける', '花', '手', 'すみません']);
  });

  it("lets a usage note's entry win among the cell's candidates", () => {
    const pieces = readPhotoLines(['かけます（〜を走る）']);
    const { matches } = matchPhotoCells(pieces, look, new Map([[0, new Set([1244720])]]));
    expect(matches[0].word?.word).toBe('駆ける');
  });

  const example = (text: string, breaks: number[], piece: number, line: number): ExampleLine => ({
    piece,
    text,
    line,
    entries: new Set(),
    bounds: sentenceBounds(text, breaks, []),
    translation: '',
  });

  it('finds a kana word in an example on its edges only, conjugated too', () => {
    expect(holdsWord(example('セロテープをかいます。', [6], 0, 0), te, ['手', 'て'])).toBe(false);
    expect(holdsWord(example('てでたべます。', [2], 0, 0), te, ['手', 'て'])).toBe(true);
    // かみ ends before the を that closes its phrase, even where the breakdown reads かみを切る as one expression.
    expect(holdsWord(example('かみをきります。', [3], 0, 0), kami, ['紙', 'かみ'])).toBe(true);
    const ageta = pickExample({ word: ageru, text: 'あげます', reading: null, line: 0, row: 0 }, [example('ほんをあげました。', [3], 1, 2)]);
    expect(ageta?.text).toBe('ほんをあげました。');
  });

  it('read column by column, takes the example in the same row of its column', () => {
    // The words are pieces 0-2 and every example comes after them.
    const examples = [example('ほんをあげました。', [3], 3, 3), example('ほんをかりました。', [3], 4, 4), example('はなをあげます。', [3], 5, 5)];
    expect(tableOrder([0, 1, 2], examples)).toBe('columns');
    expect(tableOrder([0, 2, 4], examples.map((e, i) => ({ ...e, piece: 1 + i * 2 })))).toBe('rows');
    const at = (w: Word, text: string, row: number) =>
      pickExample({ word: w, text, reading: null, line: row, row }, examples, 'columns')?.text;
    expect(at(ageru, 'あげます', 0)).toBe('ほんをあげました。');
    expect(at(kariru, '借ります', 1)).toBe('ほんをかりました。');
    expect(at(hana, '花', 2)).toBe('はなをあげます。');
  });
});
