import { mulberry32, type FeedCard, type FeedLine, type FeedSong, type SongPiece } from '../reelsFeed';
import { MIN_BATCH, PREFETCH, insertCard, lastKeysOf, markReviewed, markShown, moreCards, needsMore, recordQuizResult, replaceHearing, scheduleReturn, startSession, withCardAt, withoutQuestions, withQuestions, type FeedSession } from '../reelsSession';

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
    // no video: meaning quizzes only (every 5th card, once a word was seen), never a hearing quiz
    expect(s.cards.map((c) => c.type)).toContain('quiz');
    expect(s.cards.filter((c) => c.type === 'quiz').every((c) => c.type === 'quiz' && c.kind === 'meaning')).toBe(true);
    expect(s.cards.map((c) => c.type === 'quiz')).toEqual(s.cards.map((_, n) => n >= 9 && (n + 1) % 5 === 0));
  });

  it('with a video the quizzes alternate hearing and meaning, from the 10th card, when there is a word to ask', () => {
    const s = startSession([song('1', 40)], { ...inputs, video: ['1'] }, 7);
    const kinds = s.cards.flatMap((c) => (c.type === 'quiz' ? [c.kind] : []));
    expect(kinds.slice(0, 4)).toEqual(['meaning', 'hear', 'meaning', 'hear']);
    expect(s.cards[9].type).toBe('quiz');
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

describe('a song found unsure after its cards were made', () => {
  const heard = () => startSession([song('1', 40)], { ...inputs, video: ['1'] }, 7);
  const hearAt = (cards: readonly FeedCard[]) => cards.flatMap((c, n) => (c.type !== 'line' && c.kind === 'hear' ? [n] : []));

  it('asks the same words by meaning from the card on; answered and passed cards stay', () => {
    const a = heard();
    const [passed, current, later] = hearAt(a.cards);
    const b = replaceHearing(a, current, new Set(['1']), (card) => card === a.cards[later], mulberry32(1));
    expect(b.cards).toHaveLength(a.cards.length);
    expect(b.cards[passed]).toBe(a.cards[passed]);
    expect(b.cards[later]).toBe(a.cards[later]);
    expect(hearAt(b.cards)).toEqual([passed, later]);
    const was = a.cards[current];
    const now = b.cards[current];
    if (was.type !== 'quiz' || now.type !== 'quiz') throw new Error('expected a quiz');
    expect(now).toMatchObject({ kind: 'meaning', key: was.key, slug: was.slug });
    expect(now.answerPiece).toBe(was.answerPiece);
    expect(now.choices).toHaveLength(3);
    expect(now.choices).toContain(was.answerPiece);
    expect(a.cards[current]).toBe(was); // not changed
  });

  it('gives the plain line when the song cannot make three meanings', () => {
    const a = heard();
    const at = hearAt(a.cards)[0];
    const bare = { ...a, state: { ...a.state, songs: [{ slug: '1', lines: [] }] } };
    const b = replaceHearing(bare, at, new Set(['1']), () => false, mulberry32(1));
    expect(b.cards[at]).toEqual({ type: 'line', slug: '1', line: a.cards[at].line, key: a.cards[at].key });
  });

  it('leaves other songs alone, and the next batch asks no unsure song by ear', () => {
    const a = heard();
    expect(replaceHearing(a, 0, new Set(['2']), () => false, mulberry32(1))).toBe(a);
    const b = moreCards(a, { ...inputs, video: ['1'], hearing: [] });
    const added = b.cards.slice(a.cards.length);
    expect(added.some((c) => c.type === 'quiz')).toBe(true);
    expect(hearAt(added)).toEqual([]);
  });
});

describe('card memory in the session', () => {
  const quizAt = (s: { cards: FeedCard[] }) => s.cards.findIndex((c) => c.type === 'quiz');

  it('the last session\'s keys stay away at the start, and groups shown before come after never-shown ones', () => {
    const lastKeys = Array.from({ length: 20 }, (_, n) => `1:${n}`);
    const s = startSession([song('1', 40)], { ...inputs, lastKeys }, 7);
    s.cards.slice(0, 15).filter((c) => c.type === 'line').forEach((c) => expect(lastKeys).not.toContain(c.key));
    const seen = new Map(Array.from({ length: 30 }, (_, n) => [`1:${n}`, 1000 + n] as [string, number]));
    const t = startSession([song('1', 40)], { ...inputs, groupSeen: seen }, 7);
    t.cards.slice(0, 8).filter((c) => c.type === 'line').forEach((c) => expect(seen.has(c.key)).toBe(false)); // lines 30-39 were never shown
  });

  it('words last missed open the quiz slots, the most recent miss first', () => {
    const wordQuiz = new Map<number, { result: 'right' | 'wrong'; at: number }>([
      [41, { result: 'wrong', at: 100 }],
      [21, { result: 'wrong', at: 200 }],
      [7, { result: 'right', at: 300 }],
    ]);
    const s = startSession([song('1', 40)], { ...inputs, wordQuiz }, 7);
    const asked = s.cards.flatMap((c) => (c.type === 'quiz' ? [c.answerPiece.wordId] : []));
    expect(asked[0]).toBe(21); // the most recent miss, in the first quiz slot
    expect(asked).toContain(41); // a line that was shown a moment ago waits for a later slot
    // the next batch does not ask them again first
    expect(moreCards(s, inputs).state.missedFirst).toEqual([]);
  });

  it('a recorded result and shown groups reach the next batch', () => {
    const a = startSession([song('1', 40)], inputs, 7);
    const b = recordQuizResult(markShown(a, ['1:3'], 500), 5, false, 600);
    expect(b.state.wordQuiz.get(5)).toEqual({ result: 'wrong', at: 600 });
    expect(b.state.groupSeen.get('1:3')).toBe(500);
    expect(a.state.wordQuiz.size).toBe(0);
    expect(a.state.groupSeen.size).toBe(0);
    expect(moreCards(b, inputs).state.wordQuiz.get(5)?.result).toBe('wrong');
  });

  describe('a missed question comes back', () => {
    it('as the same question 5 to 8 cards later, the choices in another order; the rest moves on', () => {
      const a = startSession([song('1', 40)], { ...inputs, video: ['1'] }, 7);
      const at = quizAt(a);
      const card = a.cards[at];
      if (card.type !== 'quiz') throw new Error('expected a quiz');
      const places = new Set<number>();
      for (let r = 1; r <= 40; r++) {
        const b = scheduleReturn(a, at, card, mulberry32(r));
        expect(b.cards).toHaveLength(a.cards.length + 1);
        const place = b.cards.findIndex((c, n) => n > at && c !== a.cards[n]);
        places.add(place - at);
        const again = b.cards[place];
        if (again.type !== 'quiz') throw new Error('expected a quiz');
        expect(again).not.toBe(card);
        expect(again.kind).toBe(card.kind);
        expect(again.key).toBe(card.key);
        expect(again.line).toBe(card.line);
        expect(again.answerPiece).toBe(card.answerPiece);
        expect(again.choices.map((p) => p.wordId).sort()).toEqual(card.choices.map((p) => p.wordId).sort());
        expect(b.cards.slice(0, place)).toEqual(a.cards.slice(0, place));
        expect(b.cards.slice(place + 1)).toEqual(a.cards.slice(place));
      }
      expect([...places].sort()).toEqual([5, 6, 7, 8]);
      expect(a.cards).toHaveLength(startSession([song('1', 40)], { ...inputs, video: ['1'] }, 7).cards.length); // not changed
    });

    it('a Remember card returns too; a line card does not', () => {
      const knowledge = new Map<number, 'new' | 'learning' | 'known'>(Array.from({ length: 30 }, (_, n) => [n * 2 + 1, 'learning']));
      const a = startSession([song('1', 40)], { ...inputs, knowledge }, 7);
      const card = a.cards[6];
      if (card.type !== 'remember') throw new Error('expected a Remember card');
      const b = scheduleReturn(a, 6, card, mulberry32(3));
      const place = b.cards.findIndex((c, n) => n > 6 && c !== a.cards[n]);
      expect(place - 6).toBeGreaterThanOrEqual(5);
      expect(place - 6).toBeLessThanOrEqual(8);
      const again = b.cards[place];
      expect(again.type).toBe('remember');
      if (again.type === 'remember') {
        expect(again.answerPiece).toBe(card.answerPiece);
        expect(again.choices).toHaveLength(3);
      }
      expect(scheduleReturn(a, 0, a.cards.find((c) => c.type === 'line') as FeedCard, mulberry32(3))).toBe(a);
    });

    it('near the end of the list it is put last', () => {
      const a = startSession([song('1', 40)], inputs, 7);
      const at = a.cards.length - 2;
      const card = a.cards.find((c) => c.type === 'quiz') as FeedCard;
      const b = scheduleReturn(a, at, card, mulberry32(1));
      expect(b.cards).toHaveLength(a.cards.length + 1);
      expect(b.cards[b.cards.length - 1].key).toBe(card.key);
    });
  });

  describe('lastKeysOf', () => {
    const a = startSession([song('1', 40)], inputs, 7);

    it('the last 20 distinct keys up to the card reached, oldest first', () => {
      const keys = lastKeysOf(a.cards, 25);
      expect(keys).toHaveLength(20);
      expect(keys[keys.length - 1]).toBe(a.cards[25].key);
      expect(new Set(keys).size).toBe(20);
      const shown = a.cards.slice(0, 26).map((c) => c.key);
      expect(keys).toEqual([...new Set(shown.reverse())].slice(0, 20).reverse()); // a line asked again counts where it was asked
    });

    it('fewer cards give fewer keys; a repeat counts once; nothing gives none', () => {
      expect(lastKeysOf(a.cards, 2)).toEqual(a.cards.slice(0, 3).map((c) => c.key));
      const dup = [a.cards[0], a.cards[1], a.cards[0]];
      expect(lastKeysOf(dup, 2)).toEqual([a.cards[1].key, a.cards[0].key]);
      expect(lastKeysOf(a.cards, 999)).toHaveLength(20);
      expect(lastKeysOf([], 5)).toEqual([]);
      expect(lastKeysOf(a.cards, -1)).toEqual([]);
    });
  });
});

describe('a doubtful question', () => {
  const doubtful: SongPiece = { ...piece(1), uncertain: true };
  const card: FeedCard = { type: 'quiz', kind: 'hear', slug: '1', line: song('1', 3).lines[0], answerPiece: doubtful, choices: [doubtful, piece(3), piece(5)], key: '1:0' };
  const session = () => ({ ...startSession([song('1', 20)], inputs, 1), cards: [card] });

  it('asked another way is the plain line', () => {
    const next = replaceHearing(session(), 0, new Set(['1']), () => false, mulberry32(1));
    expect(next.cards[0].type).toBe('line');
  });

  it('does not come back', () => {
    const s = session();
    expect(scheduleReturn(s, 0, card, mulberry32(1))).toBe(s);
    const clear: FeedCard = { ...card, answerPiece: piece(1), choices: [piece(1), piece(3), piece(5)] };
    expect(scheduleReturn(s, 0, clear, mulberry32(1)).cards).toHaveLength(2);
  });
});

describe('listening only: the session without its questions', () => {
  const none = () => false;
  const questions = (cards: readonly FeedCard[]) => cards.filter((c) => c.type !== 'line');
  const songsOf = { 'one song': [song('1', 40)], mixed: [song('1', 30), song('2', 30)] };
  const start = (songs: FeedSong[]) => startSession(songs, { ...inputs, video: songs.map((s) => s.slug) }, 7);
  const refill = (s: FeedSession, n: number) => {
    let out = s;
    for (let i = 0; i < n; i++) out = moreCards(out, { ...inputs, video: ['1', '2'] });
    return out;
  };

  it.each(Object.entries(songsOf))('%s: every question from the card on is the plain line of its line, in place; on again, the same objects', (_name, songs) => {
    const s = start(songs);
    const from = s.cards.findIndex((c) => c.type !== 'line') + 1;
    expect(from).toBeGreaterThan(0);
    const ahead = questions(s.cards.slice(from)).length;
    expect(ahead).toBeGreaterThan(0);
    const quiet = withoutQuestions(s, from, none);
    expect(quiet.cards).toHaveLength(s.cards.length);
    expect(questions(quiet.cards.slice(from))).toHaveLength(0);
    quiet.cards.forEach((c, n) => {
      const was = s.cards[n];
      if (n < from || was.type === 'line') expect(c).toBe(was);
      else {
        expect(c).toEqual({ type: 'line', slug: was.slug, line: was.line, key: was.key });
        expect(c.line).toBe(was.line);
      }
    });
    const back = withQuestions(quiet, from - 1);
    expect(back.cards).toHaveLength(s.cards.length);
    back.cards.forEach((c, n) => expect(c).toBe(s.cards[n]));
  });

  it('an answered card stays; nothing to turn leaves the session as it is', () => {
    const s = start(songsOf['one song']);
    const open = questions(s.cards)[0];
    const quiet = withoutQuestions(s, 0, (c) => c === open);
    expect(questions(quiet.cards)).toEqual([open]);
    expect(withoutQuestions(quiet, 0, (c) => c === open)).toBe(quiet);
    expect(withQuestions(s, 0)).toBe(s);
  });

  it('on again the current card stays the line it is', () => {
    const s = start(songsOf['one song']);
    const at = s.cards.findIndex((c) => c.type !== 'line');
    const quiet = withoutQuestions(s, at, none);
    const back = withQuestions(quiet, at);
    expect(back.cards[at]).toBe(quiet.cards[at]);
    expect(back.cards[at].type).toBe('line');
    back.cards.forEach((c, n) => n !== at && expect(c).toBe(s.cards[n]));
  });

  it('batches made while listening are turned as they are added, and come back as made', () => {
    const first = start(songsOf.mixed);
    let quiet = withoutQuestions(first, 0, none);
    const made: FeedCard[] = [...first.cards];
    for (let round = 0; round < 4; round++) {
      const length = quiet.cards.length;
      const next = refill(quiet, 1);
      made.push(...next.cards.slice(length));
      quiet = withoutQuestions(next, length, none);
      expect(quiet.cards.length).toBeGreaterThan(length);
    }
    expect(questions(made).length).toBeGreaterThan(8);
    expect(questions(quiet.cards)).toHaveLength(0);
    const back = withQuestions(quiet, -1);
    back.cards.forEach((c, n) => expect(c).toBe(made[n]));
    // and the feed goes on asking
    const later = refill(back, 2);
    expect(questions(later.cards.slice(back.cards.length)).length).toBeGreaterThan(0);
  });

  it('a queued return and cards put before and among turned ones do not mix up the questions', () => {
    const s = start(songsOf['one song']);
    const at = s.cards.findIndex((c) => c.type !== 'line');
    const missed = s.cards[at];
    const queued = scheduleReturn(s, at, missed, mulberry32(3));
    expect(queued.cards).toHaveLength(s.cards.length + 1);
    const copy = queued.cards.find((c) => !s.cards.includes(c)) as FeedCard;
    const quiet = withoutQuestions(queued, at, none);
    expect(questions(quiet.cards.slice(at))).toHaveLength(0);
    const extra: FeedCard = { type: 'line', slug: '1', line: s.cards[0].line, key: 'extra' };
    const moved = withCardAt(withCardAt(quiet, 0, extra), at + 3, { ...extra, key: 'among' });
    const back = withQuestions(moved, 0);
    const added = back.cards.filter((c) => c.key === 'extra' || c.key === 'among');
    expect(added).toHaveLength(2);
    const rest = back.cards.filter((c) => !added.includes(c));
    expect(rest).toHaveLength(queued.cards.length);
    rest.forEach((c, n) => expect(c).toBe(queued.cards[n]));
    expect(rest).toContain(copy);
  });
});
