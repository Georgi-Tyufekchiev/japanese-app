import { analyse, type LexEntry, type MorphDictionary } from '../lattice';

const entry = (surface: string, leftId: number, rightId: number, cost: number, pos = 'X'): LexEntry => ({
  surface,
  leftId,
  rightId,
  cost,
  pos,
  cType: '',
  cForm: '',
  kana: 'カナ',
  lemma: surface,
});

/** A tiny dictionary; unknown words get ids 9. The matrix key is "right,left"; unlisted pairs cost 1000. */
function dictionary(words: LexEntry[], matrix: Record<string, number>): MorphDictionary {
  const bySurface = new Map<string, LexEntry[]>();
  for (const w of words) bySurface.set(w.surface, [...(bySurface.get(w.surface) ?? []), w]);
  return {
    maxSurfaceLength: 4,
    entries: (surfaces) => new Map(surfaces.filter((s) => bySurface.has(s)).map((s) => [s, bySurface.get(s) ?? []])),
    cost: (right, left) => matrix[`${right},${left}`] ?? 1000,
    charClass: (cp) => (cp === 0x20 ? 'SPACE' : cp >= 0x30a0 && cp <= 0x30ff ? 'KATAKANA' : 'DEFAULT'),
    classInfo: (name) =>
      name === 'KATAKANA' ? { invoke: true, group: true, length: 2 } : { invoke: false, group: true, length: 0 },
    unknownEntries: (name) => [entry('', 9, 9, 5000, name)],
  };
}

describe('analyse', () => {
  const words = [
    entry('私', 1, 1, 100, '代名詞'),
    entry('は', 2, 2, 100, '助詞-係助詞'),
    entry('行く', 3, 3, 100, '動詞-一般'),
    entry('行', 1, 1, 100, '名詞'),
    entry('く', 3, 3, 100, '動詞'),
  ];
  const matrix = { '0,1': 0, '1,2': 0, '2,3': 0, '3,0': 0, '1,3': 0, '2,1': 0, '1,1': 0 };

  it('picks the cheapest path and splits the text', () => {
    const result = analyse('私は行く', dictionary(words, matrix));
    expect(result.map((m) => m.surface)).toEqual(['私', 'は', '行く']);
    expect(result.map((m) => m.start)).toEqual([0, 1, 2]);
    expect(result[1].pos).toEqual(['助詞', '係助詞']);
    expect(result[0].reading).toBe('かな');
  });

  it('uses the connection cost of previous.right -> next.left, in that order', () => {
    const cheapSplit = { '0,1': 0, '1,3': -500, '3,0': 0 };
    expect(analyse('行く', dictionary(words, cheapSplit)).map((m) => m.surface)).toEqual(['行', 'く']);
    // If the order were swapped, (3,1) would apply instead and the split would not be cheaper.
    const swapped = { '0,1': 0, '0,3': 0, '1,3': 1000, '3,1': -500, '3,0': 0 };
    expect(analyse('行く', dictionary(words, swapped)).map((m) => m.surface)).toEqual(['行く']);
  });

  it('groups an unknown katakana run and skips spaces', () => {
    const result = analyse('私は ペンキ', dictionary(words, { ...matrix, '2,9': 0, '9,0': 0 }));
    expect(result.map((m) => m.surface)).toEqual(['私', 'は', 'ペンキ']);
    expect(result[2].unknown).toBe(true);
    expect(result[2].start).toBe(3);
  });

  it('returns nothing for empty text', () => {
    expect(analyse('', dictionary(words, matrix))).toEqual([]);
  });
});
