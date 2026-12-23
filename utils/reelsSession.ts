import { playable, quizUsable, type QuestionCard } from './reelsQuiz';
import { createState, glossChoices, glossPieces, nextCards, shuffle, type FeedCard, type FeedState, type Knowledge, type Reach, type SongsInput } from './reelsFeed';
import { LAST_KEYS, returnSlot, startQuizWords, type GroupSeen, type WordQuiz } from './reelsMemory';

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
  /** The question each plain line stands in for while the learner only listens, by the line card itself (cards move). */
  questions?: ReadonlyMap<FeedCard, FeedCard>;
}

export interface SessionInputs {
  /** Fresh before each call: a word saved meanwhile counts. */
  knowledge: Knowledge;
  /** The ids (as slugs) of the songs that have a video. */
  video: readonly string[];
  /** The songs whose video is more than the album cover; what the session started with when omitted. */
  moving?: readonly string[];
  /** Of those, the songs that may get hearing cards; all of `video` when omitted. */
  hearing?: readonly string[];
  /** wordId -> the key of the line it was saved from. */
  savedFrom: Readonly<Record<number, string>>;
  /** The last 20 group keys of the previous session (`lastKeysOf`), oldest first: they stay away at the start. */
  lastKeys?: readonly string[];
  /** When each group was last shown (device-local, reelsMemory): never-shown groups come before long-ago ones. */
  groupSeen?: GroupSeen;
  /** The last quiz result per word: a quiz blanks the word that needs it; words last missed open the quiz slots. */
  wordQuiz?: WordQuiz;
  /** What the learner can reach; what the session started with when omitted. */
  reach?: Reach;
}

export function startSession(songs: SongsInput, inputs: SessionInputs, seed: number): FeedSession {
  const state = createState(songs, inputs.knowledge, {
    seed: seed >>> 0 || 1,
    count: 30,
    video: inputs.video,
    moving: inputs.moving,
    hearing: inputs.hearing,
    savedFrom: inputs.savedFrom,
    // the saved word tested longest ago, in earlier sessions too, comes first
    review: Object.fromEntries([...(inputs.wordQuiz ?? [])].map(([id, r]) => [id, r.at])),
    recent: inputs.lastKeys ?? [],
    groupSeen: inputs.groupSeen,
    wordQuiz: inputs.wordQuiz,
    missedFirst: startQuizWords(inputs.wordQuiz),
    reach: inputs.reach,
  });
  return moreCards({ state, cards: [] }, inputs);
}

/** The session with another batch (or more) of cards added; unchanged when the songs have nothing more to give. */
export function moreCards(session: FeedSession, inputs: SessionInputs): FeedSession {
  let state: FeedState = {
    ...session.state,
    knowledge: inputs.knowledge,
    video: inputs.video,
    moving: inputs.moving ?? session.state.moving,
    hearing: inputs.hearing,
    savedFrom: inputs.savedFrom,
    groupSeen: inputs.groupSeen ?? session.state.groupSeen,
    wordQuiz: inputs.wordQuiz ?? session.state.wordQuiz,
  };
  const added: FeedCard[] = [];
  for (let round = 0; round < MAX_ROUNDS && added.length < MIN_BATCH; round++) {
    const next = nextCards(state);
    state = next.state;
    if (next.cards.length === 0) break;
    added.push(...next.cards.map(playable));
  }
  return { ...session, state, cards: [...session.cards, ...added] };
}

/** The plain line of a question's line: same key, so the list and the feed's memory see the same place. */
const plainLine = (card: FeedCard): FeedCard => ({ type: 'line', slug: card.slug, line: card.line, key: card.key });

/** A hearing question asked as a meaning question on the same word; the plain line when no valid choices can be made. */
function withoutSound(card: QuestionCard, songs: SongsInput, rand: () => number): FeedCard {
  const song = Object.values(songs).find((s) => s?.slug === card.slug);
  const choices = song ? glossChoices(card.answerPiece, glossPieces(song), rand) : null;
  if (choices) {
    const meaning: QuestionCard = { ...card, kind: 'meaning', choices };
    if (quizUsable(meaning)) return meaning;
  }
  return plainLine(card);
}

/**
 * The session without the hearing cards of the songs in `unsure`, from the card at `from` on: each is replaced in its place
 * (same length, same key), except the ones already answered. Unchanged (the same object) when there is none to replace.
 */
export function replaceHearing(
  session: FeedSession,
  from: number,
  unsure: ReadonlySet<string>,
  answered: (card: FeedCard) => boolean,
  rand: () => number,
): FeedSession {
  let changed = false;
  const cards = session.cards.map((card, n) => {
    if (n < from || card.type === 'line' || card.kind !== 'hear' || !unsure.has(card.slug) || answered(card)) return card;
    changed = true;
    return withoutSound(card, session.state.songs, rand);
  });
  return changed ? { ...session, cards } : session;
}

/**
 * Listening only: every question from the card at `from` on is replaced in its place by its plain line, except the ones
 * already answered and open. Unchanged (the same object) when there is none to replace.
 */
export function withoutQuestions(session: FeedSession, from: number, answered: (card: FeedCard) => boolean): FeedSession {
  const questions = new Map(session.questions);
  let changed = false;
  const cards = session.cards.map((card, n) => {
    if (n < from || card.type === 'line' || answered(card)) return card;
    const line = plainLine(card);
    questions.set(line, card);
    changed = true;
    return line;
  });
  return changed ? { ...session, cards, questions } : session;
}

/** Questions again: every card after `after` that stands in for a question is that question (the same object). */
export function withQuestions(session: FeedSession, after: number): FeedSession {
  let changed = false;
  const cards = session.cards.map((card, n) => {
    const question = n > after ? session.questions?.get(card) : undefined;
    if (!question) return card;
    changed = true;
    return question;
  });
  return changed ? { ...session, cards } : session;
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

/**
 * A missed quiz or Remember card comes back (docs/songs.md 13.1): a fresh copy of the same question (same line, same
 * answer, the choices in a new order) is put 5 to 8 cards after `at`, the index of the card that was missed. A card
 * that is not a question gives the session back unchanged.
 */
export function scheduleReturn(session: FeedSession, at: number, card: FeedCard, rand: () => number): FeedSession {
  if (card.type === 'line' || !quizUsable(card)) return session;
  const again: FeedCard = { ...card, choices: shuffle(card.choices, rand) };
  return withCardAt(session, returnSlot(at, rand), again);
}

/** The session knowing a word's quiz result: the next quiz of a line with it asks the word by need. */
export function recordQuizResult(session: FeedSession, wordId: number, right: boolean, at: number): FeedSession {
  const wordQuiz = new Map(session.state.wordQuiz);
  wordQuiz.set(wordId, { result: right ? 'right' : 'wrong', at });
  return { ...session, state: { ...session.state, wordQuiz } };
}

/** The session knowing groups were shown at `at` (ms). */
export function markShown(session: FeedSession, keys: readonly string[], at: number): FeedSession {
  const groupSeen = new Map(session.state.groupSeen);
  for (const key of keys) groupSeen.set(key, at);
  return { ...session, state: { ...session.state, groupSeen } };
}

/**
 * The last 20 distinct group keys shown, oldest first, up to and with the card at index `upTo` (the last one the
 * learner reached): what to save at the end of a session for the next one's start.
 */
export function lastKeysOf(cards: readonly FeedCard[], upTo: number): string[] {
  const out: string[] = [];
  for (let i = Math.min(upTo, cards.length - 1); i >= 0 && out.length < LAST_KEYS; i--) {
    if (!out.includes(cards[i].key)) out.push(cards[i].key);
  }
  return out.reverse();
}
