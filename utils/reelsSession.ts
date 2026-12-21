import { playable } from './reelsQuiz';
import { createState, nextCards, type FeedCard, type FeedState, type Knowledge, type SongsInput } from './reelsFeed';

/**
 * The endless list of cards the reels pager shows. `buildFeed` makes batches of every card type (line, quiz, Remember,
 * in the order it gives them), and more are asked for until enough cards are there. The feed state is kept between
 * batches, so the same line does not come back soon.
 */

/** A batch that gives at least this many cards is enough. */
export const MIN_BATCH = 12;
/** Batches asked for in one go at most (a feed of few lines gives few cards per batch). */
const MAX_ROUNDS = 4;
/** More cards are made when the learner is this close to the last one. */
export const PREFETCH = 6;

export interface FeedSession {
  state: FeedState;
  cards: FeedCard[];
}

export interface SessionInputs {
  /** Fresh before each call: a word saved meanwhile counts. */
  knowledge: Knowledge;
  /** The ids (as slugs) of the songs that have a video. */
  video: readonly string[];
  /** wordId -> the key of the line it was saved from. */
  savedFrom: Readonly<Record<number, string>>;
}

export function startSession(songs: SongsInput, inputs: SessionInputs, seed: number): FeedSession {
  const state = createState(songs, inputs.knowledge, { seed: seed >>> 0 || 1, count: 30, video: inputs.video, savedFrom: inputs.savedFrom, review: {} });
  return moreCards({ state, cards: [] }, inputs);
}

/** The session with another batch (or more) of cards added; unchanged when the songs have nothing more to give. */
export function moreCards(session: FeedSession, inputs: SessionInputs): FeedSession {
  let state: FeedState = { ...session.state, knowledge: inputs.knowledge, video: inputs.video, savedFrom: inputs.savedFrom };
  const added: FeedCard[] = [];
  for (let round = 0; round < MAX_ROUNDS && added.length < MIN_BATCH; round++) {
    const next = nextCards(state);
    state = next.state;
    if (next.cards.length === 0) break;
    added.push(...next.cards.map(playable));
  }
  return { state, cards: [...session.cards, ...added] };
}

/** Is the learner near enough to the end of the list that more cards should be made? */
export function needsMore(index: number, count: number): boolean {
  return count - index <= PREFETCH;
}

/** The cards with `card` put at `at` (the others move on by one). */
export function insertCard<T>(cards: readonly T[], at: number, card: T): T[] {
  const place = Math.max(0, Math.min(cards.length, at));
  return [...cards.slice(0, place), card, ...cards.slice(place)];
}

/** The session with a card inserted (the feed keeps going from where it was). */
export function withCardAt(session: FeedSession, at: number, card: FeedCard): FeedSession {
  return { ...session, cards: insertCard(session.cards, at, card) };
}

/** The session knowing the word was reviewed at `at`: Remember cards then pick the word reviewed longest ago. */
export function markReviewed(session: FeedSession, wordId: number, at: number): FeedSession {
  return { ...session, state: { ...session.state, review: { ...session.state.review, [wordId]: at } } };
}

/** Where a word that was "Not yet" comes back: this many cards after the one it was on. */
export const NOT_YET_AFTER = 5;
