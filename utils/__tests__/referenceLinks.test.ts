import { referenceLinksByPiece } from '@/utils/referencePages';
import type { Piece } from '@/utils/sentence';

/** A sentence from its pieces' texts; the probe only looks at text and positions. */
const sentence = (...texts: string[]) => {
  let start = 0;
  const pieces: Piece[] = texts.map((text) => {
    const piece: Piece = /^[、。？]$/.test(text)
      ? { kind: 'punctuation', text, start }
      : { kind: 'unknown', text, start, furigana: [{ text }] };
    start += text.length;
    return piece;
  });
  return { text: texts.join(''), pieces };
};

describe('referenceLinksByPiece', () => {
  it('links a question word to Making questions', () => {
    const s = sentence('これ', 'は', '何', 'です', 'か', '？');
    const link = referenceLinksByPiece(s).get(s.pieces[2].start);
    expect([link?.page.key, link?.page.route, link?.head]).toEqual(['questions', '/lessons/questions', '何']);
    expect(referenceLinksByPiece(sentence('どこ', 'へ', '行く', 'の', '？')).get(0)?.page.key).toBe('questions');
  });

  it('links a sentence starter only where it opens the sentence, on each piece it was split into', () => {
    const open = sentence('それ', 'で', '、', '帰り', 'ました', '。');
    const links = referenceLinksByPiece(open);
    expect([links.get(0)?.page.key, links.get(2)?.page.key, links.get(2)?.head]).toEqual(['connectors', 'connectors', 'それで']);
    expect(links.has(open.pieces[2].start)).toBe(false);
    expect(referenceLinksByPiece(sentence('私', 'は', 'それ', 'で', '帰り', 'ました', '。')).size).toBe(0);
  });

  it('links nothing for other words', () => {
    expect(referenceLinksByPiece(sentence('静か', 'です', '。')).size).toBe(0);
    expect(referenceLinksByPiece(sentence('何か', 'ある', '。')).size).toBe(0);
  });
});
