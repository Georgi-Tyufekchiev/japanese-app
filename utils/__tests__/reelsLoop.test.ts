import { AGAIN_AFTER, ASK_AFTER, dueAgain, dueAsk, lineCost, loopKey, seenOn, wordCost, type LoopWord } from '../reelsLoop';
import { buildFeed, createState, nextCards, type FeedCard, type FeedLine, type FeedSong, type Knowledge, type SongPiece } from '../reelsFeed';

const word = (id: number, more: Partial<SongPiece> = {}): SongPiece => ({ surface: `ご${id}`, reading: null, kind: 'word', wordId: id, gloss: `gloss ${id}`, furigana: [], ...more });
const song = (slug: string, lines: SongPiece[][]): FeedSong => ({
  slug,
  lines: lines.map<FeedLine>((pieces, i) => ({ i, tMs: i * 3000, text: `invented ${i}`, jp: true, repeat: 1, firstIndex: i, pieces })),
});
/** Two songs of 24 lines: words 1-24 are in both, every line has one of its own as well. */
const songs = [
  song('a', Array.from({ length: 24 }, (_, n) => [word(n + 1), word(n + 101)])),
  song('b', Array.from({ length: 24 }, (_, n) => [word(24 - n), word(n + 201)])),
];
const allNew: Knowledge = () => 'new';
const has = (c: FeedCard, id: number) => c.line.pieces.some((p) => p.wordId === id);

describe('the loop of a word', () => {
  const at = (wordId: number, sights: number, last: number): LoopWord => ({ wordId, key: loopKey(wordId, 'x'), sights, last, slug: 'a' });

  it('is seen again, then asked, each after a few other cards; the one waiting longest first', () => {
    const loop = [at(1, 1, 4), at(2, 1, 2), at(3, 2, 3), at(4, 2, 1)];
    expect(dueAgain(loop, 2 + AGAIN_AFTER - 1)).toBeNull();
    expect(dueAgain(loop, 2 + AGAIN_AFTER)?.wordId).toBe(2);
    expect(dueAsk(loop, 1 + ASK_AFTER).map((w) => w.wordId)).toEqual([4]);
    expect(dueAsk(loop, 9).map((w) => w.wordId)).toEqual([4, 3]);
  });

  it('with no room for another word, one waiting for its question is shown once more', () => {
    const loop = [at(3, 2, 3), at(4, 3, 1)];
    expect(dueAgain(loop, 9)).toBeNull();
    expect(dueAgain(loop, 9, true)?.wordId).toBe(3);
  });

  it('a sight counts only with the same meaning', () => {
    const loop = [at(1, 1, 1)];
    expect(seenOn(loop, new Set([loopKey(1, 'x')]), 5)[0]).toMatchObject({ sights: 2, last: 5 });
    expect(seenOn(loop, new Set([loopKey(1, 'y')]), 5)[0]).toMatchObject({ sights: 1, last: 1 });
  });
});

describe('what comes first', () => {
  it('a word costs by its level; on no list, by how much it is used', () => {
    expect([5, 4, 3, 2, 1].map((level) => wordCost(level, 0))).toEqual([0, 1, 2, 3, 3]);
    expect([2600, 400, 10, null].map((usage) => wordCost(null, usage))).toEqual([1, 2, 3, 3]);
  });

  it('a line costs its hardest new word, and one more for grammar past the lesson', () => {
    const costs = new Map([[1, wordCost(5, 0)], [2, wordCost(3, 0)]]);
    expect(lineCost([1], costs, false)).toBe(0);
    expect(lineCost([1, 2], costs, false)).toBe(2);
    expect(lineCost([1, 2], costs, true)).toBe(3);
    expect(lineCost([], costs, false)).toBe(0);
  });

  it('near lines open the feed, over all the songs', () => {
    const costs = new Map(Array.from({ length: 300 }, (_, id) => [id, id >= 20 && id <= 24 ? 0 : id > 100 ? 0 : 3] as [number, 0 | 3]));
    const cards = buildFeed(songs, allNew, { seed: 3, count: 4, reach: { costs, lesson: null } });
    cards.forEach((c) => expect(c.line.pieces.some((p) => (p.wordId as number) >= 20 && (p.wordId as number) <= 24)).toBe(true));
  });

  it('grammar past the lesson waits; with no lesson set nothing does', () => {
    const past: SongPiece = { surface: 'ば', reading: null, kind: 'grammar', wordId: null, gloss: 'if', furigana: [], patterns: ['no-such-pattern'] };
    const mixed = [song('a', [[word(1), past], [word(2)], [word(3), past], [word(4)]])];
    const costs = new Map([1, 2, 3, 4].map((id) => [id, 0] as [number, 0]));
    const order = (lesson: number | null) => buildFeed(mixed, allNew, { seed: 1, count: 4, reach: { costs, lesson } }).map((c) => c.line.i);
    expect(order(10).slice(0, 2).sort()).toEqual([1, 3]);
    expect(new Set(order(null)).size).toBe(4);
  });
});

describe('loops in the feed', () => {
  const cards = buildFeed(songs, allNew, { seed: 11, count: 60 });
  const meets = cards.flatMap((c, n) => (c.type === 'line' && c.meet ? [{ id: c.meet.wordId as number, n }] : []));

  it('a word is met, seen in another line of the other song, then asked', () => {
    expect(meets.length).toBeGreaterThanOrEqual(8);
    const asked = meets.filter(({ id }) => cards.some((c) => c.type === 'quiz' && c.answerPiece.wordId === id));
    expect(asked.length).toBeGreaterThanOrEqual(meets.length - 4); // the last ones are still on their way
    for (const { id, n } of asked) {
      const quiz = cards.findIndex((c) => c.type === 'quiz' && c.answerPiece.wordId === id);
      const between = cards.slice(n + 1, quiz).filter((c) => has(c, id));
      expect(quiz).toBeGreaterThan(n + AGAIN_AFTER);
      expect(between.length).toBeGreaterThanOrEqual(1);
      expect(between[0].slug).not.toBe(cards[n].slug);
    }
  });

  it('no question asks a word that was not seen before it, nor one twice', () => {
    const ids: number[] = [];
    cards.forEach((c, n) => {
      if (c.type !== 'quiz') return;
      const id = c.answerPiece.wordId as number;
      expect(cards.slice(0, n).some((b) => has(b, id))).toBe(true);
      ids.push(id);
    });
    expect(ids.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a word no other line has is not met this way, and one sung in a form its meaning does not fit neither', () => {
    const lonely = [song('a', [[word(1)], [word(2)], [word(3)], [word(4)]])];
    buildFeed(lonely, allNew, { seed: 1, count: 12 }).forEach((c) => expect(c.type === 'line' && c.meet).toBeFalsy());
    const no = { form: 'Negative: ない' };
    const negative = [song('a', [[word(1, no)], [word(1, no)], [word(2)], [word(3)], [word(4)]])];
    buildFeed(negative, allNew, { seed: 1, count: 12 }).forEach((c) => expect(c.type === 'line' && c.meet).toBeFalsy());
  });

  it('the loops go on over batches, and in the next session from the lines it showed', () => {
    const one = nextCards(createState(songs, allNew, { seed: 11, count: 7 }));
    expect(one.state.loop?.length).toBeGreaterThan(0);
    const open = one.state.loop?.map((w) => w.wordId) ?? [];
    const two = nextCards(one.state);
    expect(two.cards.some((c) => open.some((id) => has(c, id)))).toBe(true);

    const seen = new Map([['a:4', 1000]]);
    const next = buildFeed(songs, allNew, { seed: 5, count: 10, groupSeen: seen });
    expect(next.findIndex((c) => has(c, 5))).toBeLessThan(3); // word 5 was met in a:4 yesterday: it is seen again first
    expect(next.some((c) => c.type === 'quiz' && c.answerPiece.wordId === 5)).toBe(true);
  });

  it('a word marked known leaves its loop', () => {
    const one = nextCards(createState(songs, allNew, { seed: 11, count: 7 }));
    const id = one.state.loop?.[0].wordId as number;
    const two = nextCards({ ...one.state, knowledge: (w) => (w === id ? 'known' : 'new') });
    two.cards.forEach((c) => expect(c.type === 'quiz' && c.answerPiece.wordId === id).toBe(false));
  });
});
