import { contextParts } from '@/utils/contextCard';
import type { Piece } from '@/utils/sentence';

const word = (id: number, text: string, start: number, alternatives: number[] = []): Piece =>
  ({
    kind: 'word',
    text,
    start,
    furigana: [{ text }],
    match: { word: { id }, steps: [] },
    alternatives: alternatives.map((a) => ({ word: { id: a }, steps: [] })),
  }) as unknown as Piece;

describe('contextParts', () => {
  it("marks the breakdown's piece for the word, also when it is an alternative", () => {
    const pieces = [word(1, '昨日', 0), word(2, '映画', 3, [9])];
    expect(contextParts('昨日は映画を見た。', pieces, 2, ['映画'])).toEqual([
      { text: '昨日は', target: false },
      { text: '映画', target: true },
      { text: 'を見た。', target: false },
    ]);
    expect(contextParts('昨日は映画を見た。', pieces, 9, [])[1]).toEqual({ text: '映画', target: true });
  });

  it('falls back to the spelling or reading, then to the whole line unmarked', () => {
    expect(contextParts('えいがを見た', [], 5, ['映画', 'えいが'])).toEqual([
      { text: 'えいが', target: true },
      { text: 'を見た', target: false },
    ]);
    expect(contextParts('何もない', [], 5, ['映画', null])).toEqual([{ text: '何もない', target: false }]);
  });
});
