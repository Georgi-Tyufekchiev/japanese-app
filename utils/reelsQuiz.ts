import { meetIds, shortGloss, type FeedCard, type Knowledge, type LearnEntry, type LineCard, type QuizCard, type SongPiece } from './reelsFeed';

/**
 * The state behind the quiz and Remember cards of the lyric reels (docs/songs.md 11): which choice was picked, how a
 * choice looks after the answer, the pip a right answer earns, and a quiz that cannot be played as a quiz. The screen
 * carries the results out (haptics, pips, the next card).
 */

/** What the learner did on one card. */
export interface CardUi {
  /** The quiz choice picked (an index into `choices`), or null. */
  picked: number | null;
  result: 'right' | 'wrong' | null;
  /** A Remember card: the meaning is shown. */
  revealed: boolean;
}

export const FRESH_UI: CardUi = { picked: null, result: null, revealed: false };

/** Is `piece` the quiz's (or Remember's) word? The same piece, or the same word id. */
export function isAnswerPiece(piece: SongPiece, answer: SongPiece): boolean {
  return piece === answer || (piece.wordId != null && answer.wordId != null && piece.wordId === answer.wordId);
}

/** Is this choice the answer? */
export const isRightChoice = (card: QuizCard, choice: SongPiece): boolean => isAnswerPiece(choice, card.answerPiece);

/** What a choice looks like: plain before the answer; after it the right one, the picked wrong one, the rest dim. */
export type ChoiceState = 'idle' | 'right' | 'wrong' | 'dim';

export function choiceState(card: QuizCard, ui: CardUi, index: number): ChoiceState {
  if (ui.result === null) return 'idle';
  if (isRightChoice(card, card.choices[index])) return 'right';
  return ui.picked === index ? 'wrong' : 'dim';
}

/**
 * The learner picks choice `index`. null when nothing happens: the card is answered already (one answer, no second
 * try) or there is no such choice.
 */
export function answerQuiz(card: QuizCard, ui: CardUi, index: number): { ui: CardUi; right: boolean } | null {
  if (ui.result !== null || !Number.isInteger(index) || index < 0 || index >= card.choices.length) return null;
  const right = isRightChoice(card, card.choices[index]);
  return { ui: { ...ui, picked: index, result: right ? 'right' : 'wrong' }, right };
}

/** The Remember card with its meaning shown. */
export const revealMeaning = (ui: CardUi): CardUi => (ui.revealed ? ui : { ...ui, revealed: true });

/**
 * The saved word a right answer gives a pip (none for a wrong one, a word not saved, a word saved on this very card, or
 * one that already got its pip from this card). Same rules as a clip played to its end, so a card never gives two.
 */
export function quizMeets(card: FeedCard, ui: CardUi, knowledge: Knowledge, opts: { skip?: ReadonlySet<number>; done?: ReadonlySet<number> }): number[] {
  return meetIds(card, knowledge, { kind: 'quiz', right: ui.result === 'right', skip: opts.skip, done: opts.done });
}

/** The key that tells two choices apart: the word for "which word", the short gloss for "what does it mean". */
const choiceKey = (card: QuizCard, p: SongPiece): string => (card.kind === 'hear' ? p.surface : shortGloss(p.gloss).toLowerCase());

/** A quiz needs exactly three distinct choices, one of them the answer. */
export function quizUsable(card: QuizCard): boolean {
  if (card.choices.length !== 3) return false;
  if (new Set(card.choices.map((c) => choiceKey(card, c))).size !== 3) return false;
  if (card.kind === 'meaning' && card.choices.some((c) => !shortGloss(c.gloss))) return false;
  return card.choices.filter((c) => isRightChoice(card, c)).length === 1;
}

/** A quiz that cannot be played as one comes as the plain line instead. */
export function playable(card: FeedCard): FeedCard {
  if (card.type !== 'quiz' || quizUsable(card)) return card;
  const line: LineCard = { type: 'line', slug: card.slug, line: card.line, key: card.key };
  return line;
}

/** The line card that shows a saved word's line (the Words sheet's play button). */
export function lineCardOf(entry: LearnEntry): LineCard {
  return { type: 'line', slug: entry.slug, line: entry.line, key: entry.key, why: 'saved' };
}

/** What VoiceOver reads for a quiz line: the answer is "blank" until the quiz is answered (hearing quiz). */
export function spokenQuizLine(card: QuizCard, answered: boolean): string {
  if (card.kind !== 'hear' || answered) return card.line.text;
  const pieces = card.line.pieces;
  return pieces.length === 0 ? card.line.text : pieces.map((p) => (isAnswerPiece(p, card.answerPiece) ? 'blank' : p.surface)).join(' ');
}

/** The title of a quiz card. */
export const quizTitle = (card: QuizCard): string => (card.kind === 'meaning' ? 'What does this mean?' : 'Which word did you hear?');
