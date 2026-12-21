import type { FeedLine, FeedSong, SongPiece } from '../reelsFeed';
import { MIN_BATCH, PREFETCH, insertCard, markReviewed, moreCards, needsMore, startSession, withCardAt } from '../reelsSession';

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
  it('starts with at least a batch of cards of every kind the feed gives', () => {
    const s = startSession([song('1', 40)], inputs, 7);
    expect(s.cards.length).toBeGreaterThanOrEqual(MIN_BATCH);
    // no video: meaning quizzes only (every 5th card), never a hearing quiz
    expect(s.cards.map((c) => c.type)).toContain('quiz');
    expect(s.cards.filter((c) => c.type === 'quiz').every((c) => c.type === 'quiz' && c.kind === 'meaning')).toBe(true);
    expect(s.cards.map((c) => c.type === 'quiz')).toEqual(s.cards.map((_, n) => (n + 1) % 5 === 0));
  });

  it('with a video the quizzes alternate hearing and meaning, starting with hearing at the 5th card', () => {
    const s = startSession([song('1', 40)], { ...inputs, video: ['1'] }, 7);
    const kinds = s.cards.flatMap((c) => (c.type === 'quiz' ? [c.kind] : []));
    expect(kinds.slice(0, 4)).toEqual(['hear', 'meaning', 'hear', 'meaning']);
    expect(s.cards[4].type).toBe('quiz');
  });

  it('once 3 saved words are in the songs, every 7th card is a Remember card', () => {
    // words saved from many different lines, so a Remember card has a line that was not shown lately
    const knowledge = new Map<number, 'new' | 'learning' | 'known'>(Array.from({ length: 30 }, (_, n) => [n * 2 + 1, 'learning']));
    const s = startSession([song('1', 40)], { ...inputs, knowledge }, 7);
    expect(s.cards[6].type).toBe('remember');
    expect(s.cards[13].type).toBe('remember');
    // before 3 saved words there is no Remember card
    const two = startSession([song('1', 40)], { ...inputs, knowledge: new Map([[1, 'learning'], [2, 'learning']]) }, 7);
    expect(two.cards.some((c) => c.type === 'remember')).toBe(false);
  });

  it('every 3rd card is a line with a saved word, when there is one', () => {
    const knowledge = new Map<number, 'new' | 'learning' | 'known'>([[1, 'learning'], [2, 'learning'], [3, 'learning']]);
    const s = startSession([song('1', 40)], { ...inputs, knowledge }, 7);
    const third = s.cards[2];
    expect(third.type).toBe('line');
    if (third.type === 'line') expect(third.why).toBe('saved');
  });

  it('a song with too few words for three choices gives no quiz', () => {
    const tiny: FeedSong = { slug: '3', lines: [{ i: 0, tMs: 0, text: 'x', jp: true, repeat: 1, firstIndex: 0, pieces: [piece(1), piece(2)] }] };
    const s = startSession([tiny], { ...inputs, video: ['3'] }, 1);
    expect(s.cards.length).toBeGreaterThan(0);
    expect(s.cards.every((c) => c.type === 'line')).toBe(true);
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

  it('puts a card in the list and keeps the feed going', () => {
    const a = startSession([song('1', 40)], inputs, 7);
    const card = a.cards[10];
    const b = withCardAt(a, 2, card);
    expect(b.cards).toHaveLength(a.cards.length + 1);
    expect(b.cards[2]).toBe(card);
    expect(b.cards[3]).toBe(a.cards[2]);
    expect(moreCards(b, inputs).cards.slice(0, b.cards.length)).toEqual(b.cards);
    expect(insertCard([1, 2, 3], 99, 4)).toEqual([1, 2, 3, 4]);
    expect(insertCard([1, 2, 3], -5, 0)).toEqual([0, 1, 2, 3]);
  });

  it('remembers when a word was reviewed, without changing the session it came from', () => {
    const a = startSession([song('1', 40)], inputs, 7);
    const b = markReviewed(a, 5, 123);
    expect(b.state.review[5]).toBe(123);
    expect(a.state.review[5]).toBeUndefined();
    expect(markReviewed(b, 6, 456).state.review).toEqual({ 5: 123, 6: 456 });
  });

  it('asks for more when the learner is near the last card', () => {
    expect(needsMore(0, 30)).toBe(false);
    expect(needsMore(30 - PREFETCH, 30)).toBe(true);
    expect(needsMore(29, 30)).toBe(true);
  });
});
