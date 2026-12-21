import { createState, nextCards, type FeedState, type Knowledge, type LineCard, type SongsInput } from './reelsFeed';
import { lineCards } from './reelsView';

/**
 * The endless list of cards the reels pager shows. `buildFeed` makes batches of every card type; R5 shows the line
 * cards only (quiz and Remember cards come with R6), so a batch is filtered and more are asked for until enough lines
 * are there. The feed state is kept between batches, so the same line does not come back soon.
 */

/** A batch that gives at least this many line cards is enough. */
export const MIN_BATCH = 12;
/** Batches asked for in one go at most (a feed of few lines gives few cards per batch). */
const MAX_ROUNDS = 4;
/** More cards are made when the learner is this close to the last one. */
export const PREFETCH = 6;

export interface FeedSession {
  state: FeedState;
  cards: LineCard[];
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

/** The session with another batch (or more) of line cards added; unchanged when the songs have nothing more to give. */
export function moreCards(session: FeedSession, inputs: SessionInputs): FeedSession {
  let state: FeedState = { ...session.state, knowledge: inputs.knowledge, video: inputs.video, savedFrom: inputs.savedFrom };
  const added: LineCard[] = [];
  for (let round = 0; round < MAX_ROUNDS && added.length < MIN_BATCH; round++) {
    const next = nextCards(state);
    state = next.state;
    if (next.cards.length === 0) break;
    added.push(...lineCards(next.cards));
  }
  return { state, cards: [...session.cards, ...added] };
}

/** Is the learner near enough to the end of the list that more cards should be made? */
export function needsMore(index: number, count: number): boolean {
  return count - index <= PREFETCH;
}
