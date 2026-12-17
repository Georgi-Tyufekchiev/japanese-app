import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Piece } from '@/utils/sentence';

import { isUnread, lineFigures } from '../unreadLines';

const unknown = (text: string): Piece => ({ kind: 'unknown', text, start: 0, furigana: [] }) as Piece;
const sound = (text: string): Piece => ({ kind: 'unknown', text, start: 0, furigana: [], sound: true }) as Piece;
const guessed = (text: string): Piece => ({ kind: 'unknown', text, start: 0, furigana: [], name: { readings: [], kinds: [] } }) as Piece;
const named = (text: string): Piece => ({ kind: 'unknown', text, start: 0, furigana: [], name: { readings: ['たなか'], kinds: ['surname'] } }) as Piece;
const word = (): Piece => ({ kind: 'word', text: '夜', start: 0, furigana: [], match: { word: { id: 1 }, steps: [] }, alternatives: [] }) as unknown as Piece;
const line = (...pieces: Piece[]) => ({ text: 'x', kanji: {}, pieces }) as SentenceBreakdown;

describe('the unread figures stay honest about relabelled pieces', () => {
  it('a labelled-only line is not on the list but stays counted as having no word', () => {
    for (const piece of [sound('うっ'), guessed('あも'), unknown('ヒョンニム')]) {
      const terms = piece.text === 'ヒョンニム' ? new Set(['ヒョンニム']) : undefined;
      expect(isUnread(line(piece), terms)).toBe(false);
      expect(lineFigures([line(piece)], terms)).toMatchObject({ unread: 0, labelledOnly: 1, noWord: 1, read: 0 });
    }
  });

  it('a really read line is not counted, whether a word or a name from the dictionary', () => {
    expect(lineFigures([line(word()), line(named('田中'))])).toMatchObject({ unread: 0, labelledOnly: 0, noWord: 0, read: 2 });
  });

  it('an unread line is on the list and counted once, even beside a labelled piece', () => {
    const both = line(unknown('あいう'), sound('うっ'));
    expect(isUnread(both)).toBe(true);
    expect(lineFigures([both])).toMatchObject({ unread: 1, labelledOnly: 0, noWord: 1 });
  });
});
