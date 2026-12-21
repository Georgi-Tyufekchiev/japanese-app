/* Tests for b-feed.js. Invented lines only, never real lyrics. Run: npm run proto:songs-test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Feed = require('./b-feed.js');

let U;
try {
  U = require('./unlock.js');
} catch (e) {
  // A tiny stand-in with the same contract, only the functions the feed uses.
  const state = (p, k) => (p.kind !== 'word' || p.wordId == null ? 'clear' : k(p.wordId) === 'known' ? 'clear' : k(p.wordId) === 'learning' ? 'learning' : 'barred');
  U = {
    pieceState: state,
    lineState(line, k) {
      if (!line.jp) return { state: 'plain', barred: [], learning: [] };
      const barred = [];
      const learning = [];
      const ids = {};
      line.pieces.forEach((p, n) => {
        const s = state(p, k);
        if (s === 'barred') {
          barred.push(n);
          ids[p.wordId] = true;
        } else if (s === 'learning') learning.push(n);
      });
      const c = Object.keys(ids).length;
      return { state: c === 0 ? 'open' : c === 1 ? 'near' : 'locked', barred, learning };
    },
    groupLines(song) {
      const order = [];
      const map = {};
      song.lines.forEach((l) => {
        if (!map[l.firstIndex]) {
          map[l.firstIndex] = { firstIndex: l.firstIndex, indexes: [], repeat: 1 };
          order.push(map[l.firstIndex]);
        }
        map[l.firstIndex].indexes.push(l.i);
        if (l.i === l.firstIndex) map[l.firstIndex].repeat = l.repeat;
      });
      return order.sort((a, b) => a.firstIndex - b.firstIndex);
    },
  };
}
Feed.setUnlock(U);

// ---- invented fixtures ----

const piece = (id, kind = 'word') => ({
  surface: kind === 'punct' ? ' ' : 'ご' + id,
  reading: null,
  kind,
  wordId: kind === 'word' ? id : null,
  gloss: 'gloss ' + id,
  sung: null,
  furigana: [{ text: 'ご' + id, reading: null }],
});

/** specs: [{ w: [wordIds], r: repeat, jp?: false }]. A group of repeat r makes r lines. */
function makeSong(slug, specs) {
  const lines = [];
  specs.forEach((spec) => {
    const first = lines.length;
    for (let n = 0; n < (spec.r || 1); n++) {
      const pieces = spec.jp === false ? [] : [];
      if (spec.jp !== false) (spec.w || []).forEach((id, k) => (pieces.push(piece(id)), k < spec.w.length - 1 && pieces.push(piece(0, 'punct'))));
      lines.push({
        i: lines.length,
        t: lines.length * 3,
        text: 'invented ' + first,
        jp: spec.jp !== false,
        repeat: spec.r || 1,
        firstIndex: first,
        pieces,
      });
    }
  });
  return { slug, artist: 'Invented', title: slug, durationSec: 200, source: 'test', lrclibId: 1, lines };
}


/** Word 100 (mod 1000) is known, 500-599 are being learned, everything else is new. */
const kn = (id) => (id % 1000 === 100 ? 'known' : id >= 500 && id < 600 ? 'learning' : 'new');

const firstOf = (song, id) => song.lines.findIndex((l) => l.pieces.some((p) => p.wordId === id));
const isKnownLine = (c) => Feed.newCount(c.line, kn) === 0;

/** Few-new lines (1-2 new words), many-new lines (3+), and plain known lines. */
function mixedSong(slug = 'm', base = 0) {
  return makeSong(slug, [
    { w: [base + 1, base + 2, base + 3], r: 1 }, // many (3 new)
    { w: [base + 4], r: 1 }, // few
    { w: [base + 5, base + 100], r: 3 }, // few, a chorus (repeat 3)
    { w: [base + 6, base + 7, base + 8, base + 9], r: 1 }, // many (4 new)
    { w: [base + 100], r: 1 }, // known
    { w: [base + 100, base + 101], r: 1 }, // few
    { w: [base + 1100, base + 1200], r: 1 }, // few (two new)
  ]);
}

test('order: few-new lines first (chorus first), then many-new, a known line is sprinkled in', () => {
  const song = makeSong('o', [
    { w: [1, 2, 3], r: 1 }, // 0: many
    { w: [4], r: 1 }, // 1: few
    { w: [5, 100], r: 3 }, // 2: few, chorus (lines 2-4)
    { w: [6, 7, 8, 9], r: 1 }, // 5: many (4)
    { w: [100], r: 1 }, // 6: known
    { w: [100, 100 + 1000], r: 1 }, // 7: known (both known)
    { w: [11, 12], r: 1 }, // 8: few
  ]);
  const cards = Feed.buildFeed([song], kn, { seed: 1, count: 8 });
  const first = cards.map((c) => c.line.firstIndex);
  // few lines first: the chorus (repeat 3) before the single lines
  assert.deepEqual(first.slice(0, 3), [2, 1, 8]);
  // an all-known line is sprinkled in at the 4th card
  assert.equal(isKnownLine(cards[3]), true);
  // the 5th card is a quiz (no video: the meaning kind), here from the many-new lines (the few ones were just shown)
  assert.equal(cards[4].type, 'quiz');
  assert.equal(cards[4].kind, 'meaning');
  assert.deepEqual(first.slice(4, 6), [5, 0]);
  [0, 1, 2, 4, 5].forEach((n) => assert.notEqual(isKnownLine(cards[n]), true));
  cards.forEach((c) => assert.notEqual(c.kind, 'hear')); // no video: never a hearing quiz
  cards.forEach((c, n) => assert.equal(c.type === 'quiz', (n + 1) % Feed.QUIZ_EVERY === 0));
});

test('lines with no Japanese word piece never come', () => {
  const song = makeSong('z', [
    { w: [], r: 1 }, // a jp line with no pieces
    { w: [], r: 1, jp: false }, // not Japanese
    { w: [7], r: 1 },
  ]);
  song.lines.push({ i: 99, t: 99, text: 'x', jp: true, repeat: 1, firstIndex: 99, pieces: [piece(0, 'punct'), { ...piece(5), kind: 'grammar', wordId: null }] });
  const cards = Feed.buildFeed([song], kn, { seed: 1, count: 12 });
  assert.ok(cards.length > 0);
  cards.forEach((c) => assert.equal(c.line.firstIndex, firstOf(song, 7)));
});

test('a group does not return within 20 cards, and never twice in a row', () => {
  const song = makeSong('g', Array.from({ length: 30 }, (_, n) => ({ w: [n + 1], r: 1 })));
  const cards = Feed.buildFeed([song], kn, { seed: 4, count: 30 });
  assert.equal(cards.length, 30);
  cards.forEach((c, n) => {
    if (n > 0) assert.notEqual(c.key, cards[n - 1].key);
    for (let m = Math.max(0, n - 20); m < n; m++) assert.notEqual(c.key, cards[m].key);
  });
});

test('quiz: hearing never for a song without a video; a quiz every 5th card, hear and meaning alternate', () => {
  const a = makeSong('a', Array.from({ length: 30 }, (_, n) => ({ w: [n + 1, n + 300], r: 1 })));
  const b = makeSong('b', Array.from({ length: 30 }, (_, n) => ({ w: [n + 1001, n + 1300], r: 1 })));
  // no video anywhere
  const none = Feed.buildFeed([a, b], kn, { seed: 2, count: 30 });
  none.forEach((c, n) => {
    if ((n + 1) % Feed.QUIZ_EVERY === 0) {
      assert.equal(c.type, 'quiz');
      assert.equal(c.kind, 'meaning');
    } else assert.equal(c.type, 'line');
  });
  // only song a has a video
  const some = Feed.buildFeed([a, b], kn, { seed: 2, count: 30, video: ['a'] });
  some.forEach((c, n) => {
    if (c.type === 'quiz') {
      assert.equal((n + 1) % Feed.QUIZ_EVERY, 0);
      if (c.kind === 'hear') assert.equal(c.slug, 'a');
    }
  });
  some.forEach((c, n) => {
    if ((n + 1) % Feed.QUIZ_EVERY === 0) assert.equal(c.type, 'quiz', 'card ' + (n + 1));
  });
  // both have a video
  const both = Feed.buildFeed([a, b], kn, { seed: 2, count: 30, video: ['a', 'b'] });
  const quizzes = both.filter((c) => c.type === 'quiz');
  assert.equal(quizzes.length, 6);
  assert.deepEqual(quizzes.map((c) => c.kind), ['hear', 'meaning', 'hear', 'meaning', 'hear', 'meaning']);
});

test('quiz: one blank from the new or learning words, three distinct choices including the answer', () => {
  const song = makeSong('q', [
    { w: [100, 5], r: 1 }, // known + new: blank the new one
    { w: [100, 501], r: 1 }, // known + learning: blank the learning one
    { w: [6, 7, 100], r: 1 },
    { w: [100], r: 1 }, // known only: no blank
    { w: [8, 100], r: 1 },
    { w: [9, 100], r: 1 },
    { w: [10, 100], r: 1 },
    ...Array.from({ length: 20 }, (_, n) => ({ w: [100, 20 + n], r: 1 })),
  ]);
  const cards = Feed.buildFeed([song], kn, { seed: 7, count: 40, video: ['q'] });
  const allQuiz = cards.filter((c) => c.type === 'quiz');
  assert.equal(allQuiz.length, 8);
  const quizzes = allQuiz.filter((c) => c.kind === 'hear');
  assert.equal(quizzes.length, 4);
  quizzes.forEach((c) => {
    assert.notEqual(U.pieceState(c.answerPiece, kn), 'clear');
    assert.ok(c.line.pieces.includes(c.answerPiece));
    assert.equal(c.choices.length, 3);
    assert.equal(new Set(c.choices.map((p) => p.surface)).size, 3);
    assert.equal(new Set(c.choices.map((p) => String(p.wordId))).size, 3);
    assert.ok(c.choices.includes(c.answerPiece));
    assert.notEqual(c.line.firstIndex, 3); // the known-only line is never a quiz
  });
  // the blank is the first new word, and the learning word when there is no new one
  const q501 = quizzes.find((c) => c.line.firstIndex === 1);
  if (q501) assert.equal(q501.answerPiece.wordId, 501);
  const q5 = quizzes.find((c) => c.line.firstIndex === 0);
  if (q5) assert.equal(q5.answerPiece.wordId, 5);
});

test('quiz needs two other words to choose from', () => {
  const tiny = makeSong('t', [{ w: [1], r: 1 }, { w: [2], r: 1 }]); // only 2 words in the song
  const cards = Feed.buildFeed([tiny], kn, { seed: 1, count: 12, video: ['t'] });
  cards.forEach((c) => assert.equal(c.type, 'line')); // and no meaning quiz either: two wrong glosses are missing
});

test('songs with a video come about 3 to 1 when some songs have none', () => {
  const mk = (slug, base) => makeSong(slug, Array.from({ length: 40 }, (_, n) => ({ w: [base + n + 1, base + n + 300], r: 1 })));
  const withVideo = mk('v', 0);
  const without = mk('n', 5000);
  const cards = Feed.buildFeed([withVideo, without], kn, { seed: 5, count: 24, video: ['v'] });
  assert.equal(cards.length, 24);
  const yes = cards.filter((c) => c.slug === 'v').length;
  assert.ok(yes >= 15 && yes <= 21, 'preferred share was ' + yes + ' of 24');
  const even = Feed.buildFeed([withVideo, without], kn, { seed: 5, count: 24 });
  const evenYes = even.filter((c) => c.slug === 'v').length;
  assert.ok(evenYes >= 10 && evenYes <= 14, 'even share was ' + evenYes + ' of 24');
  // every song has a video: no preference
  const all = Feed.buildFeed([withVideo, without], kn, { seed: 5, count: 24, video: ['v', 'n'] });
  const allYes = all.filter((c) => c.slug === 'v').length;
  assert.ok(allYes >= 10 && allYes <= 14, 'all-video share was ' + allYes + ' of 24');
});

test('same seed, same feed; the next batch keeps the rhythm and the video list', () => {
  const song = mixedSong('d');
  const a = Feed.buildFeed([song], kn, { seed: 9, count: 15, video: ['d'] });
  const b = Feed.buildFeed([song], kn, { seed: 9, count: 15, video: ['d'] });
  assert.deepEqual(a.map((c) => c.key + c.type), b.map((c) => c.key + c.type));
  const big = makeSong('big', Array.from({ length: 40 }, (_, n) => ({ w: [n + 1, n + 300, n + 700], r: 1 })));
  const state = Feed.createState([big], kn, { seed: 3, count: 10, video: ['big'] });
  const one = Feed.nextCards(state);
  const two = Feed.nextCards(one.state);
  assert.deepEqual(two.state.video, ['big']);
  assert.equal(two.state.shown, 20);
  two.cards.forEach((c, n) => {
    if ((10 + n + 1) % Feed.QUIZ_EVERY === 0) assert.equal(c.type, 'quiz');
    assert.ok(!one.cards.some((o) => o.key === c.key), 'no repeat across batches');
  });
});

function learnSong() {
  // three words that are being learned (501-503), each in 4 lines, plus plain lines with new words
  const specs = [];
  [501, 502, 503].forEach((id) => {
    for (let n = 0; n < 4; n++) specs.push({ w: [id, 20 + id * 10 + n], r: 1 });
  });
  for (let n = 0; n < 24; n++) specs.push({ w: [n + 1], r: 1 });
  return makeSong('r', specs);
}
const hasLearning = (c) => c.line.pieces.some((p) => kn(p.wordId) === 'learning');

test('saved words come back: every 3rd card is a line with a saved word, tagged why saved', () => {
  const song = learnSong();
  const cards = Feed.buildFeed([song], kn, { seed: 2, count: 9 });
  [3, 6, 9].forEach((n) => {
    if (n % Feed.REMEMBER_EVERY === 0) return;
    assert.equal(cards[n - 1].why, 'saved', 'card ' + n);
    assert.ok(hasLearning(cards[n - 1]));
  });
  // other cards are not tagged
  cards.forEach((c, n) => {
    if ((n + 1) % 3 !== 0) assert.equal(c.why, undefined);
  });
  // nothing saved: nothing boosted
  const none = Feed.buildFeed([learnSong()], () => 'new', { seed: 2, count: 12 });
  none.forEach((c) => assert.equal(c.why, undefined));
});

test('remember: only with 3 or more saved words, every 7th card, another line than where it was saved', () => {
  const song = learnSong();
  const savedFrom = { 501: 'r:0', 502: 'r:4', 503: 'r:8' };
  const cards = Feed.buildFeed([song], kn, { seed: 2, count: 21, savedFrom });
  const rem = cards.filter((c) => c.type === 'remember');
  assert.equal(rem.length, 3);
  cards.forEach((c, n) => {
    if (c.type === 'remember') assert.equal((n + 1) % Feed.REMEMBER_EVERY, 0);
  });
  rem.forEach((c) => {
    assert.equal(kn(c.answerPiece.wordId), 'learning');
    assert.ok(c.line.pieces.includes(c.answerPiece));
    assert.notEqual(c.key, savedFrom[c.answerPiece.wordId]);
  });
  // the word reviewed longest ago comes first, and three different words in a row
  const first = Feed.buildFeed([song], kn, { seed: 2, count: 7, review: { 501: 300, 502: 100, 503: 200 } });
  assert.equal(first[6].answerPiece.wordId, 502);
  assert.equal(new Set(rem.map((c) => c.answerPiece.wordId)).size, 3);
  // two saved words are not enough
  const two = (id) => (id === 501 || id === 502 ? 'learning' : id >= 500 && id < 600 ? 'new' : kn(id));
  const few = Feed.buildFeed([song], two, { seed: 2, count: 21 });
  few.forEach((c) => assert.notEqual(c.type, 'remember'));
});

test('makeRemember brings a word back in another line; null when it is not saved', () => {
  const song = learnSong();
  const card = Feed.makeRemember([song], kn, 501, { savedFrom: { 501: 'r:0' }, avoidKey: 'r:1' });
  assert.equal(card.type, 'remember');
  assert.equal(card.answerPiece.wordId, 501);
  assert.ok(card.key !== 'r:0' && card.key !== 'r:1');
  assert.equal(Feed.makeRemember([song], kn, 5, {}), null);
  assert.equal(Feed.makeRemember([song], () => 'new', 501, {}), null);
});

// ---- meaning quiz ----

test('meaning quiz: songs without a video get it (and only it); right gloss + 2 other distinct glosses, same kind first', () => {
  const song = makeSong('mq', Array.from({ length: 20 }, (_, n) => ({ w: [n + 1, n + 300], r: 1 })));
  // a grammar piece with its own gloss, and a word whose gloss repeats another (same short gloss after the first ';')
  song.lines[0].pieces.push({ ...piece(0), kind: 'grammar', wordId: null, gloss: 'topic marker' });
  song.lines[1].pieces[0].gloss = 'gloss 3; other sense'; // same short gloss as word 3
  const cards = Feed.buildFeed([song], kn, { seed: 3, count: 30 });
  const quizzes = cards.filter((c) => c.type === 'quiz');
  assert.equal(quizzes.length, 6);
  quizzes.forEach((c) => {
    assert.equal(c.kind, 'meaning');
    assert.equal(c.choices.length, 3);
    assert.ok(c.choices.includes(c.answerPiece));
    assert.ok(c.line.pieces.includes(c.answerPiece));
    assert.notEqual(U.pieceState(c.answerPiece, kn), 'clear');
    const glosses = c.choices.map((p) => Feed.shortGloss(p.gloss).toLowerCase());
    assert.equal(new Set(glosses).size, 3, 'distinct glosses');
    assert.equal(new Set(c.choices.map((p) => String(p.wordId))).size, 3);
    c.choices.forEach((p) => assert.equal(p.kind, 'word')); // word pieces are plentiful: the grammar piece is not needed
  });
});

test('glossChoices: same kind first, falls back to other kinds, null with fewer than two distinct wrong glosses', () => {
  const w = (id, gloss, kind = 'word') => ({ ...piece(id), kind, wordId: kind === 'word' ? id : null, gloss });
  const answer = w(1, 'to run');
  const rand = Feed.mulberry32(5);
  assert.equal(Feed.glossChoices(answer, [answer, w(2, 'to run; to flee')], rand), null); // same gloss as the answer
  assert.equal(Feed.glossChoices(answer, [answer, w(2, 'sea')], rand), null); // only one
  const mixed = [answer, w(0, 'topic marker', 'grammar'), w(2, 'sea'), w(3, 'sky'), w(4, 'sea (large)')];
  for (let s = 1; s < 12; s++) {
    const c = Feed.glossChoices(answer, mixed, Feed.mulberry32(s));
    assert.equal(c.length, 3);
    assert.ok(c.includes(answer));
    assert.ok(!c.some((p) => p.kind === 'grammar'), 'two other words exist: no grammar piece');
    assert.equal(new Set(c.map((p) => Feed.shortGloss(p.gloss))).size, 3);
  }
  const need = [answer, w(0, 'topic marker', 'grammar'), w(2, 'sea')];
  const c2 = Feed.glossChoices(answer, need, rand);
  assert.equal(c2.length, 3);
  assert.ok(c2.some((p) => p.kind === 'grammar'));
  assert.equal(Feed.glossChoices({ ...answer, gloss: '' }, mixed, rand), null);
});

test('glossPieces: one piece per distinct short gloss, words and grammar only, Japanese lines only', () => {
  const song = makeSong('gp', [{ w: [1, 2], r: 1 }, { w: [3], r: 1 }, { w: [9], r: 1, jp: false }]);
  song.lines[0].pieces[2].gloss = 'gloss 1; again';
  song.lines[1].pieces.push({ ...piece(0, 'punct'), gloss: 'nope' });
  const got = Feed.glossPieces(song).map((p) => p.wordId);
  assert.deepEqual(got, [1, 3]); // word 2 shares word 1's short gloss
});

// ---- meets ----

test('meetIds: a played clip gives a pip to each saved word of the line; a correct quiz only to its answer', () => {
  const song = makeSong('mt', [{ w: [501, 502, 7, 100], r: 1 }]);
  const card = { type: 'line', slug: 'mt', line: song.lines[0], key: 'mt:0' };
  assert.deepEqual(Feed.meetIds(card, kn, { kind: 'play' }), [501, 502]);
  assert.deepEqual(Feed.meetIds(card, kn, { kind: 'play', skip: { 501: true } }), [502]); // saved on this very card
  assert.deepEqual(Feed.meetIds(card, kn, { kind: 'play', done: { 502: true } }), [501]); // one pip per word per card
  assert.deepEqual(Feed.meetIds(card, () => 'new', { kind: 'play' }), []);
  const dup = makeSong('md', [{ w: [501, 501], r: 1 }]);
  assert.deepEqual(Feed.meetIds({ type: 'line', line: dup.lines[0] }, kn, { kind: 'play' }), [501]);
  const quiz = { type: 'quiz', kind: 'meaning', line: song.lines[0], answerPiece: song.lines[0].pieces[0], choices: [] };
  assert.deepEqual(Feed.meetIds(quiz, kn, { kind: 'quiz', right: true }), [501]);
  assert.deepEqual(Feed.meetIds(quiz, kn, { kind: 'quiz', right: false }), []);
  assert.deepEqual(Feed.meetIds(quiz, kn, { kind: 'play' }), []); // a quiz card's clip never counts
  const newWord = { ...quiz, answerPiece: song.lines[0].pieces[4] }; // word 7 is new, not saved
  assert.deepEqual(Feed.meetIds(newWord, kn, { kind: 'quiz', right: true }), []);
  assert.deepEqual(Feed.meetIds(null, kn, { kind: 'play' }), []);
});

test('bumpMeets: +1 per id, stops at 3, reports the words that just filled; the input map is not changed', () => {
  const before = { 501: 2, 502: 3 };
  const r = Feed.bumpMeets(before, [501, 502, 503]);
  assert.deepEqual(r.meets, { 501: 3, 502: 3, 503: 1 });
  assert.deepEqual(r.bumped, [501, 503]);
  assert.deepEqual(r.full, [501]);
  assert.deepEqual(before, { 501: 2, 502: 3 });
  assert.deepEqual(Feed.bumpMeets({}, []).meets, {});
  assert.deepEqual(Feed.bumpMeets({ 5: 'x' }, [5]).meets, { 5: 1 }); // a corrupt value counts as 0
  assert.equal(Feed.pipCount({ 5: 9 }, 5), 3);
  assert.equal(Feed.pipCount({}, 5), 0);
});

// ---- the one pool ----

test('poolWords: every learning word of the loaded songs, the saved-from line when loaded, else the first line', () => {
  const a = makeSong('pa', [{ w: [501, 7], r: 1 }, { w: [502], r: 1 }, { w: [501], r: 1 }]);
  const b = makeSong('pb', [{ w: [503, 501], r: 1 }]);
  // no b.saved entry (a word kept in C): the first line containing it
  let pool = Feed.poolWords([a, b], kn, {});
  assert.deepEqual(pool.map((e) => e.wordId), [501, 502, 503]);
  assert.equal(pool[0].key, 'pa:0');
  assert.equal(pool[2].slug, 'pb');
  // saved on a later line: that line wins
  pool = Feed.poolWords([a, b], kn, { 501: 'pa:2' });
  assert.equal(pool[0].key, 'pa:2');
  assert.equal(pool[0].line, a.lines[2]);
  // saved from a song that is not loaded: falls back to the first line
  pool = Feed.poolWords([a], kn, { 501: 'zz:0' });
  assert.equal(pool[0].key, 'pa:0');
  // knowledge decides: new / known words are not in the pool, C's Keep ('learning') is
  const only = (id) => (id === 7 ? 'learning' : 'known');
  assert.deepEqual(Feed.poolWords([a, b], only, {}).map((e) => e.wordId), [7]);
  assert.deepEqual(Feed.poolWords([], kn, {}), []);
  assert.deepEqual(Feed.poolWords({ pa: a, pb: b }, kn, {}).map((e) => e.wordId), [501, 502, 503]);
});

test('a song with fewer than 3 distinct glosses makes no meaning quiz: every card stays a plain line', () => {
  const song = makeSong('two', Array.from({ length: 12 }, (_, n) => ({ w: [n + 1], r: 1 })));
  song.lines.forEach((l) => l.pieces.forEach((p) => (p.gloss = p.wordId % 2 ? 'odd' : 'even')));
  const cards = Feed.buildFeed([song], kn, { seed: 5, count: 30 });
  assert.ok(cards.length >= 10);
  cards.forEach((c) => {
    assert.notEqual(c.type, 'quiz');
    if (c.type === 'quiz') assert.equal(new Set(c.choices.map((p) => Feed.shortGloss(p.gloss))).size, 3);
  });
});
