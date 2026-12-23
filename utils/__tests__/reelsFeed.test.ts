import {
  QUIZ_EVERY,
  REMEMBER_EVERY,
  autoOffsetMs,
  buildFeed,
  bumpMeets,
  clipSpan,
  createState,
  glossChoices,
  glossPieces,
  groupLines,
  lineAt,
  lineSpan,
  lineState,
  lyricTimeMs,
  makeRemember,
  meetIds,
  mulberry32,
  newCount,
  nextCards,
  pieceState,
  pipCount,
  poolWords,
  roundOffsetMs,
  shortGloss,
  videoTimeMs,
  type FeedCard,
  type FeedLine,
  type FeedSong,
  type Knowledge,
  type PieceKind,
  type SongPiece,
  type WordKnowledge,
} from '../reelsFeed';

// Invented fixtures only, never real lyrics.

type QuizCard = Extract<FeedCard, { type: 'quiz' }>;
type RememberCard = Extract<FeedCard, { type: 'remember' }>;

const piece = (id: number, kind: PieceKind = 'word'): SongPiece => ({
  surface: kind === 'punct' ? ' ' : `ご${id}`,
  reading: null,
  kind,
  wordId: kind === 'word' ? id : null,
  gloss: `gloss ${id}`,
  furigana: [{ text: `ご${id}`, reading: null }],
});
const withGloss = (p: SongPiece, gloss: string | null): SongPiece => ({ ...p, gloss });

interface Spec {
  w?: number[];
  r?: number;
  jp?: boolean;
}

/** specs: a group of repeat r makes r lines. */
function makeSong(slug: string, specs: Spec[]): FeedSong {
  const lines: FeedLine[] = [];
  specs.forEach((spec) => {
    const first = lines.length;
    for (let n = 0; n < (spec.r ?? 1); n++) {
      const pieces: SongPiece[] = [];
      if (spec.jp !== false) {
        const w = spec.w ?? [];
        w.forEach((id, k) => {
          pieces.push(piece(id));
          if (k < w.length - 1) pieces.push(piece(0, 'punct'));
        });
      }
      lines.push({ i: lines.length, tMs: lines.length * 3000, text: `invented ${first}`, jp: spec.jp !== false, repeat: spec.r ?? 1, firstIndex: first, pieces });
    }
  });
  return { slug, lines };
}

/** Rewrites every piece of a song (the fixtures are readonly). */
const mapPieces = (song: FeedSong, f: (p: SongPiece, line: FeedLine) => SongPiece): FeedSong => ({
  slug: song.slug,
  lines: song.lines.map((l) => ({ ...l, pieces: l.pieces.map((p) => f(p, l)) })),
});

/** Word 100 (mod 1000) is known, 500-599 are being learned, everything else is new. */
const knFn = (id: number): WordKnowledge => (id % 1000 === 100 ? 'known' : id >= 500 && id < 600 ? 'learning' : 'new');
const kn: Knowledge = knFn;

const firstOf = (song: FeedSong, id: number) => song.lines.findIndex((l) => l.pieces.some((p) => p.wordId === id));
const isKnownLine = (c: FeedCard) => newCount(c.line, kn) === 0;
const kindOf = (c: FeedCard) => (c.type === 'quiz' ? c.kind : null);
const whyOf = (c: FeedCard) => (c.type === 'line' ? c.why : undefined);

describe('feed order', () => {
  it('few-new lines first (chorus first), then many-new, a known line is sprinkled in', () => {
    const song = makeSong('o', [
      { w: [1, 2, 3] }, // 0: many
      { w: [4] }, // 1: few
      { w: [5, 100], r: 3 }, // 2-4: few, chorus
      { w: [6, 7, 8, 9] }, // 5: many (4)
      { w: [100] }, // 6: known
      { w: [100, 1100] }, // 7: known (both known)
      { w: [11, 12] }, // 8: few
    ]);
    const cards = buildFeed([song], kn, { seed: 1, count: 8 });
    const first = cards.map((c) => c.line.firstIndex);
    expect(first.slice(0, 3)).toEqual([2, 1, 8]);
    expect(isKnownLine(cards[3])).toBe(true);
    expect(first.slice(4, 6).sort()).toEqual([0, 5]);
    [0, 1, 2, 4, 5].forEach((n) => expect(isKnownLine(cards[n])).toBe(false));
    cards.forEach((c) => expect(c.type).toBe('line')); // no word has been seen long enough ago to be asked
  });

  it('lines with no Japanese word piece never come', () => {
    const base = makeSong('z', [{ w: [] }, { w: [], jp: false }, { w: [7] }]);
    const song: FeedSong = {
      slug: 'z',
      lines: [
        ...base.lines,
        { i: 99, tMs: 99_000, text: 'x', jp: true, repeat: 1, firstIndex: 99, pieces: [piece(0, 'punct'), { ...piece(5), kind: 'grammar', wordId: null }] },
      ],
    };
    const cards = buildFeed([song], kn, { seed: 1, count: 12 });
    expect(cards.length).toBeGreaterThan(0);
    cards.forEach((c) => expect(c.line.firstIndex).toBe(firstOf(song, 7)));
  });

  it('a line does not return within 20 cards (a question about it may), and never twice in a row', () => {
    const song = makeSong('g', Array.from({ length: 30 }, (_, n) => ({ w: [n + 1] })));
    const cards = buildFeed([song], kn, { seed: 4, count: 30 });
    expect(cards).toHaveLength(30);
    cards.forEach((c, n) => {
      if (n > 0) expect(c.key).not.toBe(cards[n - 1].key);
      if (c.type === 'line') for (let m = Math.max(0, n - 20); m < n; m++) expect(c.key).not.toBe(cards[m].key);
    });
  });

  it('songs with a video come about 3 to 1 when some songs have none', () => {
    const mk = (slug: string, base: number) => makeSong(slug, Array.from({ length: 40 }, (_, n) => ({ w: [base + n + 1, base + n + 300] })));
    const withVideo = mk('v', 0);
    const without = mk('n', 5000);
    const share = (video?: string[]) => buildFeed([withVideo, without], kn, { seed: 5, count: 24, video }).filter((c) => c.slug === 'v').length;
    expect(buildFeed([withVideo, without], kn, { seed: 5, count: 24, video: ['v'] })).toHaveLength(24);
    expect(share(['v'])).toBeGreaterThanOrEqual(15);
    expect(share(['v'])).toBeLessThanOrEqual(21);
    expect(share()).toBeGreaterThanOrEqual(10);
    expect(share()).toBeLessThanOrEqual(14);
    expect(share(['v', 'n'])).toBeGreaterThanOrEqual(10);
    expect(share(['v', 'n'])).toBeLessThanOrEqual(14);
  });

  it('same seed, same feed; the next batch keeps the rhythm and the video list', () => {
    const song = makeSong('d', [{ w: [1, 2, 3] }, { w: [4] }, { w: [5, 100], r: 3 }, { w: [6, 7, 8, 9] }, { w: [100] }, { w: [100, 101] }, { w: [1100, 1200] }]);
    const a = buildFeed([song], kn, { seed: 9, count: 15, video: ['d'] });
    const b = buildFeed([song], kn, { seed: 9, count: 15, video: ['d'] });
    expect(a.map((c) => c.key + c.type)).toEqual(b.map((c) => c.key + c.type));
    const big = makeSong('big', Array.from({ length: 40 }, (_, n) => ({ w: [n + 1, n + 300, n + 700] })));
    const state = createState([big], kn, { seed: 3, count: 10, video: ['big'] });
    const one = nextCards(state);
    const two = nextCards(one.state);
    expect(two.state.video).toEqual(['big']);
    expect(two.state.shown).toBe(20);
    expect(state.shown).toBe(0); // the old state is not changed
    two.cards.forEach((c, n) => {
      if ((10 + n + 1) % QUIZ_EVERY === 0) expect(c.type).toBe('quiz');
      else expect(one.cards.some((o) => o.key === c.key)).toBe(false);
    });
  });

  it('a knowledge Map works like the function', () => {
    const song = makeSong('k', [{ w: [1, 2, 3] }, { w: [4] }, { w: [5, 6] }]);
    const map: Knowledge = new Map<number, WordKnowledge>([
      [1, 'known'],
      [4, 'learning'],
    ]);
    const fn: Knowledge = (id) => (id === 1 ? 'known' : id === 4 ? 'learning' : 'new');
    expect(buildFeed([song], map, { seed: 2, count: 6 }).map((c) => c.key)).toEqual(buildFeed([song], fn, { seed: 2, count: 6 }).map((c) => c.key));
  });

  it('mulberry32 is seeded and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const xs = Array.from({ length: 5 }, () => a());
    expect(xs).toEqual(Array.from({ length: 5 }, () => b()));
    xs.forEach((x) => {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    });
    expect(mulberry32(43)()).not.toBe(xs[0]);
  });
});

describe('quizzes', () => {
  it('hearing never for a song without a video; a quiz every 5th card from the 10th, hear and meaning alternate', () => {
    const a = makeSong('a', Array.from({ length: 30 }, (_, n) => ({ w: [n + 1, n + 300] })));
    const b = makeSong('b', Array.from({ length: 30 }, (_, n) => ({ w: [n + 1001, n + 1300] })));
    buildFeed([a, b], kn, { seed: 2, count: 30 }).forEach((c, n) => {
      if (n >= 9 && (n + 1) % QUIZ_EVERY === 0) {
        expect(c.type).toBe('quiz');
        expect(kindOf(c)).toBe('meaning');
      } else expect(c.type).toBe('line');
    });
    buildFeed([a, b], kn, { seed: 2, count: 30, video: ['a'] }).forEach((c, n) => {
      if (kindOf(c) === 'hear') expect(c.slug).toBe('a');
      if (n >= 9 && (n + 1) % QUIZ_EVERY === 0) expect(c.type).toBe('quiz');
    });
    const both = buildFeed([a, b], kn, { seed: 2, count: 30, video: ['a', 'b'] });
    const quizzes = both.filter((c) => c.type === 'quiz');
    expect(quizzes.map(kindOf)).toEqual(['meaning', 'hear', 'meaning', 'hear', 'meaning']);
  });

  it('one blank from the new or learning words, three distinct choices including the answer', () => {
    const song = makeSong('q', [
      { w: [100, 5] }, // known + new: blank the new one
      { w: [100, 501] }, // known + learning: blank the learning one
      { w: [6, 7, 100] },
      { w: [100] }, // known only: no blank
      { w: [8, 100] },
      { w: [9, 100] },
      { w: [10, 100] },
      ...Array.from({ length: 20 }, (_, n) => ({ w: [100, 20 + n] })),
    ]);
    const cards = buildFeed([song], kn, { seed: 7, count: 40, video: ['q'] });
    const allQuiz = cards.filter((c): c is QuizCard => c.type === 'quiz');
    expect(allQuiz).toHaveLength(7);
    const hear = allQuiz.filter((c) => c.kind === 'hear');
    expect(hear).toHaveLength(3);
    hear.forEach((c) => {
      expect(pieceState(c.answerPiece, kn)).not.toBe('clear');
      expect(c.line.pieces).toContain(c.answerPiece);
      expect(c.choices).toHaveLength(3);
      expect(new Set(c.choices.map((p) => p.surface)).size).toBe(3);
      expect(new Set(c.choices.map((p) => p.wordId)).size).toBe(3);
      expect(c.choices).toContain(c.answerPiece);
      expect(c.line.firstIndex).not.toBe(3); // the known-only line is never a quiz
    });
    const q501 = hear.find((c) => c.line.firstIndex === 1);
    if (q501) expect(q501.answerPiece.wordId).toBe(501);
    const q5 = hear.find((c) => c.line.firstIndex === 0);
    if (q5) expect(q5.answerPiece.wordId).toBe(5);
  });

  it('a hearing quiz needs two other words to choose from', () => {
    const tiny = makeSong('t', [{ w: [1] }, { w: [2] }]);
    buildFeed([tiny], kn, { seed: 1, count: 12, video: ['t'] }).forEach((c) => expect(c.type).toBe('line'));
  });

  it('meaning quiz: songs without a video get it; right gloss + 2 other distinct glosses', () => {
    const base = makeSong('mq', Array.from({ length: 20 }, (_, n) => ({ w: [n + 1, n + 300] })));
    const song = mapPieces(base, (p, l) => (p.wordId === 3 && l.i === 1 ? withGloss(p, 'gloss 1; other sense') : p)); // word 3 repeats word 1's short gloss
    song.lines = song.lines.map((l, n) => (n === 0 ? { ...l, pieces: [...l.pieces, withGloss({ ...piece(0), kind: 'grammar', wordId: null }, 'topic marker')] } : l));
    const quizzes = buildFeed([song], kn, { seed: 3, count: 30 }).filter((c): c is QuizCard => c.type === 'quiz');
    expect(quizzes).toHaveLength(5);
    quizzes.forEach((c) => {
      expect(c.kind).toBe('meaning');
      expect(c.choices).toHaveLength(3);
      expect(c.choices).toContain(c.answerPiece);
      expect(c.line.pieces).toContain(c.answerPiece);
      expect(pieceState(c.answerPiece, kn)).not.toBe('clear');
      expect(new Set(c.choices.map((p) => shortGloss(p.gloss).toLowerCase())).size).toBe(3);
      expect(new Set(c.choices.map((p) => p.wordId)).size).toBe(3);
      c.choices.forEach((p) => expect(p.kind).toBe('word'));
    });
  });

  it('a song with fewer than 3 distinct glosses makes no meaning quiz: every card stays a line', () => {
    const song = mapPieces(makeSong('two', Array.from({ length: 12 }, (_, n) => ({ w: [n + 1] }))), (p) => withGloss(p, (p.wordId as number) % 2 ? 'odd' : 'even'));
    const cards = buildFeed([song], kn, { seed: 5, count: 30 });
    expect(cards.length).toBeGreaterThanOrEqual(10);
    cards.forEach((c) => expect(c.type).not.toBe('quiz'));
  });

  describe('glossChoices', () => {
    const w = (id: number, gloss: string, kind: PieceKind = 'word'): SongPiece => ({ ...piece(id), kind, wordId: kind === 'word' ? id : null, gloss });
    const answer = w(1, 'to run');

    it('same kind first, falls back to other kinds, null with fewer than two distinct wrong glosses', () => {
      const rand = mulberry32(5);
      expect(glossChoices(answer, [answer, w(2, 'to run; to flee')], rand)).toBeNull(); // same gloss as the answer
      expect(glossChoices(answer, [answer, w(2, 'sea')], rand)).toBeNull(); // only one
      const mixed = [answer, w(0, 'topic marker', 'grammar'), w(2, 'sea'), w(3, 'sky'), w(4, 'sea (large)')];
      for (let s = 1; s < 12; s++) {
        const c = glossChoices(answer, mixed, mulberry32(s)) as SongPiece[];
        expect(c).toHaveLength(3);
        expect(c).toContain(answer);
        expect(c.some((p) => p.kind === 'grammar')).toBe(false);
        expect(new Set(c.map((p) => shortGloss(p.gloss))).size).toBe(3);
      }
      const need = [answer, w(0, 'topic marker', 'grammar'), w(2, 'sea')];
      const c2 = glossChoices(answer, need, rand) as SongPiece[];
      expect(c2).toHaveLength(3);
      expect(c2.some((p) => p.kind === 'grammar')).toBe(true);
      expect(glossChoices({ ...answer, gloss: '' }, mixed, rand)).toBeNull();
      expect(glossChoices(null, mixed, rand)).toBeNull();
    });

    it('glossPieces: one piece per distinct short gloss, words and grammar only, Japanese lines only', () => {
      const base = makeSong('gp', [{ w: [1, 2] }, { w: [3] }, { w: [9], jp: false }]);
      const song = mapPieces(base, (p, l) => (p.wordId === 2 && l.i === 0 ? withGloss(p, 'gloss 1; again') : p));
      song.lines = song.lines.map((l, n) => (n === 1 ? { ...l, pieces: [...l.pieces, withGloss(piece(0, 'punct'), 'nope')] } : l));
      expect(glossPieces(song).map((p) => p.wordId)).toEqual([1, 3]); // word 2 shares word 1's short gloss
    });
  });
});

describe('saved words', () => {
  function learnSong(): FeedSong {
    // three words that are being learned (501-503), each in 4 lines, plus plain lines with new words
    const specs: Spec[] = [];
    [501, 502, 503].forEach((id) => {
      for (let n = 0; n < 4; n++) specs.push({ w: [id, 20 + id * 10 + n] });
    });
    for (let n = 0; n < 24; n++) specs.push({ w: [n + 1] });
    return makeSong('r', specs);
  }
  const hasLearning = (c: FeedCard) => c.line.pieces.some((p) => knFn(p.wordId ?? 0) === 'learning');

  it('every 3rd card is a line with a saved word, tagged why saved', () => {
    const cards = buildFeed([learnSong()], kn, { seed: 2, count: 9 });
    [3, 6, 9].forEach((n) => {
      if (n % REMEMBER_EVERY === 0) return;
      expect(whyOf(cards[n - 1])).toBe('saved');
      expect(hasLearning(cards[n - 1])).toBe(true);
    });
    cards.forEach((c, n) => {
      if ((n + 1) % 3 !== 0) expect(whyOf(c)).toBeUndefined();
    });
    buildFeed([learnSong()], () => 'new', { seed: 2, count: 12 }).forEach((c) => expect(whyOf(c)).toBeUndefined());
  });

  it('Remember: only with 3 or more saved words, every 7th card, another line than where it was saved', () => {
    const song = learnSong();
    const savedFrom: Record<number, string> = { 501: 'r:0', 502: 'r:4', 503: 'r:8' };
    const cards = buildFeed([song], kn, { seed: 2, count: 21, savedFrom });
    const rem = cards.filter((c): c is RememberCard => c.type === 'remember');
    expect(rem).toHaveLength(3);
    cards.forEach((c, n) => {
      if (c.type === 'remember') expect((n + 1) % REMEMBER_EVERY).toBe(0);
    });
    rem.forEach((c) => {
      expect(knFn(c.answerPiece.wordId as number)).toBe('learning');
      expect(c.line.pieces).toContain(c.answerPiece);
      expect(c.key).not.toBe(savedFrom[c.answerPiece.wordId as number]);
    });
    // the word reviewed longest ago comes first, and three different words in a row
    const first = buildFeed([song], kn, { seed: 2, count: 7, review: { 501: 300, 502: 100, 503: 200 } })[6] as RememberCard;
    expect(first.answerPiece.wordId).toBe(502);
    expect(new Set(rem.map((c) => c.answerPiece.wordId)).size).toBe(3);
    // two saved words are not enough
    const two: Knowledge = (id) => (id === 501 || id === 502 ? 'learning' : id >= 500 && id < 600 ? 'new' : knFn(id));
    buildFeed([song], two, { seed: 2, count: 21 }).forEach((c) => expect(c.type).not.toBe('remember'));
  });

  it('makeRemember brings a word back in another line; null when it is not saved', () => {
    const song = learnSong();
    const card = makeRemember([song], kn, 501, { savedFrom: { 501: 'r:0' }, avoidKey: 'r:1' });
    expect(card?.type).toBe('remember');
    expect(card?.answerPiece.wordId).toBe(501);
    expect(card?.key).not.toBe('r:0');
    expect(card?.key).not.toBe('r:1');
    expect(makeRemember([song], kn, 5)).toBeNull();
    expect(makeRemember([song], () => 'new', 501)).toBeNull();
  });

  describe('poolWords', () => {
    const a = makeSong('pa', [{ w: [501, 7] }, { w: [502] }, { w: [501] }]);
    const b = makeSong('pb', [{ w: [503, 501] }]);

    it('every learning word of the loaded songs: the saved-from line when loaded, else the first line', () => {
      let pool = poolWords([a, b], kn, {});
      expect(pool.map((e) => e.wordId)).toEqual([501, 502, 503]);
      expect(pool[0].key).toBe('pa:0');
      expect(pool[2].slug).toBe('pb');
      pool = poolWords([a, b], kn, { 501: 'pa:2' });
      expect(pool[0].key).toBe('pa:2');
      expect(pool[0].line).toBe(a.lines[2]);
      pool = poolWords([a], kn, { 501: 'zz:0' });
      expect(pool[0].key).toBe('pa:0');
    });

    it('knowledge decides, and songs may come as a record', () => {
      expect(poolWords([a, b], (id) => (id === 7 ? 'learning' : 'known'), {}).map((e) => e.wordId)).toEqual([7]);
      expect(poolWords([], kn, {})).toEqual([]);
      expect(poolWords({ pa: a, pb: b }, kn).map((e) => e.wordId)).toEqual([501, 502, 503]);
      expect(poolWords([a], new Map<number, WordKnowledge>([[502, 'learning']])).map((e) => e.wordId)).toEqual([502]);
    });

    it('a word the line leaves open stands for no guess, only for the word chosen and saved from that line', () => {
      const option = (wordId: number, reading: string, gloss: string) => ({ wordId, reading, gloss, base: [{ text: reading, reading: null }], furigana: [{ text: 'ご', reading }] });
      const open: SongPiece = { ...piece(501), uncertain: true, options: [option(501, 'いち', 'one'), option(502, 'に', 'two')] };
      const song = makeSong('op', [{ w: [501] }, { w: [502] }]);
      const first: FeedSong = { ...song, lines: [{ ...song.lines[0], pieces: [open] }, song.lines[1]] };
      // no entry for the guess, and no example line for it
      expect(poolWords([first], kn).map((e) => [e.wordId, e.key])).toEqual([[502, 'op:1']]);
      // saved from another line: the open one is not its line
      expect(poolWords([first], kn, { 502: 'op:1', 501: 'op:1' }).map((e) => [e.wordId, e.key])).toEqual([[502, 'op:1']]);
      const chosen = poolWords([first], kn, { 502: 'op:0' });
      expect(chosen.map((e) => [e.wordId, e.key])).toEqual([[502, 'op:0']]);
      expect(chosen[0].piece).toMatchObject({ wordId: 502, reading: 'に', gloss: 'two', furigana: [{ text: 'ご', reading: 'に' }] });
      expect(poolWords([first], kn, { 501: 'op:0' }).map((e) => [e.wordId, e.piece.gloss])).toEqual([
        [501, 'one'],
        [502, 'gloss 502'],
      ]);
      // in doubt only about its meaning: the word itself is not in question
      const meant: FeedSong = { ...first, lines: [{ ...song.lines[0], pieces: [{ ...piece(501), uncertain: true as const }] }] };
      expect(poolWords([meant], kn).map((e) => e.wordId)).toEqual([501]);
    });
  });
});

describe('meets', () => {
  const song = makeSong('mt', [{ w: [501, 502, 7, 100] }]);
  const line = song.lines[0];
  const card: FeedCard = { type: 'line', slug: 'mt', line, key: 'mt:0' };

  it('a played clip gives a pip to each saved word of the line; a correct quiz only to its answer', () => {
    expect(meetIds(card, kn, { kind: 'play' })).toEqual([501, 502]);
    expect(meetIds(card, kn, { kind: 'play', skip: new Set([501]) })).toEqual([502]); // saved on this very card
    expect(meetIds(card, kn, { kind: 'play', done: [502] })).toEqual([501]); // one pip per word per card
    expect(meetIds(card, () => 'new', { kind: 'play' })).toEqual([]);
    const dup = makeSong('md', [{ w: [501, 501] }]);
    expect(meetIds({ type: 'line', slug: 'md', line: dup.lines[0], key: 'md:0' }, kn, { kind: 'play' })).toEqual([501]);
    const quiz: QuizCard = { type: 'quiz', kind: 'meaning', slug: 'mt', line, key: 'mt:0', answerPiece: line.pieces[0], choices: [] };
    expect(meetIds(quiz, kn, { kind: 'quiz', right: true })).toEqual([501]);
    expect(meetIds(quiz, kn, { kind: 'quiz', right: false })).toEqual([]);
    expect(meetIds(quiz, kn, { kind: 'play' })).toEqual([]); // a quiz card's clip never counts
    expect(meetIds({ ...quiz, answerPiece: line.pieces[4] }, kn, { kind: 'quiz', right: true })).toEqual([]); // word 7 is new
    expect(meetIds(null, kn, { kind: 'play' })).toEqual([]);
  });

  it('a Remember card is a test: its clip earns nothing, a right first answer earns its word one pip', () => {
    const rem: FeedCard = { type: 'remember', kind: 'meaning', slug: 'mt', line, key: 'mt:0', answerPiece: line.pieces[0], choices: [line.pieces[0], line.pieces[2], line.pieces[4]] };
    expect(meetIds(rem, kn, { kind: 'play' })).toEqual([]);
    expect(meetIds(rem, kn, { kind: 'quiz', right: true })).toEqual([501]);
    expect(meetIds(rem, kn, { kind: 'quiz', right: false })).toEqual([]);
  });

  it('bumpMeets: +1 per id, stops at 3, reports the words that just filled; the input is not changed', () => {
    const before = { 501: 2, 502: 3 };
    const r = bumpMeets(before, [501, 502, 503]);
    expect(r.meets).toEqual({ 501: 3, 502: 3, 503: 1 });
    expect(r.bumped).toEqual([501, 503]);
    expect(r.full).toEqual([501]);
    expect(before).toEqual({ 501: 2, 502: 3 });
    expect(bumpMeets({}, []).meets).toEqual({});
    expect(bumpMeets({ 5: 'x' as unknown as number }, [5]).meets).toEqual({ 5: 1 }); // a corrupt value counts as 0
    expect(pipCount({ 5: 9 }, 5)).toBe(3);
    expect(pipCount({}, 5)).toBe(0);
    expect(pipCount(null, 5)).toBe(0);
  });
});

describe('unlock rules the feed uses', () => {
  const k: Knowledge = new Map<number, WordKnowledge>([
    [1, 'known'],
    [2, 'learning'],
  ]);
  const line = (pieces: SongPiece[], jp = true): FeedLine => ({ i: 0, tMs: 0, text: 'x', jp, repeat: 1, firstIndex: 0, pieces });
  const grammar = (): SongPiece => ({ ...piece(0), kind: 'grammar', wordId: null });

  it('pieceState: only a word with an id can be new; grammar, punctuation and unknown pieces are clear', () => {
    expect(pieceState(piece(1), k)).toBe('clear');
    expect(pieceState(piece(2), k)).toBe('learning');
    expect(pieceState(piece(3), k)).toBe('barred');
    expect(pieceState(grammar(), k)).toBe('clear');
    expect(pieceState(piece(0, 'punct'), k)).toBe('clear');
    expect(pieceState(piece(0, 'unknown'), k)).toBe('clear');
    expect(pieceState({ ...piece(5), wordId: null }, k)).toBe('clear');
    expect(pieceState(grammar(), () => 'learning')).toBe('clear');
    expect(pieceState(piece(7), () => undefined)).toBe('barred'); // a missing answer is new
  });

  it('lineState: plain, open, near, locked; the same new word twice is one word away', () => {
    expect(lineState(line([piece(9)], false), k).state).toBe('plain');
    expect(lineState(line([piece(1), grammar(), piece(2)]), k).state).toBe('open');
    expect(lineState(line([piece(1), piece(7), piece(2)]), k)).toEqual({ state: 'near', barred: [1], learning: [2] });
    expect(lineState(line([piece(7), grammar(), piece(8)]), k)).toEqual({ state: 'locked', barred: [0, 2], learning: [] });
    expect(lineState(line([piece(7), grammar(), piece(7)]), k)).toEqual({ state: 'near', barred: [0, 2], learning: [] });
    expect(lineState(line([]), k).state).toBe('open');
  });

  it('groupLines: repeats merge under the first line', () => {
    const song: FeedSong = {
      slug: 's',
      lines: [
        { ...line([piece(1)]), i: 0, firstIndex: 0 },
        { ...line([piece(2)]), i: 1, firstIndex: 1, repeat: 3 },
        { ...line([piece(3)]), i: 2, firstIndex: 2 },
        { ...line([piece(2)]), i: 3, firstIndex: 1, repeat: 3 },
        { ...line([piece(2)]), i: 4, firstIndex: 1, repeat: 3 },
      ],
    };
    const groups = groupLines(song);
    expect(groups.map((g) => g.firstIndex)).toEqual([0, 1, 2]);
    expect(groups[1].indexes).toEqual([1, 3, 4]);
    expect(groups[1].repeat).toBe(3);
    expect(groups[0].repeat).toBe(1);
  });
});

describe('clips and timing', () => {
  const ms = (...t: (number | null)[]) => t.map((tMs) => ({ tMs }));
  const song = ms(10_000, 14_500, null, 14_500, 30_000);

  it('lineAt: the last line that has started', () => {
    expect(lineAt(song, 5000)).toBe(-1);
    expect(lineAt(song, 9990)).toBe(-1);
    expect(lineAt(song, 10_000)).toBe(0);
    expect(lineAt(song, 12_000)).toBe(0);
    expect(lineAt(song, 14_500)).toBe(3); // last of equal times
    expect(lineAt(song, 20_000)).toBe(3); // a line without a time is never chosen
    expect(lineAt(song, 30_000)).toBe(4);
    expect(lineAt(song, 999_000)).toBe(4);
    expect(lineAt([], 5000)).toBe(-1);
    expect(lineAt(ms(null, null), 5000)).toBe(-1);
  });

  it('lineSpan: to the next later line, 6 s for the last', () => {
    expect(lineSpan(song, 0)).toEqual({ startMs: 10_000, endMs: 14_500 });
    expect(lineSpan(song, 1)).toEqual({ startMs: 14_500, endMs: 30_000 }); // equal times and null skipped
    expect(lineSpan(song, 3)).toEqual({ startMs: 14_500, endMs: 30_000 });
    expect(lineSpan(song, 4)).toEqual({ startMs: 30_000, endMs: 36_000 });
    expect(lineSpan(song, 2)).toBeNull();
    expect(lineSpan(song, 99)).toBeNull();
  });

  it('clipSpan: the whole line, 0.6 s before it and 0.3 s after it', () => {
    const s = ms(100, 1000, 20_000, 40_000, 41_000, 60_000);
    expect(clipSpan(s, 0)).toEqual({ startMs: 0, endMs: 1300 }); // lead floored at zero
    expect(clipSpan(s, 3)).toEqual({ startMs: 39_400, endMs: 41_300 });
    expect(clipSpan(s, 1)).toEqual({ startMs: 400, endMs: 13_300 }); // an instrumental break: at most 12 s of line
    expect(clipSpan(ms(10_000, 16_000), 0)).toEqual({ startMs: 9400, endMs: 16_300 });
    expect(clipSpan(ms(50_000), 0)).toEqual({ startMs: 49_400, endMs: 56_300 }); // last line
    expect(clipSpan(song, 2)).toBeNull();
  });

  it('clipSpan: the offset is added once, and the clip stays inside the video', () => {
    const s = ms(10_000, 16_000);
    expect(clipSpan(s, 0, 2000)).toEqual({ startMs: 11_400, endMs: 18_300 });
    expect(clipSpan(s, 0, -9800)).toEqual({ startMs: 0, endMs: 6500 });
    expect(clipSpan(s, 0, 2000, 15_000)).toEqual({ startMs: 11_400, endMs: 15_000 });
    expect(clipSpan(s, 0, 2000, 9000)).toEqual({ startMs: 9000, endMs: 9000 });
    expect(clipSpan(s, 0, 2000, null)).toEqual({ startMs: 11_400, endMs: 18_300 });
  });

  it('lyric and video time are inverses', () => {
    expect(videoTimeMs(18_500, 1500)).toBe(20_000);
    expect(lyricTimeMs(20_000, 0)).toBe(20_000);
    expect(lyricTimeMs(5000, -2000)).toBe(7000);
    expect(videoTimeMs(lyricTimeMs(33_300, 700), 700)).toBe(33_300);
  });

  it('autoOffsetMs: video longer than the song by 1.5-15 s, to a tenth of a second', () => {
    expect(autoOffsetMs(215_000, 200_000)).toBe(15_000);
    expect(autoOffsetMs(201_500, 200_000)).toBe(1500);
    expect(autoOffsetMs(216_000, 200_000)).toBeNull(); // too much to be only an intro
    expect(autoOffsetMs(213_340, 200_000)).toBe(13_300);
    expect(autoOffsetMs(201_000, 200_000)).toBeNull(); // too close
    expect(autoOffsetMs(241_000, 200_000)).toBeNull(); // another video
    expect(autoOffsetMs(190_000, 200_000)).toBeNull();
    expect(autoOffsetMs(0, 200_000)).toBeNull(); // not loaded yet
    expect(autoOffsetMs(215_000, null)).toBeNull();
    expect(autoOffsetMs(215_000, 0)).toBeNull();
  });

  it('roundOffsetMs: whole tenths, bad values 0', () => {
    expect(roundOffsetMs(1234)).toBe(1200);
    expect(roundOffsetMs(1250)).toBe(1300);
    expect(roundOffsetMs(-340)).toBe(-300);
    expect(roundOffsetMs(Number.NaN)).toBe(0);
  });
});

describe('card memory (docs/songs.md 13.1)', () => {
  /** n lines of two new words each (2n+1, 2n+2): every line can be asked. */
  const plain = (slug: string, n: number): FeedSong => makeSong(slug, Array.from({ length: n }, (_, k) => ({ w: [2 * k + 1, 2 * k + 2] })));
  const quizzes = (cards: FeedCard[]) => cards.filter((c): c is QuizCard => c.type === 'quiz');

  describe('Remember cards carry choices', () => {
    const song = (): FeedSong => {
      const specs: Spec[] = [];
      [501, 502, 503].forEach((id) => {
        for (let n = 0; n < 4; n++) specs.push({ w: [id, 20 + id * 10 + n] });
      });
      for (let n = 0; n < 24; n++) specs.push({ w: [n + 1] });
      return makeSong('r', specs);
    };
    const remembers = (cards: FeedCard[]) => cards.filter((c): c is RememberCard => c.type === 'remember');

    it('three distinct choices with the answer; hear when the song has a video, else meaning', () => {
      const noVideo = remembers(buildFeed([song()], kn, { seed: 2, count: 21 }));
      const withVideo = remembers(buildFeed([song()], kn, { seed: 2, count: 21, video: ['r'] }));
      expect(noVideo).toHaveLength(3);
      expect(withVideo).toHaveLength(3);
      noVideo.forEach((c) => expect(c.kind).toBe('meaning'));
      withVideo.forEach((c) => expect(c.kind).toBe('hear'));
      [...noVideo, ...withVideo].forEach((c) => {
        expect(c.choices).toHaveLength(3);
        expect(c.choices.some((p) => p.wordId === c.answerPiece.wordId)).toBe(true);
        expect(new Set(c.choices.map((p) => p.wordId)).size).toBe(3);
        expect(new Set(c.choices.map((p) => (c.kind === 'hear' ? p.surface : shortGloss(p.gloss)))).size).toBe(3);
      });
    });

    it('makeRemember carries them too; a hearing test falls back to meaning when no three words can be made', () => {
      const card = makeRemember([song()], kn, 501, { video: ['r'], seed: 4 });
      expect(card?.kind).toBe('hear');
      expect(card?.choices).toHaveLength(3);
      expect(makeRemember([song()], kn, 501, { seed: 4 })?.kind).toBe('meaning');
      // every word of the song looks the same: nothing to hear apart, but the meanings differ
      const same = mapPieces(song(), (p) => ({ ...p, surface: 'ごご' }));
      const fallback = makeRemember([same], kn, 501, { video: ['r'] });
      expect(fallback?.kind).toBe('meaning');
      expect(fallback?.choices).toHaveLength(3);
    });

    it('no three choices at all: no Remember card (the slot is another card), makeRemember gives null', () => {
      const flat = mapPieces(song(), (p) => withGloss(p, 'same'));
      expect(makeRemember([flat], kn, 501)).toBeNull();
      const cards = buildFeed([flat], kn, { seed: 2, count: 21 });
      expect(cards).toHaveLength(21);
      cards.forEach((c) => expect(c.type).not.toBe('remember'));
    });
  });

  /** Every line was shown in an earlier session, so every word may be asked. */
  const seenAll = (song: FeedSong) => new Map(song.lines.map((l) => [`${song.slug}:${l.firstIndex}`, 1000 + l.i] as [string, number]));

  describe('a quiz blanks the word that needs it', () => {
    it('a word last missed before one never asked before one asked long ago', () => {
      const song = plain('n', 40);
      const first = (wq: Map<number, { result: 'right' | 'wrong'; at: number }>, video?: string[]) =>
        quizzes(buildFeed([song], kn, { seed: 6, count: 30, wordQuiz: wq, video, groupSeen: seenAll(song) })).map((c) => c.answerPiece.wordId as number);
      const odd = (id: number) => id % 2 === 1;
      const missedEven = new Map<number, { result: 'right' | 'wrong'; at: number }>();
      const rightOdd = new Map<number, { result: 'right' | 'wrong'; at: number }>();
      for (let id = 1; id <= 80; id++) (odd(id) ? rightOdd : missedEven).set(id, { result: odd(id) ? 'right' : 'wrong', at: 100 + id });
      // every line has one word answered right and one missed: the missed one is asked
      const both = new Map([...rightOdd, ...missedEven]);
      expect(first(both)).toHaveLength(6);
      first(both).forEach((id) => expect(odd(id)).toBe(false));
      first(both, ['n']).forEach((id) => expect(odd(id)).toBe(false));
      // one answered right, the other never asked: the never asked one, but every third question is a word asked before
      first(rightOdd).forEach((id, n) => expect(odd(id)).toBe(n % 3 === 2));
      // both answered right: the one asked longest ago
      const old = new Map<number, { result: 'right' | 'wrong'; at: number }>();
      for (let id = 1; id <= 80; id++) old.set(id, { result: 'right', at: odd(id) ? 10_000 : 5000 + id });
      first(old).forEach((id) => expect(odd(id)).toBe(false));
    });

    it('the same line asks different words over time', () => {
      const asked = new Set<number>();
      let wq = new Map<number, { result: 'right' | 'wrong'; at: number }>();
      for (let round = 0; round < 2; round++) {
        const card = quizzes(buildFeed([plain('t', 12)], kn, { seed: 3 + round, count: 5, wordQuiz: wq, groupSeen: seenAll(plain('t', 12)) }))[0];
        expect(card).toBeDefined();
        const id = card.answerPiece.wordId as number;
        asked.add(id);
        wq = new Map(wq).set(id, { result: 'right', at: round + 1 });
        // the other word of that same line is now the one never asked
        const other = card.line.pieces.find((p) => p.kind === 'word' && p.wordId !== id) as SongPiece;
        const again = quizzes(buildFeed([plain('t', 12)], kn, { seed: 50 + round, count: 5, wordQuiz: wq, groupSeen: seenAll(plain('t', 12)) })).find((c) => c.key === card.key);
        if (again) expect(again.answerPiece.wordId).toBe(other.wordId);
      }
      expect(asked.size).toBe(2);
    });
  });

  describe('missed words come first in the quiz slots', () => {
    it('each missed word is asked in a line that has it, the most recent miss first, in the kind its song allows', () => {
      const song = plain('m', 40);
      const cards = buildFeed([song], kn, { seed: 5, count: 30, missedFirst: [41, 7, 9999, 23] });
      const q = quizzes(cards);
      expect(q.slice(0, 3).map((c) => c.answerPiece.wordId)).toEqual([41, 7, 23]); // 9999 is in no line: skipped
      expect(q[0].line.pieces).toContain(q[0].answerPiece);
      q.slice(0, 3).forEach((c) => expect(c.kind).toBe('meaning')); // no video
      const withVideo = quizzes(buildFeed([song], kn, { seed: 5, count: 30, missedFirst: [41, 7], video: ['m'] }));
      expect(withVideo.slice(0, 2).map((c) => [c.answerPiece.wordId, c.kind])).toEqual([[41, 'hear'], [7, 'hear']]);
      expect(withVideo[0].choices).toHaveLength(3);
    });

    it('a missed word asked is dropped from the next batch', () => {
      const state = createState([plain('m', 40)], kn, { seed: 5, count: 30, missedFirst: [41, 7] });
      const one = nextCards(state);
      expect(one.state.missedFirst).toEqual([]);
      expect(state.missedFirst).toEqual([41, 7]);
    });

    it('a word that is now known is not asked', () => {
      const known: Knowledge = (id) => (id === 41 || id === 42 ? 'known' : 'new');
      const q = quizzes(buildFeed([plain('m', 40)], known, { seed: 5, count: 30, missedFirst: [41, 7] }));
      expect(q[0].answerPiece.wordId).toBe(7);
    });
  });

  describe('never shown before long ago', () => {
    const song = plain('s', 30);

    it('a group never shown comes before shown ones; with everything shown the longest ago comes first', () => {
      const partly = new Map(Array.from({ length: 10 }, (_, k) => [`s:${k}`, 1000 + k] as [string, number]));
      const cards = buildFeed([song], kn, { seed: 8, count: 4, groupSeen: partly });
      cards.forEach((c) => expect(partly.has(c.key)).toBe(false));
      const all = new Map(Array.from({ length: 30 }, (_, k) => [`s:${k}`, (30 - k) * 100] as [string, number]));
      expect(buildFeed([song], kn, { seed: 8, count: 1, groupSeen: all })[0].key).toBe('s:29');
      expect(buildFeed([song], kn, { seed: 8, count: 3, groupSeen: all }).map((c) => c.key)).toEqual(['s:29', 's:28', 's:27']);
    });

    it('keeps the tiers: few-new lines still come before many-new ones, shown or not', () => {
      const tiers = makeSong('t', [{ w: [1, 2, 3] }, { w: [4] }, { w: [5, 6] }, { w: [7, 8, 9, 10] }]);
      const seen = new Map([['t:1', 1], ['t:2', 2]]); // both few-new lines were shown; the many-new ones were not
      const first = buildFeed([tiers], kn, { seed: 1, count: 2, groupSeen: seen }).map((c) => c.line.firstIndex);
      expect(first).toEqual([1, 2]); // few-new first (the longest ago first), then many-new
    });

    it('without memory the feed is what it was', () => {
      const a = buildFeed([song], kn, { seed: 8, count: 30 });
      const b = buildFeed([song], kn, { seed: 8, count: 30, groupSeen: new Map(), wordQuiz: new Map(), missedFirst: [] });
      expect(b.map((c) => c.key + c.type)).toEqual(a.map((c) => c.key + c.type));
    });
  });

  describe('nothing is used up', () => {
    it('over a long feed every group comes, and a group that was a quiz comes again', () => {
      const song = plain('u', 14);
      const cards = buildFeed([song], kn, { seed: 4, count: 200, video: ['u'] });
      expect(new Set(cards.map((c) => c.key)).size).toBe(14);
      const quizKeys = new Set(quizzes(cards).map((c) => c.key));
      expect(quizKeys.size).toBeGreaterThan(3);
      quizKeys.forEach((key) => {
        const at = cards.findIndex((c) => c.type === 'quiz' && c.key === key);
        expect(cards.slice(at + 1).some((c) => c.key === key)).toBe(true);
        expect(cards.some((c) => c.key === key && c.type === 'line')).toBe(true); // and as a plain line too
      });
    });

    it('a group that was asked is not asked the same word again while another needs it more', () => {
      const song = plain('u', 14);
      let wq = new Map<number, { result: 'right' | 'wrong'; at: number }>();
      const seen = new Set<string>();
      for (let n = 0; n < 6; n++) {
        const q = quizzes(buildFeed([song], kn, { seed: 20 + n, count: 5, wordQuiz: wq, groupSeen: seenAll(song) }))[0];
        expect(q).toBeDefined();
        seen.add(`${q.key}/${q.answerPiece.wordId}`);
        wq = new Map(wq).set(q.answerPiece.wordId as number, { result: 'right', at: n + 1 });
      }
      expect(seen.size).toBe(6); // six different questions, never the same one twice
    });
  });

  it('is deterministic by seed, memory included', () => {
    const song = plain('d', 40);
    const memory = {
      groupSeen: new Map([['d:3', 10], ['d:9', 5]]),
      wordQuiz: new Map<number, { result: 'right' | 'wrong'; at: number }>([[11, { result: 'wrong', at: 7 }], [12, { result: 'right', at: 3 }]]),
      missedFirst: [11],
      recent: ['d:0', 'd:1'],
      video: ['d'],
    };
    const a = buildFeed([song], kn, { seed: 12, count: 30, ...memory });
    const b = buildFeed([song], kn, { seed: 12, count: 30, ...memory });
    const c = buildFeed([song], kn, { seed: 13, count: 30, ...memory });
    const sig = (cards: FeedCard[]) => cards.map((x) => `${x.key}${x.type}${x.type === 'quiz' ? x.answerPiece.wordId : ''}`);
    expect(sig(a)).toEqual(sig(b));
    expect(sig(c)).not.toEqual(sig(a));
  });
});

describe('songs whose timing is unsure (no hearing cards)', () => {
  // Invented: two songs of different words, every word twice, so quiz and Remember cards can come.
  const songOf = (slug: string, base: number): FeedSong => makeSong(slug, Array.from({ length: 24 }, (_, i) => ({ w: [base + i, base + ((i + 1) % 24)] })));
  const a = songOf('a', 100);
  const b = songOf('b', 200);
  const learning: Knowledge = () => 'learning';
  const questions = (cards: readonly FeedCard[], slug: string) => cards.flatMap((c) => (c.type !== 'line' && c.slug === slug ? [c] : []));

  it('a song that may not be heard gets meaning quizzes and meaning Remember cards only', () => {
    const cards = buildFeed([a], learning, { seed: 4, count: 70, video: ['a'], hearing: [] });
    const asked = questions(cards, 'a');
    expect(asked.filter((c) => c.type === 'quiz').length).toBeGreaterThan(0);
    expect(asked.filter((c) => c.type === 'remember').length).toBeGreaterThan(0);
    expect(asked.every((c) => c.kind === 'meaning')).toBe(true);
  });

  it('the other songs keep their hearing cards; without the list every song with a video may', () => {
    const cards = buildFeed([a, b], learning, { seed: 4, count: 140, video: ['a', 'b'], hearing: ['b'] });
    expect(questions(cards, 'a').some((c) => c.kind === 'hear')).toBe(false);
    expect(questions(cards, 'a').length).toBeGreaterThan(0);
    expect(questions(cards, 'b').some((c) => c.kind === 'hear')).toBe(true);
    const all = buildFeed([a, b], learning, { seed: 4, count: 140, video: ['a', 'b'] });
    expect(questions(all, 'a').some((c) => c.kind === 'hear')).toBe(true);
  });

  it('songs with a moving video get a third of the cards, not lost among many with only an album cover', () => {
    const many = Array.from({ length: 12 }, (_, n) => makeSong(`s${n}`, Array.from({ length: 10 }, (_, k) => ({ w: [1000 * (n + 1) + 2 * k, 1000 * (n + 1) + 2 * k + 1] }))));
    const video = many.map((song) => song.slug);
    const share = (moving?: string[]) => buildFeed(many, () => 'new', { seed: 4, count: 36, video, moving }).filter((c) => c.slug === 's0' || c.slug === 's1').length / 36;
    expect(share()).toBeLessThan(0.25);
    expect(share(['s0', 's1'])).toBeGreaterThanOrEqual(0.3);
    expect(share(['s0', 's1'])).toBeLessThan(0.45);
    // none, or nearly all of them: the order stays as it is
    const slugs = (moving?: string[]) => buildFeed(many, () => 'new', { seed: 4, count: 36, video, moving }).map((c) => c.slug);
    expect(slugs([])).toEqual(slugs());
    expect(slugs(video.slice(1))).toEqual(slugs());
  });

  it('a missed word comes back as a meaning question, and the song keeps its 3 to 1 preference', () => {
    const cards = buildFeed([a], learning, { seed: 4, count: 10, video: ['a'], hearing: [], missedFirst: [105] });
    const first = questions(cards, 'a').find((c) => c.type === 'quiz');
    expect(first).toMatchObject({ kind: 'meaning', answerPiece: { wordId: 105 } });
    // (a saved word's test comes by the word's turn, whatever its song; 24 cards: `a` still has lines not shown yet)
    const mixed = buildFeed([a, b], learning, { seed: 4, count: 24, video: ['a'], hearing: [] }).filter((c) => c.type !== 'remember');
    expect(mixed.filter((c) => c.slug === 'a').length).toBeGreaterThan(mixed.filter((c) => c.slug === 'b').length * 2);
  });
});

describe('a doubtful word is shown and never asked', () => {
  const doubtful = (p: SongPiece): SongPiece => ({ ...p, uncertain: true });
  const song = makeSong('d', Array.from({ length: 30 }, (_, n) => ({ w: [n * 3 + 1, n * 3 + 2, n * 3 + 3] })));
  /** The first word of every line is doubtful. */
  const half = mapPieces(song, (p) => (p.wordId != null && p.wordId % 3 === 1 ? doubtful(p) : p));
  const knowledge = (id: number): WordKnowledge => (id % 3 === 1 || id % 3 === 2 ? 'learning' : 'new');
  const session = (s: FeedSong, seed: number) => buildFeed([s], knowledge, { seed, count: 60, video: ['d'] });

  it('asks the clear words, never a doubtful one, and no meaning choice is doubtful', () => {
    let asked = 0;
    for (let seed = 1; seed <= 10; seed++) {
      for (const card of session(half, seed)) {
        if (card.type === 'line') {
          expect(card.meet?.uncertain).toBeUndefined();
          continue;
        }
        asked++;
        expect(card.answerPiece.uncertain).toBeUndefined();
        if (card.kind === 'meaning') expect(card.choices.filter((c) => c.uncertain)).toEqual([]);
      }
    }
    expect(asked).toBeGreaterThan(20);
  });

  it('its line still comes, and earns no pip', () => {
    const all = mapPieces(song, doubtful);
    const cards = session(all, 3);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.type === 'line' && !c.meet)).toBe(true);
    expect(meetIds(cards[0], knowledge, { kind: 'play' })).toEqual([]);
    expect(makeRemember([all], knowledge, 1, { video: ['d'] })).toBeNull();
  });

  it('the same word in a clear line stays askable there', () => {
    const lines = [piece(1), piece(2), piece(3)];
    const twice: FeedSong = {
      slug: 'd',
      lines: [
        { i: 0, tMs: 0, text: 'a', jp: true, repeat: 1, firstIndex: 0, pieces: [doubtful(lines[0]), piece(2)] },
        { i: 1, tMs: 3000, text: 'b', jp: true, repeat: 1, firstIndex: 1, pieces: [piece(1), piece(3)] },
      ],
    };
    const card = makeRemember([twice], () => 'learning', 1, { video: ['d'] });
    expect(card?.line.i).toBe(1);
  });

  it('a clear twin with the same gloss stays a gloss choice', () => {
    const twins: FeedSong = { slug: 'd', lines: [{ i: 0, tMs: 0, text: 'x', jp: true, repeat: 1, firstIndex: 0, pieces: [doubtful(withGloss(piece(1), 'same')), withGloss(piece(2), 'same')] }] };
    expect(glossPieces(twins).map((p) => p.wordId)).toEqual([2]);
  });
});
