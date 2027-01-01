import { describe, expect, it } from 'vitest';

import type { Piece } from '@/utils/sentence';

import { groupPieces } from '../Interlinear';

const word = (text: string) => ({ kind: 'unknown', text }) as unknown as Piece;
const mark = (text: string) => ({ kind: 'punctuation', text }) as unknown as Piece;
const grouped = (pieces: Piece[]) => groupPieces(pieces).map((u) => `${u.before}|${u.piece?.text ?? ''}|${u.after}`);

describe('groupPieces', () => {
  it('keeps punctuation with the word before it and an opening bracket with the word after it', () => {
    expect(grouped([word('本'), mark('は、「'), word('これ'), mark('」'), word('です'), mark('。')])).toEqual(['|本|は、', '「|これ|」', '|です|。']);
  });

  it('keeps a piece’s own index, and punctuation with nowhere else to go', () => {
    expect(groupPieces([mark('「'), word('本')])[0]).toMatchObject({ index: 1, before: '「' });
    expect(grouped([mark('…'), word('本'), mark('「')])).toEqual(['…|本|「']);
    expect(grouped([mark('。')])).toEqual(['。||']);
  });
});
