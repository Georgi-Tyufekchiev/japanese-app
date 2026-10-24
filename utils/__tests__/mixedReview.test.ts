import type { Flashcard } from '@/types/review';

import { orderMix } from '../mixedReview';

function card(label: string, practice = false): Flashcard {
  const card = { kind: 'kanji', refId: 0, label, reading: null, conjugation: null } as const;
  return { ...card, repetition: 0, interval: 0, easeFactor: 2.5, isNew: false, practice };
}

describe('orderMix', () => {
  it('puts every graded card before the practice top-ups, mixing the kinds', () => {
    const order = orderMix([[card('日'), card('月', true)], [card('食')], [card('大', true), card('静')]]);
    expect(order.slice(0, 3).map((c) => c.label).sort()).toEqual(['日', '食', '静'].sort());
    expect(order.slice(3).every((c) => c.practice)).toBe(true);
    expect(order).toHaveLength(5);
  });
});
