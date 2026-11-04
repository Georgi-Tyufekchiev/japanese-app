import {
  checkNarabekae,
  chunkWindows,
  generateNarabekae,
  makeNarabekaeItem,
  permutations,
  windowProblem,
  type NarabekaeSource,
  type PairScore,
} from '@/utils/daily/narabekae';
import type { Piece } from '@/utils/sentence';

// A tiny sentence by hand: words (ids 1…) and particles, as the breakdown gives them.
let start = 0;
let nextId = 1;
const at = (text: string) => {
  const s = start;
  start += text.length;
  return s;
};
const word = (text: string, pos = 'n'): Piece =>
  ({
    kind: 'word',
    text,
    start: at(text),
    furigana: [],
    alternatives: [],
    match: { word: { id: nextId++, word: text, reading: text, senses: [{ pos: [pos], glosses: [text], misc: [] }], conjugation: pos === 'v5r' ? 'v5r' : null }, steps: [] },
  }) as unknown as Piece;
const particle = (text: string): Piece => ({ kind: 'grammar', text, start: at(text), furigana: [], grammar: { text, kind: 'particle', meaning: text, note: '' } }) as Piece;
const stop = (text: string): Piece => ({ kind: 'punctuation', text, start: at(text) });

function sentence(): NarabekaeSource {
  start = 0;
  nextId = 1;
  // 私は 毎朝 公園で 犬と 走ります。
  const pieces = [word('私'), particle('は'), word('毎朝'), word('公園'), particle('で'), word('犬'), particle('と'), word('走ります', 'v5r'), stop('。')];
  return { sentenceId: 7, text: pieces.map((p) => p.text).join(''), english: 'I run with the dog in the park every morning.', pieces, patternId: null, highlight: [] };
}

// The corpus likes exactly the sentence's own joins.
const keyOf = (s: NarabekaeSource, text: string) => {
  const p = s.pieces.find((x) => x.text === text)!;
  return p.kind === 'word' ? String(p.match.word.id) : `g:${p.text}`;
};
const liking = (s: NarabekaeSource, pairs: [string, string][]): PairScore => {
  const known = new Map(pairs.map(([a, b]) => [`${keyOf(s, a)} ${keyOf(s, b)}`, 2]));
  return (prev, next) => known.get(`${prev} ${next}`) ?? 0;
};

describe('narabekae', () => {
  it('lists every order of four once', () => {
    const all = permutations(4);
    expect(all).toHaveLength(24);
    expect(new Set(all.map((o) => o.join())).size).toBe(24);
  });

  it('blanks four phrases in a row, leaving enough sentence around them', () => {
    const s = sentence();
    expect(chunkWindows(s).map((w) => w.chunks)).toEqual([['私は', '毎朝', '公園で', '犬と']]);
    // A pattern outside the four leaves nothing to blank.
    expect(chunkWindows({ ...s, highlight: [7] })).toEqual([]);
  });

  it('skips a sentence another order reads as well, and keeps one whose joins only fit in order', () => {
    const s = sentence();
    const [window] = chunkWindows(s);
    expect(windowProblem(s.pieces, window, () => 0)).toMatch(/reads as well/);
    const fits = liking(s, [
      ['は', '毎朝'],
      ['毎朝', '公園'],
      ['で', '犬'],
      ['と', '走ります'],
    ]);
    expect(windowProblem(s.pieces, window, fits)).toBeNull();
  });

  it('rejects two chunks ending in the same particle (they could swap)', () => {
    start = 0;
    nextId = 1;
    const pieces = [word('昨日'), word('駅'), particle('で'), word('友達'), particle('と'), word('店'), particle('で'), word('会いました', 'v5r'), stop('。')];
    const s: NarabekaeSource = { sentenceId: 8, text: '', english: null, pieces, patternId: null, highlight: [] };
    const [window] = chunkWindows(s);
    expect(windowProblem(pieces, window, () => 5)).toBe('two chunks end in the same particle');
  });

  it('makes an item that solves back to the sentence, shuffled and with a ★', () => {
    const s = sentence();
    const fits = liking(s, [
      ['は', '毎朝'],
      ['毎朝', '公園'],
      ['で', '犬'],
      ['と', '走ります'],
    ]);
    const item = makeNarabekaeItem(s, fits, 42)!;
    expect(item.before).toBe('');
    expect(item.after).toBe('走ります。');
    expect(item.answer.map((c) => item.chunks[c])).toEqual(['私は', '毎朝', '公園で', '犬と']);
    expect(item.answer).not.toEqual([0, 1, 2, 3]);
    expect(makeNarabekaeItem(s, fits, 42)).toEqual(item);

    const puzzle = generateNarabekae('2026-11-04', 4, [s, { ...s, sentenceId: 9 }], () => fits);
    expect(puzzle.items).toHaveLength(2);
    expect(checkNarabekae(puzzle)).toEqual(['2 sentences']);
    const broken = { ...puzzle, items: [{ ...item, answer: [0, 1, 2, 3] }] };
    expect(checkNarabekae(broken).some((p) => p.includes('the answer reads'))).toBe(true);
  });
});
