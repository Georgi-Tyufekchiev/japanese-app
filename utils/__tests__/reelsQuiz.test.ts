import { buildFeed, type FeedCard, type FeedLine, type FeedSong, type Knowledge, type QuizCard, type RememberCard, type SongPiece } from '../reelsFeed';
import { FRESH_UI, answerQuiz, choiceState, isAnswerPiece, isRightChoice, lineCardOf, playable, quizMeets, quizTitle, quizUsable, showsAnswer, spokenQuizLine } from '../reelsQuiz';

// Invented words only.
const piece = (id: number, gloss = `gloss ${id}`): SongPiece => ({ surface: `ご${id}`, reading: null, kind: 'word', wordId: id, gloss, furigana: [{ text: `ご${id}`, reading: null }] });
const line = (ids: number[]): FeedLine => ({ i: 0, tMs: 0, text: ids.map((id) => `ご${id}`).join(' '), jp: true, repeat: 1, firstIndex: 0, pieces: ids.map((id) => piece(id)) });
const quiz = (kind: 'hear' | 'meaning', answer = 1, others = [2, 3]): QuizCard => ({
  type: 'quiz',
  kind,
  slug: 'a',
  line: line([answer, 7]),
  answerPiece: piece(answer),
  choices: [piece(others[0]), piece(answer), piece(others[1])],
  key: 'a:0',
});
const learning: Knowledge = new Map([[1, 'learning']]);

describe('a quiz answer', () => {
  it('a right first pick opens the card: the right choice is sage, the others dim', () => {
    const card = quiz('hear');
    const r = answerQuiz(card, FRESH_UI, 1);
    expect(r).toMatchObject({ right: true, first: true, ui: { picked: 1, result: 'right', tries: 1, wrongPicks: [], open: true } });
    const ui = r!.ui;
    expect([0, 1, 2].map((i) => choiceState(card, ui, i))).toEqual(['dim', 'right', 'dim']);
    expect(answerQuiz(card, ui, 0)).toBeNull(); // open: nothing more to pick
  });

  it('a wrong pick is vermilion and out; the answer shows; the card is not open and a second try is allowed', () => {
    const card = quiz('meaning');
    const r = answerQuiz(card, FRESH_UI, 0)!;
    expect(r).toMatchObject({ right: false, first: true });
    expect(r.ui).toMatchObject({ picked: 0, result: 'wrong', tries: 1, wrongPicks: [0], open: false });
    expect([0, 1, 2].map((i) => choiceState(card, r.ui, i))).toEqual(['wrong', 'idle', 'idle']);
    expect(showsAnswer(r.ui)).toBe(true);
    expect(answerQuiz(card, r.ui, 0)).toBeNull(); // a wrong choice cannot be picked again
  });

  it('a right second try opens the card but keeps the first answer: wrong (it comes back, no pip)', () => {
    const card = quiz('hear');
    const first = answerQuiz(card, FRESH_UI, 0)!;
    const second = answerQuiz(card, first.ui, 1)!;
    expect(second).toMatchObject({ right: true, first: false });
    expect(second.ui).toMatchObject({ result: 'wrong', tries: 2, wrongPicks: [0], open: true });
    expect([0, 1, 2].map((i) => choiceState(card, second.ui, i))).toEqual(['wrong', 'right', 'dim']);
    expect(showsAnswer(second.ui)).toBe(false);
    expect(quizMeets(card, second.ui, learning, {})).toEqual([]);
  });

  it('two wrong picks leave only the right one; a wrong second pick is not a first answer', () => {
    const card = quiz('hear');
    const a = answerQuiz(card, FRESH_UI, 0)!;
    const b = answerQuiz(card, a.ui, 2)!;
    expect(b).toMatchObject({ right: false, first: false });
    expect(b.ui).toMatchObject({ result: 'wrong', wrongPicks: [0, 2], open: false });
    expect(answerQuiz(card, b.ui, 1)!.ui.open).toBe(true);
  });

  it('a Remember card answers the same way', () => {
    const rem: RememberCard = { ...quiz('meaning'), type: 'remember' };
    expect(answerQuiz(rem, FRESH_UI, 1)).toMatchObject({ right: true, first: true });
    expect(answerQuiz(rem, FRESH_UI, 2)).toMatchObject({ right: false, first: true });
  });

  it('before an answer every choice is plain; a bad index does nothing', () => {
    const card = quiz('hear');
    expect([0, 1, 2].map((i) => choiceState(card, FRESH_UI, i))).toEqual(['idle', 'idle', 'idle']);
    expect(showsAnswer(FRESH_UI)).toBe(false);
    expect(answerQuiz(card, FRESH_UI, 3)).toBeNull();
    expect(answerQuiz(card, FRESH_UI, -1)).toBeNull();
    expect(answerQuiz(card, FRESH_UI, 1.5)).toBeNull();
  });

  it('the answer is its word id, or the very piece', () => {
    expect(isAnswerPiece(piece(1), piece(1))).toBe(true);
    expect(isAnswerPiece(piece(2), piece(1))).toBe(false);
    const grammar: SongPiece = { ...piece(0), kind: 'grammar', wordId: null };
    expect(isAnswerPiece(grammar, grammar)).toBe(true);
    expect(isAnswerPiece({ ...grammar }, grammar)).toBe(false);
  });
});

describe('the pip a quiz gives', () => {
  it('a right first answer on a saved word gives one pip; a wrong one none; a Remember card too', () => {
    const card = quiz('hear');
    const right = answerQuiz(card, FRESH_UI, 1)!.ui;
    const wrong = answerQuiz(card, FRESH_UI, 0)!.ui;
    expect(quizMeets(card, right, learning, {})).toEqual([1]);
    expect(quizMeets(card, wrong, learning, {})).toEqual([]);
    expect(quizMeets(card, FRESH_UI, learning, {})).toEqual([]);
    const rem: RememberCard = { ...card, type: 'remember' };
    expect(quizMeets(rem, answerQuiz(rem, FRESH_UI, 1)!.ui, learning, {})).toEqual([1]);
  });

  it('a word that is not saved gets none', () => {
    const card = quiz('hear');
    const right = answerQuiz(card, FRESH_UI, 1)!.ui;
    expect(quizMeets(card, right, new Map(), {})).toEqual([]);
    expect(quizMeets(card, right, new Map([[1, 'known']]), {})).toEqual([]);
  });

  it('a card never gives two: the word that already got its pip from this card is skipped', () => {
    const card = quiz('hear');
    const right = answerQuiz(card, FRESH_UI, 1)!.ui;
    expect(quizMeets(card, right, learning, { done: new Set([1]) })).toEqual([]);
    expect(quizMeets(card, right, learning, { skip: new Set([1]) })).toEqual([]);
  });
});

describe('a quiz that cannot be one', () => {
  it('needs three distinct choices with the answer once', () => {
    expect(quizUsable(quiz('hear'))).toBe(true);
    expect(quizUsable(quiz('meaning'))).toBe(true);
    const two: QuizCard = { ...quiz('hear'), choices: [piece(1), piece(2)] };
    expect(quizUsable(two)).toBe(false);
    const twin: QuizCard = { ...quiz('hear'), choices: [piece(1), piece(2), { ...piece(3), surface: 'ご2' }] };
    expect(quizUsable(twin)).toBe(false);
    const sameGloss: QuizCard = { ...quiz('meaning'), choices: [piece(1, 'near'), piece(2, 'near; more'), piece(3, 'far')] };
    expect(quizUsable(sameGloss)).toBe(false);
    const noAnswer: QuizCard = { ...quiz('hear'), choices: [piece(2), piece(3), piece(4)] };
    expect(quizUsable(noAnswer)).toBe(false);
  });

  it('comes as the plain line instead', () => {
    const two: QuizCard = { ...quiz('hear'), choices: [piece(1), piece(2)] };
    expect(playable(two)).toEqual({ type: 'line', slug: 'a', line: two.line, key: 'a:0' });
    const ok = quiz('hear');
    expect(playable(ok)).toBe(ok);
    const plain: FeedCard = { type: 'line', slug: 'a', line: line([1]), key: 'a:1' };
    expect(playable(plain)).toBe(plain);
  });

  it('the feed itself falls back to a line card when a song has too few words or glosses for three choices', () => {
    const song: FeedSong = { slug: 'a', lines: [line([1, 2])] };
    const cards = buildFeed([song], new Map(), { count: 12, video: ['a'] });
    expect(cards.every((c) => c.type === 'line')).toBe(true);
  });
});

describe('the cards\' words', () => {
  it('VoiceOver does not hear the blank\'s answer before the answer', () => {
    const card = quiz('hear');
    expect(spokenQuizLine(card, false)).toBe('blank ご7');
    expect(spokenQuizLine(card, true)).toBe(card.line.text);
    expect(spokenQuizLine(quiz('meaning'), false)).toBe(quiz('meaning').line.text);
    expect(quizTitle(quiz('hear'))).toBe('Which word did you hear?');
    expect(quizTitle(quiz('meaning'))).toBe('What does this mean?');
  });

  it('a word\'s line from the Words sheet is a plain line card with its own key', () => {
    const l = line([1]);
    expect(lineCardOf({ wordId: 1, piece: piece(1), slug: 'a', line: l, key: 'a:3' })).toEqual({ type: 'line', slug: 'a', line: l, key: 'a:3', why: 'saved' });
  });
});

describe('a doubtful word', () => {
  const doubtful = (p: SongPiece): SongPiece => ({ ...p, uncertain: true });

  it('is no answer: the question is not usable and no choice is right', () => {
    for (const kind of ['hear', 'meaning'] as const) {
      const card: QuizCard = { ...quiz(kind), answerPiece: doubtful(piece(1)) };
      expect(quizUsable(card)).toBe(false);
      expect(card.choices.some((c) => isRightChoice(card, c))).toBe(false);
      expect(playable(card).type).toBe('line');
    }
    expect(quizUsable(quiz('meaning'))).toBe(true);
  });

  it('may be a wrong word to hear, never a wrong meaning', () => {
    const hear = quiz('hear');
    const meaning = quiz('meaning');
    const spoil = (c: QuizCard): QuizCard => ({ ...c, choices: [doubtful(c.choices[0]), c.choices[1], c.choices[2]] });
    expect(quizUsable(spoil(hear))).toBe(true);
    expect(quizUsable(spoil(meaning))).toBe(false);
    expect(isRightChoice(spoil(hear), spoil(hear).choices[0])).toBe(false);
  });
});
