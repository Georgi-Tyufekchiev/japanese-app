import { meetIds, shortGloss, type FeedCard, type Knowledge, type LearnEntry, type LineCard, type QuizCard, type RememberCard, type SongPiece } from './reelsFeed';

/**
 * The state behind the quiz and Remember cards of the lyric reels (docs/songs.md 11, 13): the picks (a wrong one is
 * dim and the answer is shown, then a second try), when the card opens as a line, the pip a right first answer earns,
 * and a quiz that cannot be played as a quiz. The screen
 * carries the results out (haptics, pips, the next card).
 */

/** A card that asks a question: a quiz, or a saved word's Remember card (the same question, docs/songs.md 13.3). */
export type QuestionCard = QuizCard | RememberCard;

/** What the learner did on one card. */
export interface CardUi {
  /** The last choice picked (an index into `choices`), or null. */
  picked: number | null;
  /** How the FIRST pick went (it decides the pip and the return); null before any pick. A right retry does not change it. */
  result: 'right' | 'wrong' | null;
  /** Picks made so far. */
  tries: number;
  /** The wrong choices picked, in order: they stay dim and cannot be picked again. */
  wrongPicks: number[];
  /** The right choice was picked (first time or on a retry): the card is a full line card now. */
  open: boolean;
}

export const FRESH_UI: CardUi = { picked: null, result: null, tries: 0, wrongPicks: [], open: false };

/** Is `piece` the quiz's (or Remember's) word? The same piece, or the same word id. */
export function isAnswerPiece(piece: SongPiece, answer: SongPiece): boolean {
  return piece === answer || (piece.wordId != null && answer.wordId != null && piece.wordId === answer.wordId);
}

/** Is this choice the answer? */
export const isRightChoice = (card: QuestionCard, choice: SongPiece): boolean => isAnswerPiece(choice, card.answerPiece);

/** What a choice looks like: plain; a wrong pick vermilion and dim; once open the right one sage and the rest dim. */
export type ChoiceState = 'idle' | 'right' | 'wrong' | 'dim';

export function choiceState(card: QuestionCard, ui: CardUi, index: number): ChoiceState {
  if (ui.wrongPicks.includes(index)) return 'wrong';
  if (!ui.open) return 'idle';
  return isRightChoice(card, card.choices[index]) ? 'right' : 'dim';
}

/**
 * The learner picks choice `index`. null when nothing happens: the card is open already, the choice was picked wrong
 * before, or there is no such choice. `first` is true for the first pick of the card (the one that counts).
 */
export function answerQuiz(card: QuestionCard, ui: CardUi, index: number): { ui: CardUi; right: boolean; first: boolean } | null {
  if (ui.open || !Number.isInteger(index) || index < 0 || index >= card.choices.length || ui.wrongPicks.includes(index)) return null;
  const right = isRightChoice(card, card.choices[index]);
  const first = ui.tries === 0;
  return {
    ui: {
      picked: index,
      tries: ui.tries + 1,
      result: first ? (right ? 'right' : 'wrong') : ui.result,
      wrongPicks: right ? ui.wrongPicks : [...ui.wrongPicks, index],
      open: right,
    },
    right,
    first,
  };
}

/** A wrong pick was made and the card is not open yet: the answer is shown (the word lit, or its meaning). */
export const showsAnswer = (ui: CardUi): boolean => !ui.open && ui.wrongPicks.length > 0;

/** What the opened card tells, in a word: "right" (first try) or "again" (it comes back soon). null while unanswered. */
export function resultTag(ui: CardUi): 'right' | 'again' | null {
  if (!ui.open) return null;
  return ui.result === 'right' ? 'right' : 'again';
}

/**
 * The saved word a right FIRST answer gives a pip (none for a wrong first answer, a right retry, a word not saved, a word
 * saved on this very card, or one that already got its pip from this card), so a card never gives two.
 */
export function quizMeets(card: FeedCard, ui: CardUi, knowledge: Knowledge, opts: { skip?: ReadonlySet<number>; done?: ReadonlySet<number> }): number[] {
  return meetIds(card, knowledge, { kind: 'quiz', right: ui.result === 'right', skip: opts.skip, done: opts.done });
}

/** The key that tells two choices apart: the word for "which word", the short gloss for "what does it mean". */
const choiceKey = (card: QuestionCard, p: SongPiece): string => (card.kind === 'hear' ? p.surface : shortGloss(p.gloss).toLowerCase());

/** A quiz needs exactly three distinct choices, one of them the answer. */
export function quizUsable(card: QuestionCard): boolean {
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

/** What VoiceOver reads for a quiz line: the answer is "blank" until the quiz is answered (hearing question). */
export function spokenQuizLine(card: QuestionCard, answered: boolean): string {
  if (card.kind !== 'hear' || answered) return card.line.text;
  const pieces = card.line.pieces;
  return pieces.length === 0 ? card.line.text : pieces.map((p) => (isAnswerPiece(p, card.answerPiece) ? 'blank' : p.surface)).join(' ');
}

/** The title of a quiz or Remember card. */
export const quizTitle = (card: QuestionCard): string => (card.kind === 'meaning' ? 'What does this mean?' : 'Which word did you hear?');
