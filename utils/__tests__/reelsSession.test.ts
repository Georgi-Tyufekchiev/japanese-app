import type { FeedLine, FeedSong, SongPiece } from '../reelsFeed';
import { MIN_BATCH, PREFETCH, moreCards, needsMore, startSession } from '../reelsSession';

const piece = (id: number): SongPiece => ({ surface: `ご${id}`, reading: null, kind: 'word', wordId: id, gloss: `gloss ${id}`, furigana: [{ text: `ご${id}`, reading: null }] });

/** An invented song of `n` lines, two new words each, every line different. */
function song(slug: string, n: number): FeedSong {
  const lines: FeedLine[] = [];
  for (let i = 0; i < n; i++) {
    lines.push({ i, tMs: i * 3000, text: `invented ${i}`, jp: true, repeat: 1, firstIndex: i, pieces: [piece(i * 2 + 1), piece(i * 2 + 2)] });
  }
  return { slug, lines };
}

const inputs = { knowledge: new Map<number, 'new' | 'learning' | 'known'>(), video: [] as string[], savedFrom: {} };

describe('the reels session', () => {
  it('starts with line cards only, at least a batch', () => {
    const s = startSession([song('1', 40)], inputs, 7);
    expect(s.cards.length).toBeGreaterThanOrEqual(MIN_BATCH);
    expect(new Set(s.cards.map((c) => c.type))).toEqual(new Set(['line']));
  });

  it('is the same for the same seed', () => {
    const a = startSession([song('1', 40)], inputs, 7);
    const b = startSession([song('1', 40)], inputs, 7);
    expect(a.cards.map((c) => c.key)).toEqual(b.cards.map((c) => c.key));
  });

  it('adds more cards without changing the ones before', () => {
    const a = startSession([song('1', 40)], inputs, 7);
    const b = moreCards(a, inputs);
    expect(b.cards.length).toBeGreaterThan(a.cards.length);
    expect(b.cards.slice(0, a.cards.length)).toEqual(a.cards);
    expect(b.state.shown).toBeGreaterThan(a.state.shown);
  });

  it('a small song still gives cards, and a song with nothing gives none', () => {
    expect(startSession([song('1', 3)], inputs, 1).cards.length).toBeGreaterThan(0);
    const none = startSession([{ slug: '2', lines: [] }], inputs, 1);
    expect(none.cards).toEqual([]);
    expect(moreCards(none, inputs).cards).toEqual([]);
  });

  it('asks for more when the learner is near the last card', () => {
    expect(needsMore(0, 30)).toBe(false);
    expect(needsMore(30 - PREFETCH, 30)).toBe(true);
    expect(needsMore(29, 30)).toBe(true);
  });
});
