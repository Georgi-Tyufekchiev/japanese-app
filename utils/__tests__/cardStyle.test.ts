import { cardStyle } from '@/types/review';

const memory = (reps: number) => ({ stability: 3, difficulty: 5, state: 2, reps, lapses: 0, lastReview: '2026-10-01' });

describe('cardStyle', () => {
  it('reads kanji cards and new cards, and every card while the extra styles are off', () => {
    const off = { listeningCards: false };
    const on = { listeningCards: true };
    expect(cardStyle({ kind: 'kanji', memory: memory(4) }, on)).toBe('read');
    expect(cardStyle({ kind: 'word', memory: null }, on)).toBe('read');
    expect(cardStyle({ kind: 'word', memory: memory(5) }, off)).toBe('read');
  });

  it('takes turns through the styles that are on, review by review', () => {
    const listening = { listeningCards: true };
    expect([1, 2, 3, 4].map((reps) => cardStyle({ kind: 'word', memory: memory(reps) }, listening))).toEqual([
      'listen',
      'read',
      'listen',
      'read',
    ]);
  });

  it('adds the saved line to the turns when the word has one', () => {
    const off = { listeningCards: false };
    expect([1, 2].map((reps) => cardStyle({ kind: 'word', memory: memory(reps), hasSavedLine: true }, off))).toEqual([
      'context',
      'read',
    ]);
    expect(cardStyle({ kind: 'word', memory: null, hasSavedLine: true }, off)).toBe('read');
  });
});
