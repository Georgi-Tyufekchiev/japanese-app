import type { Piece } from '@/utils/sentence';
import { itemKanji, narabekaeRuby, narabekaeWords } from '@/utils/daily/narabekaeRuby';

/** A piece laid out as the breakdown makes it; only what the helpers read. */
const piece = (kind: 'word' | 'grammar', start: number, segments: { text: string; reading?: string }[], word?: { id: number; pos: string[] }): Piece => {
  const text = segments.map((s) => s.text).join('');
  if (kind === 'grammar') return { kind, text, start, furigana: segments, grammar: {} } as unknown as Piece;
  return {
    kind,
    text,
    start,
    furigana: segments,
    alternatives: [],
    match: { steps: [], word: { id: word!.id, senses: [{ pos: word!.pos, glosses: [], misc: [] }] } },
  } as unknown as Piece;
};

// 私は昨日 | 学校へ | 行き | ました。 (chunks are shown in another order)
const text = '私は昨日学校へ行きました。';
const pieces: Piece[] = [
  piece('word', 0, [{ text: '私', reading: 'わたし' }], { id: 1, pos: ['pn'] }),
  piece('grammar', 1, [{ text: 'は' }]),
  piece('word', 2, [{ text: '昨日', reading: 'きのう' }], { id: 2, pos: ['n-adv'] }),
  piece('word', 4, [{ text: '学校', reading: 'がっこう' }], { id: 3, pos: ['n'] }),
  piece('word', 6, [{ text: 'へ' }], { id: 4, pos: ['prt'] }),
  piece('word', 7, [{ text: '行', reading: 'い' }, { text: 'き' }], { id: 5, pos: ['v5k-s'] }),
  piece('word', 9, [{ text: 'ました' }], { id: 6, pos: ['aux-v'] }),
];
const item = {
  text,
  before: '私は',
  after: 'ました。',
  // shown: [行き, 昨日, 学校へ]… four chunks needed: 昨日 | 学校 | へ行 | き (a stand-in split that keeps the offsets honest)
  chunks: ['学校へ', '行き', '昨日', '、'],
  answer: [2, 0, 1, 3],
};
const full = { ...item, text: '私は昨日学校へ行き、ました。', after: 'ました。' };

describe('narabekaeRuby', () => {
  const levels = new Map<string, number | null>([['私', 5], ['昨', 5], ['日', 5], ['学', 5], ['校', 5], ['行', 4]]);

  it('keeps readings only over kanji harder than the level', () => {
    const ruby = narabekaeRuby({ ...item, text }, pieces, 5, levels);
    // 行 is N4, above N5: its chunk keeps the reading; 学校 (N5) does not.
    expect(ruby.chunks[1]).toEqual([{ text: '行', reading: 'い' }, { text: 'き' }]);
    expect(ruby.chunks[0]).toEqual([{ text: '学校' }, { text: 'へ' }]);
    expect(ruby.chunks[2]).toEqual([{ text: '昨日' }]);
    expect(ruby.before).toEqual([{ text: '私' }, { text: 'は' }]);
  });

  it('at a harder level the same kanji get none, and a kanji on no list always does', () => {
    expect(narabekaeRuby({ ...item, text }, pieces, 4, levels).chunks[1]).toEqual([{ text: '行' }, { text: 'き' }]);
    const unlisted = new Map<string, number | null>([['私', null]]);
    expect(narabekaeRuby({ ...item, text }, pieces, 5, unlisted).before[0]).toEqual({ text: '私', reading: 'わたし' });
  });

  it('puts each chunk at its place in the sentence whatever order it is shown in', () => {
    const ruby = narabekaeRuby({ ...item, text }, pieces, 5, new Map());
    expect(ruby.chunks[2]).toEqual([{ text: '昨日', reading: 'きのう' }]);
    expect(ruby.after.map((s) => s.text).join('')).toBe('ました。');
  });

  it('a segment cut by a chunk edge loses its reading, and text no piece covers stays plain', () => {
    const cut = { ...full, chunks: ['昨', '日学校へ', '行き、', ''], answer: [0, 1, 2, 3] };
    const ruby = narabekaeRuby({ ...cut, text: full.text }, pieces, 5, new Map());
    expect(ruby.chunks[0]).toEqual([{ text: '昨' }]);
    expect(ruby.chunks[2].map((s) => s.text).join('')).toBe('行き、');
  });

  it('a chunk without kanji is plain text', () => {
    const ruby = narabekaeRuby({ ...item, text }, pieces, 5, new Map());
    expect(ruby.after.every((s) => s.reading === undefined)).toBe(true);
  });
});

describe('itemKanji', () => {
  it('lists each kanji once', () => {
    expect(itemKanji([{ text: '学校へ行く' }, { text: '学生です' }]).sort()).toEqual(['校', '生', '学', '行'].sort());
  });
});

describe('narabekaeWords', () => {
  it('lists word pieces once, in order, without function words, with the sentence numbers', () => {
    const second: Piece[] = [piece('word', 0, [{ text: '学校', reading: 'がっこう' }], { id: 3, pos: ['n'] }), piece('word', 2, [{ text: 'です' }], { id: 7, pos: ['cop'] })];
    expect(narabekaeWords([pieces, second])).toEqual([
      { id: 1, sentences: [1] },
      { id: 2, sentences: [1] },
      { id: 3, sentences: [1, 2] },
      { id: 5, sentences: [1] },
    ]);
  });
});
