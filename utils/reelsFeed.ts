import type { GrammarKind } from './grammar';
import { getPattern } from './grammarPatterns';
import { dueAgain, dueAsk, lineCost, LOOP_SIZE, loopKey, seenOn, type LoopWord, type WordCost } from './reelsLoop';
import { quizWordByNeed, rankGroups, type GroupSeen, type WordQuiz } from './reelsMemory';
import type { SongLine } from './songLines';
import { stems } from './fittingGloss';

/**
 * The pure logic of the lyric reels (docs/songs.md 11.3): the order of the cards, the clips and their timing, the
 * quizzes, Remember cards and the pips a saved word earns. A port of `prototypes/songs/b-feed.js` and the parts of
 * `unlock.js` and `player.js` it uses. Seeded and deterministic: the same inputs give the same feed (never
 * `Math.random`). State the prototype kept in localStorage is plain inputs and outputs here.
 *
 * Card memory (docs/songs.md 13.1, `reelsMemory.ts`): `groupSeen` puts never-shown groups before long-ago ones inside
 * each rank tier; `wordQuiz` makes a quiz blank the word that needs it; `missedFirst` opens the quiz slots with missed
 * words; a Remember card is a test with three choices. Nothing is used up: a group only stays away for `GAP` cards.
 *
 * Cards: a `line`; a `quiz` ("Which word did you hear?" needs a video; "What does this mean?" needs none); a
 * `remember` card for a saved word. Order: lines with 1-2 new words first (repeats / choruses first), then lines with
 * 3+ new words, an all-known line every 6th card, every 3rd a line with a saved word, every 5th a quiz (hear and
 * meaning alternate; only words seen before), every 7th a Remember card once 3 or more words are saved. Lines with no Japanese word piece
 * never come. Songs with a video are favoured 3:1 when some of the songs have none.
 *
 * Loops (docs/songs.md 13.5, `reelsLoop.ts`): a new word is met (`LineCard.meet`), seen again in another line, then asked.
 */

// ---- types ----

export type PieceKind = 'word' | 'grammar' | 'unknown' | 'punct';
export type WordKnowledge = 'new' | 'learning' | 'known';

export interface FuriganaPart {
  text: string;
  reading: string | null;
}

/** One piece of a broken-down line. */
export interface SongPiece {
  surface: string;
  reading: string | null;
  kind: PieceKind;
  wordId: number | null;
  gloss: string | null;
  furigana: FuriganaPart[];
  /** A conjugated word: its dictionary form (with furigana) and the form's name ("て-form"). */
  base?: FuriganaPart[];
  form?: string;
  /** A verb or adjective: the grammar after it is its ending. */
  predicate?: true;
  /** A verb that is done to something (開ける, not 開く). */
  done?: true;
  /** An adverb: no noun that a verb before it could describe. */
  adverb?: true;
  /** The words around it say which meaning it has: the translation need not be asked. */
  settled?: true;
  /** The line does not say which word (or which of its meanings) this is: shown, never asked, counted or saved in bulk. */
  uncertain?: true;
  /** The words it may be, the likeliest first (only with `uncertain`, when they are different dictionary words). */
  options?: WordOption[];
  /** A grammar piece's kind in the grammar table. */
  grammarKind?: GrammarKind;
  /** The ids of the grammar patterns found at this piece. */
  patterns?: string[];
  /** A set phrase begins here (手に入れる): how many pieces it takes, its dictionary form and its own meaning. */
  phrase?: { size: number; base: FuriganaPart[]; gloss: string; form?: string };
}

/** One dictionary word a doubtful piece may be. */
export interface WordOption {
  wordId: number;
  reading: string | null;
  gloss: string;
  base: FuriganaPart[];
  furigana: FuriganaPart[];
}

/** A song line with its pieces (empty for a line without Japanese). */
export interface FeedLine extends SongLine {
  pieces: readonly SongPiece[];
  /** A phrase made of several of the song's lines (`utils/reelsPhrases.ts`): the `i` of the last one. */
  until?: number;
  /** The lines of such a phrase: how many of `pieces` each has, and how long it is sung (null without times). */
  parts?: readonly { pieces: number; ms: number | null }[];
  /** Not good enough for a card (cut off, mostly English): only a saved word brings it, when it is in no better line. */
  weak?: true;
  /** The song has a human translation, but not of this line: it comes after the ones that have theirs. */
  bare?: true;
}

/** `slug` is any id that is unique among the loaded songs (the app uses the song's id). */
export interface FeedSong {
  slug: string;
  lines: readonly FeedLine[];
}

/** What the learner knows of a word: a function, or a map (a word it has no entry for is 'new'). */
export type Knowledge = ((wordId: number) => WordKnowledge | undefined) | ReadonlyMap<number, WordKnowledge>;

export type SongsInput = readonly (FeedSong | null | undefined)[] | Readonly<Record<string, FeedSong | null | undefined>>;

export interface LineCard {
  type: 'line';
  slug: string;
  line: FeedLine;
  key: string;
  why?: 'saved';
  /** The new word this card is for: shown with its meaning, seen again and then asked (`utils/reelsLoop.ts`). */
  meet?: SongPiece;
}
export interface QuizCard {
  type: 'quiz';
  kind: 'hear' | 'meaning';
  slug: string;
  line: FeedLine;
  answerPiece: SongPiece;
  choices: SongPiece[];
  key: string;
}
/** A saved word's card is a test (docs/songs.md 13.3): hear (the song has a video) or meaning, three choices. */
export interface RememberCard {
  type: 'remember';
  kind: 'hear' | 'meaning';
  slug: string;
  line: FeedLine;
  answerPiece: SongPiece;
  choices: SongPiece[];
  key: string;
}
export type FeedCard = LineCard | QuizCard | RememberCard;

/** A line group's key: `${slug}:${firstIndex}`. */
export type LineKey = string;

// ---- constants ----

export const GAP = 20; // a group does not come back within this many cards
export const SMALL_GAP = 8; // a known / quiz card may come back after this many, when its pool is small
export const QUIZ_EVERY = 5;
export const KNOWN_EVERY = 6; // the known line comes at n % 6 === 4: 4, 10, 16 ...
export const SAVED_EVERY = 3;
export const REMEMBER_EVERY = 7;
export const REMEMBER_MIN = 3; // saved words needed before Remember cards come
export const MEETS_MAX = 3;
const PREFER_RATIO = 3; // cards of songs with a video per card of a song without
const MOVING_EVERY = 3; // with `moving`: one card in this many is of a song with a moving video
const LOOK_AHEAD = 6; // how far down the ranking a line of another song is looked for
const BARE_COST = 5; // a line without its translation comes after every line that has one
const OLD_EVERY = 3; // one quiz slot in this many asks a word of an earlier session again
const CARRIED = 3; // the words a session takes over from the one before
const LOST_AFTER = 30; // a word that found no question in this many cards leaves its loop
const FEW_NEW = 2; // a line with at most this many new words is a "few new" line

// ---- seeded randomness ----

/** mulberry32: a small seeded PRNG; returns a function giving floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

// ---- the unlock rules the feed uses (prototypes/songs/unlock.js) ----

/** 'clear' (not a word with an id, or known) | 'learning' | 'barred' (a word with an id the learner has not met). */
export type PieceState = 'clear' | 'learning' | 'barred';

export function knowledgeOf(knowledge: Knowledge, wordId: number): WordKnowledge {
  const k = typeof knowledge === 'function' ? knowledge(wordId) : knowledge.get(wordId);
  return k === 'known' || k === 'learning' ? k : 'new';
}

/** Only a word piece with an id can be "new": grammar, punctuation and unknown pieces never block a line. */
export function isBarrable(piece: SongPiece | null | undefined): boolean {
  return !!piece && piece.kind === 'word' && piece.wordId != null;
}

export function pieceState(piece: SongPiece, knowledge: Knowledge): PieceState {
  if (!isBarrable(piece)) return 'clear';
  const k = knowledgeOf(knowledge, piece.wordId as number);
  if (k === 'known') return 'clear';
  return k === 'learning' ? 'learning' : 'barred';
}

export type LineStateName = 'plain' | 'open' | 'near' | 'locked';

/**
 * near = one distinct new word (learning it opens the line), locked = two or more, open = none, plain = not
 * Japanese. `barred` and `learning` are piece indexes.
 */
export function lineState(line: FeedLine, knowledge: Knowledge): { state: LineStateName; barred: number[]; learning: number[] } {
  const barred: number[] = [];
  const learning: number[] = [];
  if (!line.jp) return { state: 'plain', barred, learning };
  const distinct = new Set<number>();
  line.pieces.forEach((piece, n) => {
    const s = pieceState(piece, knowledge);
    if (s === 'barred') {
      barred.push(n);
      distinct.add(piece.wordId as number);
    } else if (s === 'learning') learning.push(n);
  });
  return { state: distinct.size === 0 ? 'open' : distinct.size === 1 ? 'near' : 'locked', barred, learning };
}

export interface LineGroup {
  firstIndex: number;
  indexes: number[];
  repeat: number;
}

/** Groups of identical lines, ordered by firstIndex; the group's `repeat` is read from its first line. */
export function groupLines(song: FeedSong): LineGroup[] {
  const byFirst = new Map<number, LineGroup>();
  const order: LineGroup[] = [];
  song.lines.forEach((line, n) => {
    const idx = typeof line.i === 'number' ? line.i : n;
    const first = typeof line.firstIndex === 'number' ? line.firstIndex : idx;
    let g = byFirst.get(first);
    if (!g) {
      g = { firstIndex: first, indexes: [], repeat: 1 };
      byFirst.set(first, g);
      order.push(g);
    }
    g.indexes.push(idx);
    if (idx === first && typeof line.repeat === 'number' && line.repeat > 0) g.repeat = line.repeat;
  });
  return order.sort((a, b) => a.firstIndex - b.firstIndex);
}

// ---- timing: the clip a line plays and the song's offset (prototypes/songs/player.js) ----

/** Times here are ms; a line's `tMs` is its place in the song (the lyric clock), the video clock is that plus the offset. */
export interface Span {
  startMs: number;
  endMs: number;
}
export interface TimedLine {
  tMs: number | null;
}

/** A line with no timing after it lasts this long. */
const LAST_LINE_MS = 6000;
const OFFSET_STEP_MS = 100;
/** A video this much longer or shorter than the song has unsure timing (`timingUnsure`); longer, it is also shifted. */
export const AUTO_OFFSET_MIN_MS = 1500;
const AUTO_OFFSET_MAX_MS = 15_000;

/** The lyric clock at a video time, and back. */
export const lyricTimeMs = (videoMs: number, offsetMs = 0): number => videoMs - offsetMs;
export const videoTimeMs = (lyricMs: number, offsetMs = 0): number => lyricMs + offsetMs;

/** The offset as the learner sets it: whole tenths of a second. */
export const roundOffsetMs = (ms: number): number => (Number.isFinite(ms) ? Math.round(ms / OFFSET_STEP_MS) * OFFSET_STEP_MS : 0);

const timed = (line: TimedLine | undefined): line is { tMs: number } => !!line && line.tMs != null && Number.isFinite(line.tMs);

/** The last line that has started at `lyricMs` (the last of equal times; lines without a time never), or -1. */
export function lineAt(lines: readonly TimedLine[], lyricMs: number): number {
  let found = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (timed(line) && line.tMs <= lyricMs) found = i;
  }
  return found;
}

/**
 * From the line's time to the next later one (6 s for the last line); null for a line without a time. With `until` the
 * span of the lines from `i` to that one.
 */
export function lineSpan(lines: readonly TimedLine[], i: number, until = i): Span | null {
  const line = lines[i];
  if (!timed(line)) return null;
  if (until > i) {
    const last = lineSpan(lines, until);
    if (last && last.endMs > line.tMs) return { startMs: line.tMs, endMs: last.endMs };
  }
  const startMs = line.tMs;
  let endMs = startMs + LAST_LINE_MS;
  for (let j = i + 1; j < lines.length; j++) {
    const next = lines[j];
    if (timed(next) && next.tMs > startMs) {
      endMs = next.tMs;
      break;
    }
  }
  return { startMs, endMs };
}

/** A clip starts this long before its line, so it is not chopped, and ends this long after it: a line ends where the next begins, and more of that one is heard as a mistake. */
export const CLIP_LEAD_MS = 600;
export const CLIP_TAIL_MS = 300;
/** A line is never sung longer than this: a longer gap to the next one is an instrumental break. */
export const CLIP_MAX_LINE_MS = 12_000;

/**
 * The clip of line `i`, for both games: the whole line with its padding, on the VIDEO clock. `offsetMs` is added here and
 * nowhere else; the clip stays inside the video (from 0, to `videoMs` when known). With no offset this is the lyric clock.
 * null for a line without a time. `until`: the last line of a phrase (`lineSpan`).
 */
export function clipSpan(lines: readonly TimedLine[], i: number, offsetMs = 0, videoMs?: number | null, until = i): Span | null {
  const line = lineSpan(lines, i, until);
  if (!line) return null;
  const lineEndMs = Math.min(line.endMs, line.startMs + CLIP_MAX_LINE_MS);
  const limit = videoMs && videoMs > 0 ? videoMs : Infinity;
  const startMs = Math.min(limit, Math.max(0, line.startMs + offsetMs - CLIP_LEAD_MS));
  const endMs = Math.min(limit, Math.max(startMs, lineEndMs + offsetMs + CLIP_TAIL_MS));
  return { startMs, endMs };
}

/**
 * A guess for a video with no stored offset: a music video longer than the song by its intro. The difference (to a tenth
 * of a second) when it is 1.5-15 s, else null. The length cannot say where the extra time is (an intro, or an outro and
 * credits), so only a small difference is trusted: a larger one is more likely another cut, and a wrong shift makes a clip
 * miss its line altogether.
 */
export function autoOffsetMs(videoDurationMs: number, songDurationMs: number | null | undefined): number | null {
  if (!songDurationMs || songDurationMs <= 0 || !(videoDurationMs > 0)) return null;
  const diff = videoDurationMs - songDurationMs;
  return diff >= AUTO_OFFSET_MIN_MS && diff <= AUTO_OFFSET_MAX_MS ? roundOffsetMs(diff) : null;
}

// ---- glosses and quiz choices ----

/** The first part of a gloss: up to the first ; , or ( . */
export function shortGloss(gloss: string | null | undefined): string {
  return String(gloss ?? '')
    .split(/[;,(]/)[0]
    .trim();
}
const glossKey = (p: SongPiece | null | undefined): string => shortGloss(p?.gloss).toLowerCase();

function songArray(songs: SongsInput | null | undefined): FeedSong[] {
  if (!songs) return [];
  if (Array.isArray(songs)) return (songs as readonly (FeedSong | null | undefined)[]).filter((s): s is FeedSong => !!s);
  const record = songs as Readonly<Record<string, FeedSong | null | undefined>>;
  return Object.keys(record)
    .sort()
    .map((k) => record[k])
    .filter((s): s is FeedSong => !!s);
}

const keyOf = (slug: string, firstIndex: number): LineKey => `${slug}:${firstIndex}`;

/** Does the line have a Japanese word piece? Lines without one are never cards. */
const hasWord = (line: FeedLine): boolean => line.pieces.some((p) => p.kind === 'word');

/** A word with the meaning it has in its line. */
const keyOfPiece = (p: SongPiece): string => loopKey(p.wordId as number, glossKey(p));
// a doubtful word makes no key, so it is never taken for the clear one
const wordKeys = (line: FeedLine): Set<string> => new Set(line.pieces.filter((p) => p.kind === 'word' && p.wordId != null && !p.uncertain).map(keyOfPiece));

/** The number of distinct new words of a line. */
export function newCount(line: FeedLine, knowledge: Knowledge): number {
  const seen = new Set<number>();
  for (const p of line.pieces) {
    if (pieceState(p, knowledge) === 'barred') seen.add(p.wordId as number);
  }
  return seen.size;
}

/**
 * The words of a line a quiz may blank: each distinct new word, then each distinct word being learned, in line order
 * (the first is the line's default blank). The word the quiz really blanks is chosen by need (`quizWordByNeed`).
 */
function quizzableWords(line: FeedLine, knowledge: Knowledge): SongPiece[] {
  const seen = new Set<number>();
  const barred: SongPiece[] = [];
  const learning: SongPiece[] = [];
  for (const p of line.pieces) {
    const s = pieceState(p, knowledge);
    if (p.uncertain || s === 'clear' || seen.has(p.wordId as number)) continue;
    seen.add(p.wordId as number);
    (s === 'barred' ? barred : learning).push(p);
  }
  return [...barred, ...learning];
}

/** Every distinct word piece of the song's Japanese lines (one per wordId). */
function songWords(song: FeedSong): SongPiece[] {
  const seen = new Set<number>();
  const out: SongPiece[] = [];
  for (const line of song.lines) {
    if (!line.jp) continue;
    for (const p of line.pieces) {
      if (p.kind !== 'word' || p.wordId == null || !p.surface || seen.has(p.wordId)) continue;
      seen.add(p.wordId);
      out.push(p);
    }
  }
  return out;
}

/** Forms that leave the word's meaning as the dictionary has it: 光って, 光った, 光っている, 静かな. */
const SAME_MEANING = /^(?:て-form|Past|ます-stem|Polite|Polite past|てる: |ている: |な: |に: |で: |だ: |Adverb|てく: |ていく: |てくる: |ながら: |たり: )/;
/** "look!", "things like …", "-like": a call or half a phrase, nothing to choose between. */
const NO_ANSWER = /[!?…]|\.\.\.|^-|-$/;

/**
 * Can "What does this mean?" be asked of this piece? Its gloss is the dictionary form's, so 止まらない "to stop" must not be:
 * the answer called right would be the opposite. Such a word is learned from its line and its panel, which name the form.
 */
export function asksMeaning(piece: SongPiece): boolean {
  if (piece.uncertain || !piece.gloss || NO_ANSWER.test(shortGloss(piece.gloss)) || piece.gloss.startsWith('...')) return false;
  if (piece.kind === 'word' && [...piece.surface].length < 2 && /^[ぁ-ゖァ-ヺ]$/.test(piece.surface)) return false;
  return (piece.form ?? '').split(' · ').every((step) => step === '' || SAME_MEANING.test(step));
}

const isTo = (p: SongPiece): boolean => (p.gloss ?? '').startsWith('to ');

/** The song's pieces that carry a gloss (words and grammar), one per distinct short gloss, in line order. */
export function glossPieces(song: FeedSong): SongPiece[] {
  const seen = new Set<string>();
  const out: SongPiece[] = [];
  for (const line of song.lines) {
    if (!line.jp) continue;
    for (const p of line.pieces) {
      // before the dedupe: a clear twin with the same gloss stays
      if (p.uncertain || (p.kind !== 'word' && p.kind !== 'grammar')) continue;
      const key = glossKey(p);
      if (!key || seen.has(key) || NO_ANSWER.test(key)) continue;
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

/**
 * Two wrong glosses for a meaning quiz: other pieces of the same song with another short gloss (and another wordId),
 * each gloss different from the others (with no word of the answer's own when the song has enough), same `kind` as the answer first (so
 * grammar fills in only when the song has too few other words), a verb among verbs and a noun among nouns, so the English
 * alone does not give it away. null when fewer than two exist.
 */
export function glossDistractors(answer: SongPiece, pieces: readonly SongPiece[], rand: () => number): SongPiece[] | null {
  const taken = new Set<string>([glossKey(answer)]);
  const pool = shuffle(
    pieces.filter((p) => glossKey(p) && (answer.wordId == null || p.wordId == null || p.wordId !== answer.wordId)),
    rand,
  );
  const own = new Set(stems(answer.gloss ?? ''));
  // 言葉 "word; phrase" beside 言葉 "language; phrase" would be two right answers
  const near = (p: SongPiece): boolean => stems(p.gloss ?? '').some((w) => own.has(w));
  const ranks = [(p: SongPiece) => p.kind === answer.kind && !near(p) && isTo(p) === isTo(answer), (p: SongPiece) => p.kind === answer.kind && !near(p), (p: SongPiece) => p.kind === answer.kind, () => true];
  const rank = (p: SongPiece): number => ranks.findIndex((fits) => fits(p));
  const ordered = [...pool].sort((a, b) => rank(a) - rank(b));
  const out: SongPiece[] = [];
  for (const p of ordered) {
    const key = glossKey(p);
    if (out.length >= 2 || taken.has(key)) continue;
    taken.add(key);
    out.push(p);
  }
  return out.length === 2 ? out : null;
}

/** Would `glossDistractors` find two? Without making them: every word of every line is asked this (it took 2 s for 74 songs). */
function hasGlossChoices(answer: SongPiece, pieces: readonly SongPiece[]): boolean {
  const taken = new Set<string>([glossKey(answer)]);
  for (const p of pieces) {
    const key = glossKey(p);
    if (!key || (answer.wordId != null && p.wordId === answer.wordId)) continue;
    taken.add(key);
    if (taken.size > 2) return true;
  }
  return false;
}

/** The answer piece and its two wrong glosses, shuffled; null when the song cannot give two distinct wrong glosses. */
export function glossChoices(answer: SongPiece | null, pieces: readonly SongPiece[], rand: () => number): SongPiece[] | null {
  if (!answer || !asksMeaning(answer)) return null;
  const wrong = glossDistractors(answer, pieces, rand);
  return wrong ? shuffle([answer, ...wrong], rand) : null;
}

/** Distractor candidates for an answer piece: other wordId, other surface, distinct surfaces. */
function distractorPool(words: readonly SongPiece[], answer: SongPiece): SongPiece[] {
  const seen = new Set<string>([answer.surface]);
  const out: SongPiece[] = [];
  for (const p of words) {
    if (p.wordId === answer.wordId || seen.has(p.surface)) continue;
    seen.add(p.surface);
    out.push(p);
  }
  return out;
}

/** The answer and two other words of the song (similar length first), shuffled. */
function makeChoices(blank: SongPiece, words: readonly SongPiece[], rand: () => number): SongPiece[] {
  const pool = shuffle(distractorPool(words, blank), rand);
  const len = blank.surface.length;
  pool.sort((a, b) => Math.abs(a.surface.length - len) - Math.abs(b.surface.length - len)); // stable: ties keep the shuffled order
  return shuffle([blank, ...pool.slice(0, 2)], rand);
}

// ---- ranking ----

interface Cand {
  slug: string;
  line: FeedLine;
  repeat: number;
  key: LineKey;
  nNew: number;
  tier: number;
  /** How far the line is from the learner (`lineCost`). */
  cost: number;
  jitter: number;
}
interface QuizCand {
  slug: string;
  line: FeedLine;
  repeat: number;
  key: LineKey;
  tier: number;
  jitter: number;
  /** The line's default blank (the first of `words`). */
  blank: SongPiece;
  /** The line's words this kind of quiz can ask (choices can be made for each); the quiz picks one by need. */
  words: SongPiece[];
}
/** A saved word seen in a line. */
export interface LearnEntry {
  wordId: number;
  piece: SongPiece;
  slug: string;
  line: FeedLine;
  key: LineKey;
}

interface Rankable {
  line: FeedLine;
  repeat: number;
  jitter: number;
}
const byBare = (a: Rankable, b: Rankable): number => Number(a.line.bare ?? false) - Number(b.line.bare ?? false);
/** How hard a line with many new words is to enjoy: its new words, a chorus line forgiven up to two (it is heard again and again). */
const effort = (c: Cand): number => c.nNew - Math.min(c.repeat - 1, 2);
const byRepeat = (a: Rankable, b: Rankable): number =>
  byBare(a, b) || (a.repeat !== b.repeat ? b.repeat - a.repeat : a.jitter - b.jitter);
const byTierRepeat = (a: QuizCand, b: QuizCand): number => (a.tier !== b.tier ? a.tier - b.tier : byRepeat(a, b));

/** The distinct words of a line that are being learned (saved). */
function learningPieces(line: FeedLine, knowledge: Knowledge): SongPiece[] {
  const seen = new Set<number>();
  const out: SongPiece[] = [];
  for (const p of line.pieces) {
    if (pieceState(p, knowledge) === 'learning' && !seen.has(p.wordId as number)) {
      seen.add(p.wordId as number);
      out.push(p);
    }
  }
  return out;
}

/** What the learner can reach: what each word costs to learn now (`wordCost`), and their lesson (null: not set). */
export interface Reach {
  costs: ReadonlyMap<number, WordCost>;
  lesson: number | null;
}

/** Has the line grammar the learner's lessons have not come to? */
function pastLesson(line: FeedLine, lesson: number | null): boolean {
  if (lesson === null) return false;
  return line.pieces.some((p) => (p.patterns ?? []).some((id) => (getPattern(id)?.mnn ?? Infinity) > lesson));
}

/** How far a line is from the learner (`lineCost`); one without its translation comes after the others. */
export function costOf(line: FeedLine, knowledge: Knowledge, reach: Reach): number {
  const words = line.pieces.filter((p) => pieceState(p, knowledge) === 'barred').map((p) => p.wordId as number);
  return lineCost(words, reach.costs, pastLesson(line, reach.lesson)) + (line.bare ? BARE_COST : 0);
}

interface Analysis {
  few: Cand[];
  many: Cand[];
  known: Cand[];
  quiz: QuizCand[];
  meaning: QuizCand[];
  saved: Cand[];
  learn: LearnEntry[];
  words: SongPiece[];
  glosses: SongPiece[];
}

/** Ranked candidate lists of one song: few (1-2 new words), many (3+), known (0), quiz-able lines, lines with a saved word. */
function analyseSong(song: FeedSong, knowledge: Knowledge, rand: () => number, reach?: Reach): Analysis {
  const byIndex = new Map<number, FeedLine>();
  song.lines.forEach((line, n) => byIndex.set(typeof line.i === 'number' ? line.i : n, line));
  const words = songWords(song);
  const glosses = glossPieces(song);
  const few: Cand[] = [];
  const many: Cand[] = [];
  const known: Cand[] = [];
  const quiz: QuizCand[] = [];
  const meaning: QuizCand[] = [];
  const saved: Cand[] = [];
  const learn: LearnEntry[] = [];
  for (const group of groupLines(song)) {
    const line = byIndex.get(group.firstIndex);
    if (!line || !line.jp || !hasWord(line)) continue;
    const nNew = newCount(line, knowledge);
    const tier = nNew === 0 ? 2 : nNew <= FEW_NEW ? 0 : 1;
    const cand: Cand = { slug: song.slug, line, repeat: group.repeat || 1, key: keyOf(song.slug, group.firstIndex), nNew, tier, cost: reach ? costOf(line, knowledge, reach) : 0, jitter: rand() };
    if (!line.weak) (tier === 0 ? few : tier === 1 ? many : known).push(cand);
    const lp = learningPieces(line, knowledge);
    if (lp.length) {
      if (!line.weak) saved.push(cand);
      // a Remember card asks: only from a place that says which word it is
      for (const p of learningPieces({ ...line, pieces: line.pieces.filter((x) => !x.uncertain) }, knowledge)) learn.push({ wordId: p.wordId as number, piece: p, slug: cand.slug, line, key: cand.key });
    }
    if (line.weak) continue;
    const asks = quizzableWords(line, knowledge);
    const qc = (ws: SongPiece[]): QuizCand => ({ slug: cand.slug, line, repeat: cand.repeat, key: cand.key, tier, jitter: cand.jitter, blank: ws[0], words: ws });
    const first = asks[0];
    const hearOk = asks.filter((p) => distractorPool(words, p).length >= 2);
    const meaningOk = asks.filter((p) => asksMeaning(p) && hasGlossChoices(p, glosses));
    if (first && hearOk.length) quiz.push(qc(hearOk));
    // a meaning quiz needs no video: the blank word and two other glosses of the song
    if (first && meaningOk.length) meaning.push(qc(meaningOk));
  }
  learn.sort((a, b) => Number(a.line.weak ?? false) - Number(b.line.weak ?? false));
  few.sort((a, b) => a.cost - b.cost || (reach ? a.nNew - b.nNew : 0) || byRepeat(a, b));
  many.sort((a, b) => a.cost - b.cost || byBare(a, b) || effort(a) - effort(b) || b.repeat - a.repeat || a.jitter - b.jitter);
  known.sort(byRepeat);
  quiz.sort(byTierRepeat);
  meaning.sort(byTierRepeat);
  saved.sort((a, b) => (a.nNew !== b.nNew ? a.nNew - b.nNew : byRepeat(a, b)));
  return { few, many, known, quiz, meaning, saved, learn, words, glosses };
}

/** Round-robin over several ranked lists: a1 b1 c1 a2 b2 ... */
function interleave<T>(lists: readonly (readonly T[])[]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let n = 0; n < longest; n++) {
    for (const l of lists) if (n < l.length) out.push(l[n]);
  }
  return out;
}

/** `interleave`, the lines nearest to the learner first over all the songs, so no song puts a hard line before another's easy one. */
function interleaveByCost(lists: readonly (readonly Cand[])[]): Cand[] {
  const costs = [...new Set(lists.flatMap((l) => l.map((c) => c.cost)))].sort((a, b) => a - b);
  return costs.flatMap((cost) => interleave(lists.map((l) => l.filter((c) => c.cost === cost))));
}

/** Reorder a ranked list so cards of the preferred songs come 3 for every 1 of the others (ranks kept inside each group). */
function weave<T extends { slug: string }>(list: readonly T[], prefer: readonly string[], yesRun = PREFER_RATIO, noRun = 1): T[] {
  if (!prefer.length) return list.slice();
  const yes: T[] = [];
  const no: T[] = [];
  for (const c of list) (prefer.includes(c.slug) ? yes : no).push(c);
  const out: T[] = [];
  let a = 0;
  let b = 0;
  while (a < yes.length || b < no.length) {
    for (let n = 0; n < yesRun && a < yes.length; n++) out.push(yes[a++]);
    for (let n = 0; n < noRun && b < no.length; n++) out.push(no[b++]);
  }
  return out;
}

/** Where the saved words are (wordId -> entries over the songs, in song and line order), and each song's words and glosses for choices. */
function learnEntries(songs: SongsInput, knowledge: Knowledge): { byId: Map<number, LearnEntry[]>; wordsOf: Map<string, SongPiece[]>; glossesOf: Map<string, SongPiece[]> } {
  const rand = mulberry32(1);
  const byId = new Map<number, LearnEntry[]>();
  const wordsOf = new Map<string, SongPiece[]>();
  const glossesOf = new Map<string, SongPiece[]>();
  for (const song of songArray(songs)) {
    const analysis = analyseSong(song, knowledge, rand);
    wordsOf.set(song.slug, analysis.words);
    glossesOf.set(song.slug, analysis.glosses);
    for (const e of analysis.learn) {
      const list = byId.get(e.wordId);
      if (list) list.push(e);
      else byId.set(e.wordId, [e]);
    }
  }
  return { byId, wordsOf, glossesOf };
}

/** Can a test (hear with a video, else meaning) with three choices be made for this saved word? Needs no randomness. */
function rememberKinds(piece: SongPiece, slug: string, hasVideo: boolean, wordsOf: ReadonlyMap<string, SongPiece[]>, glossesOf: ReadonlyMap<string, SongPiece[]>): ('hear' | 'meaning')[] {
  const kinds: ('hear' | 'meaning')[] = [];
  if (piece.uncertain) return kinds;
  if (hasVideo && distractorPool(wordsOf.get(slug) ?? [], piece).length >= 2) kinds.push('hear');
  if (asksMeaning(piece) && hasGlossChoices(piece, glossesOf.get(slug) ?? [])) kinds.push('meaning');
  return kinds;
}

/**
 * The kind and the three choices of a Remember card: hear when the song has a video, else meaning; when hear cannot be
 * made, meaning (a hearing test never comes without a video). null when no three choices can be made.
 */
function rememberChoices(
  piece: SongPiece,
  slug: string,
  hasVideo: boolean,
  wordsOf: ReadonlyMap<string, SongPiece[]>,
  glossesOf: ReadonlyMap<string, SongPiece[]>,
  rand: () => number,
): { kind: 'hear' | 'meaning'; choices: SongPiece[] } | null {
  const kind = rememberKinds(piece, slug, hasVideo, wordsOf, glossesOf)[0];
  if (!kind) return null;
  const choices = kind === 'hear' ? makeChoices(piece, wordsOf.get(slug) ?? [], rand) : glossChoices(piece, glossesOf.get(slug) ?? [], rand);
  return choices && choices.length === 3 ? { kind, choices } : null;
}

/** The best entry for a word: another line than where it was saved, and not the avoided line; else any other. */
function bestEntry(entries: readonly LearnEntry[] | undefined, savedKey: string | undefined, avoidKey: string | null | undefined): LearnEntry | null {
  const ok = (entries ?? []).filter((e) => e.key !== avoidKey);
  return ok.find((e) => e.key !== savedKey) ?? ok[0] ?? null;
}

export interface RememberOptions {
  /** wordId -> the key of the line the word was saved from. */
  savedFrom?: Readonly<Record<number, string>>;
  /** A line key to keep away from (the card just shown). */
  avoidKey?: string | null;
  /** Slugs of the songs that have a video (a hearing test needs one). */
  video?: readonly string[];
  /** Seeds the choices' order. */
  seed?: number;
}

/**
 * A Remember card for one saved word. null when the word is not saved, has no line, or no three choices can be made.
 */
export function makeRemember(songs: SongsInput, knowledge: Knowledge, wordId: number, options?: RememberOptions): RememberCard | null {
  const { byId, wordsOf, glossesOf } = learnEntries(songs, knowledge);
  const video = options?.video ?? [];
  const entries = (byId.get(wordId) ?? []).filter((x) => rememberKinds(x.piece, x.slug, video.includes(x.slug), wordsOf, glossesOf).length > 0);
  const e = bestEntry(entries, options?.savedFrom?.[wordId], options?.avoidKey);
  if (!e) return null;
  const made = rememberChoices(e.piece, e.slug, video.includes(e.slug), wordsOf, glossesOf, mulberry32(options?.seed ?? 1));
  return made ? { type: 'remember', kind: made.kind, slug: e.slug, line: e.line, answerPiece: e.piece, choices: made.choices, key: e.key } : null;
}

// ---- the feed ----

export interface FeedOptions {
  seed?: number;
  count?: number;
  /** Group keys already shown (oldest first; the last is the card just before this batch). */
  recent?: readonly string[];
  /** How many cards came before (keeps the card rhythm across batches). */
  startAt?: number;
  /** Slugs of the songs that have a video: only they get hearing quizzes, and without `moving` they are favoured 3:1 when some songs have none. */
  video?: readonly string[];
  /** Slugs of the songs whose video is more than the album cover: they get at least one card in three while they have new lines. */
  moving?: readonly string[];
  /** Of those, the songs that may get hearing cards (not the ones whose timing is unsure); all of `video` when omitted. */
  hearing?: readonly string[];
  /** wordId -> key of the line it was saved from. */
  savedFrom?: Readonly<Record<number, string>>;
  /** wordId -> when it was last reviewed (a larger number is later); the word reviewed longest ago comes first. */
  review?: Readonly<Record<number, number>>;
  /** Group key -> when it was last shown, in earlier sessions too (reelsMemory): never-shown groups come before long-ago ones. */
  groupSeen?: GroupSeen;
  /** wordId -> the last quiz result (reelsMemory): a quiz blanks the word that needs it most. */
  wordQuiz?: WordQuiz;
  /** Word ids last missed, most recent first: the first quiz slots ask them (each in a line that has it). */
  missedFirst?: readonly number[];
  /** What the learner can reach; omitted, every new word and line is as good as another. */
  reach?: Reach;
  /** The words met and not asked yet (`utils/reelsLoop.ts`); omitted at a session's start: the last ones of the session before. */
  loop?: readonly LoopWord[];
  /** The words already asked in this session: they start no new loop, and an old word's question is not one of them. */
  asked?: readonly number[];
}

function quizChoicesFor(
  kind: 'hear' | 'meaning',
  slug: string,
  piece: SongPiece,
  wordsOf: ReadonlyMap<string, SongPiece[]>,
  glossesOf: ReadonlyMap<string, SongPiece[]>,
  rand: () => number,
): SongPiece[] | null {
  const out = kind === 'hear' ? makeChoices(piece, wordsOf.get(slug) ?? [], rand) : glossChoices(piece, glossesOf.get(slug) ?? [], rand);
  return out && out.length === 3 ? out : null;
}

/** `count` cards. Pure: the same songs, knowledge and options always give the same cards. */
export function buildFeed(songs: SongsInput, knowledge: Knowledge, options?: FeedOptions): FeedCard[] {
  return feed(songs, knowledge, options).cards;
}

/** The cards, and the loops they leave open for the next batch. */
function feed(songs: SongsInput, knowledge: Knowledge, options?: FeedOptions): { cards: FeedCard[]; loop: LoopWord[]; asked: number[] } {
  const o = options ?? {};
  const seed = o.seed ?? 1;
  const count = o.count ?? 30;
  const recent = o.recent ?? [];
  const startAt = o.startAt ?? 0;
  const video = o.video ?? [];
  const savedFrom = o.savedFrom ?? {};
  const review = o.review ?? {};
  const groupSeen = o.groupSeen;
  const wordQuiz = o.wordQuiz;
  const missed = (o.missedFirst ?? []).slice();
  const rand = mulberry32(seed);

  const list = songArray(songs);
  const per = list.map((song) => analyseSong(song, knowledge, rand, o.reach));
  const wordsOf = new Map<string, SongPiece[]>();
  const glossesOf = new Map<string, SongPiece[]>();
  list.forEach((song, n) => {
    wordsOf.set(song.slug, per[n].words);
    glossesOf.set(song.slug, per[n].glosses);
  });
  const videoHere = video.filter((slug) => list.some((s) => s.slug === slug));
  const prefer = videoHere.length && videoHere.length < list.length ? videoHere : [];
  const moving = o.moving?.filter((slug) => list.some((s) => s.slug === slug));
  // Songs that already have their share of the list keep their order: the weave would only thin them out.
  const share = <T extends { slug: string }>(l: readonly T[]): T[] =>
    !moving ? weave(l, prefer) : l.filter((c) => moving.includes(c.slug)).length * MOVING_EVERY >= l.length ? l.slice() : weave(l, moving, 1, MOVING_EVERY - 1);
  // A hearing card needs a clip that surely holds the word; the video's other treatment (the 3:1 above) stays.
  const allowed = o.hearing;
  const hearingHere = allowed ? videoHere.filter((slug) => allowed.includes(slug)) : videoHere;
  // Another song opens the feed each time (its own random numbers: the ranking's stay the same).
  const mixed = shuffle(per, mulberry32(seed + 7919));
  // Each pool keeps its rank tier (few-new before many-new, known and saved apart); inside one, a group never shown
  // comes before one shown long ago (the longest ago first). With no memory the order is the plain rank order.
  const pool = <K extends 'few' | 'many' | 'known' | 'saved'>(field: K): Cand[] => rankGroups(share(interleaveByCost(mixed.map((p) => p[field]))), groupSeen);
  // a quiz list keeps its tiers too: never-shown before long-ago inside each tier
  const poolQuiz = (field: 'quiz' | 'meaning'): QuizCand[] => {
    const ranked = share(interleave(mixed.map((p) => p[field])));
    if (!groupSeen || groupSeen.size === 0) return ranked;
    return [0, 1, 2].flatMap((tier) => rankGroups(ranked.filter((c) => c.tier === tier), groupSeen));
  };
  const mainList = [...pool('few'), ...pool('many')];
  const knownList = pool('known');
  const allList = [...mainList, ...knownList];
  const savedList = pool('saved');

  // saved words: where each can be seen, songs with a video first
  const learnMap = new Map<number, LearnEntry[]>();
  const learnIds: number[] = [];
  for (const p of per) {
    for (const e of p.learn) {
      let entries = learnMap.get(e.wordId);
      if (!entries) {
        entries = [];
        learnMap.set(e.wordId, entries);
        learnIds.push(e.wordId);
      }
      entries.push(e);
    }
  }
  // Words and lines never tested come in no fixed order, else every session opens with the first song's (own numbers, as `mixed`).
  const turn = mulberry32(seed + 104729);
  learnIds.splice(0, learnIds.length, ...shuffle(learnIds, turn));
  for (const id of learnIds) {
    learnMap.set(id, shuffle(learnMap.get(id) as LearnEntry[], turn).sort((a, b) => Number(videoHere.includes(b.slug)) - Number(videoHere.includes(a.slug))));
  }
  const reviewed = new Map<number, number>();
  const quizList = poolQuiz('quiz').filter((c) => hearingHere.includes(c.slug));
  const meaningList = poolQuiz('meaning');

  // The loops (`utils/reelsLoop.ts`): the lines each word with its meaning is in, and the ones that can ask it.
  const placesOf = new Map<string, Cand[]>();
  const lineAtKey = new Map<string, FeedLine>();
  for (const c of allList) {
    lineAtKey.set(c.key, c.line);
    for (const key of wordKeys(c.line)) placesOf.set(key, [...(placesOf.get(key) ?? []), c]);
  }
  const askersOf = (l: readonly QuizCand[]): Map<string, QuizCand[]> => {
    const out = new Map<string, QuizCand[]>();
    for (const c of l) for (const w of c.words) out.set(keyOfPiece(w), [...(out.get(keyOfPiece(w)) ?? []), c]);
    return out;
  };
  const askers = { hear: askersOf(quizList), meaning: askersOf(meaningList) };
  const asked = new Set(o.asked ?? []);
  /** The words the learner has seen, in this session or an earlier one: only they are asked. */
  const met = new Set<number>();
  const meetLine = (line: FeedLine | undefined): void => line?.pieces.forEach((p) => p.kind === 'word' && p.wordId != null && !p.uncertain && met.add(p.wordId));
  for (const key of [...(groupSeen?.keys() ?? []), ...recent]) meetLine(lineAtKey.get(key));
  let loop: LoopWord[] = (o.loop ?? []).filter((w) => knowledgeOf(knowledge, w.wordId) !== 'known');
  /** The new word a line is good to meet now: the most useful one that another line has and that can be asked. */
  const meetOf = (line: FeedLine): SongPiece | null => {
    let best: SongPiece | null = null;
    const cost = (p: SongPiece): number => o.reach?.costs.get(p.wordId as number) ?? 3;
    for (const p of line.pieces) {
      if (pieceState(p, knowledge) !== 'barred' || asked.has(p.wordId as number) || loop.some((w) => w.wordId === p.wordId) || !asksMeaning(p)) continue;
      const key = keyOfPiece(p);
      if ((placesOf.get(key)?.length ?? 0) < 2 || !askers.meaning.has(key)) continue;
      if (!best || cost(p) < cost(best)) best = p;
    }
    return best;
  };
  if (!o.loop && groupSeen) {
    // The last words of the session before that were met and never asked go on from where they were.
    const latest = [...groupSeen].sort((a, b) => b[1] - a[1]).map(([key]) => key);
    for (const key of latest) {
      if (loop.length >= CARRIED) break;
      const line = lineAtKey.get(key);
      const piece = line && meetOf(line);
      if (piece && !wordQuiz?.has(piece.wordId as number)) loop.push({ wordId: piece.wordId as number, key: keyOfPiece(piece), sights: 1, last: startAt - LOST_AFTER / 2 - loop.length, slug: key.slice(0, key.lastIndexOf(':')) });
    }
  }

  const lastUsed = new Map<string, number>();
  recent.forEach((key, at) => lastUsed.set(key, 1 - (recent.length - 1 - at))); // the latest counts as slot 1, so it stays out of all of the next 20 cards
  let prevKey: string | null = recent.length ? recent[recent.length - 1] : null;

  let prevSlug: string | null = null;

  const ago = (c: { key: string }, slot: number): number => {
    const used = lastUsed.get(c.key);
    return used === undefined ? Infinity : slot - used;
  };
  /** The first (by rank) candidate not shown lately; one never shown comes before one shown more than `gap` cards ago. */
  const pickByRank = <T extends { key: string }>(l: readonly T[], slot: number, gap: number): T | null => {
    let again: T | null = null;
    for (const c of l) {
      if (c.key === prevKey) continue;
      const a = ago(c, slot);
      if (a === Infinity) return c;
      if (!again && a >= gap) again = c;
    }
    return again;
  };
  /** `pickByRank`, from another song than the card before when one of the next few has a line as good. */
  const pickFresh = (l: readonly Cand[], slot: number, gap: number): Cand | null => {
    const first = pickByRank(l, slot, gap);
    if (!first || first.slug !== prevSlug) return first;
    const at = l.indexOf(first);
    const other = l.slice(at + 1, at + 1 + LOOK_AHEAD).find((c) => c.slug !== prevSlug && c.tier === first.tier && c.cost === first.cost && ago(c, slot) === ago(first, slot));
    return other ?? first;
  };
  /** The candidate (not the previous group) unused for the longest; ties by rank. */
  const pickOldest = <T extends { key: string }>(l: readonly T[], slot: number): T | null => {
    let best: T | null = null;
    let bestAgo = -1;
    for (const c of l) {
      if (c.key === prevKey) continue;
      const a = ago(c, slot);
      if (a > bestAgo) {
        best = c;
        bestAgo = a;
      }
    }
    return best;
  };
  /** The saved word reviewed longest ago, in a line that is not the one it was saved from when possible. */
  const pickRemember = (slot: number): LearnEntry | null => {
    const ids = learnIds.slice().sort((a, b) => (reviewed.get(a) || review[a] || 0) - (reviewed.get(b) || review[b] || 0));
    for (const id of ids) {
      const entries = (learnMap.get(id) as LearnEntry[]).filter(
        (e) => !e.line.weak && e.key !== prevKey && ago(e, slot) >= SMALL_GAP && rememberKinds(e.piece, e.slug, hearingHere.includes(e.slug), wordsOf, glossesOf).length > 0,
      );
      const e = bestEntry(entries, savedFrom[id], null);
      if (e) return e;
    }
    return null;
  };
  /**
   * A line to ask a missed word in: the first missed word (most recent first) that a quiz line has, a hearing quiz when
   * its song may have one, else a meaning quiz. The line is one not shown lately. Each missed word is asked once.
   */
  const servedMissed = new Set<number>();
  const pickMissed = (slot: number): { cand: QuizCand; kind: 'hear' | 'meaning'; piece: SongPiece } | null => {
    for (const id of missed) {
      if (servedMissed.has(id)) continue;
      for (const kind of ['hear', 'meaning'] as const) {
        const withWord = (kind === 'hear' ? quizList : meaningList).filter((c) => c.words.some((w) => w.wordId === id));
        const cand = pickByRank(withWord, slot, GAP) ?? pickByRank(withWord, slot, SMALL_GAP);
        if (cand) {
          servedMissed.add(id);
          return { cand, kind, piece: cand.words.find((w) => w.wordId === id) as SongPiece };
        }
      }
    }
    return null;
  };

  /** The word seen again: in another song when there is one, in the line with the fewest other new words. */
  const pickAgain = (w: LoopWord, slot: number): Cand | null => {
    const places = (placesOf.get(w.key) ?? []).slice().sort((a, b) => Number(a.slug === w.slug) - Number(b.slug === w.slug) || a.nNew - b.nNew || a.cost - b.cost);
    return pickByRank(places, slot, GAP) ?? pickByRank(places, slot, SMALL_GAP);
  };
  /** The question of a word that was met and seen again. */
  const askLoop = (n: number, slot: number, kinds: readonly ('hear' | 'meaning')[]): { cand: QuizCand; kind: 'hear' | 'meaning'; piece: SongPiece } | null => {
    for (const w of dueAsk(loop, n)) {
      for (const kind of kinds) {
        const lines = askers[kind].get(w.key) ?? [];
        const cand = pickByRank(lines, slot, SMALL_GAP) ?? pickByRank(lines, slot, 2);
        if (cand) return { cand, kind, piece: cand.words.find((p) => keyOfPiece(p) === w.key) as SongPiece };
      }
    }
    return null;
  };
  /**
   * A question on a word seen before (saved, or met in an earlier card), not one asked already or on its way in a loop. The
   * word never asked comes first, then the one asked longest ago; with `again` only words asked in an earlier session.
   */
  const askOld = (slot: number, kinds: readonly ('hear' | 'meaning')[], again = false): { cand: QuizCand; kind: 'hear' | 'meaning'; piece: SongPiece } | null => {
    const may = (p: SongPiece): boolean => {
      const id = p.wordId as number;
      if (asked.has(id) || loop.some((w) => w.wordId === id) || (again && !wordQuiz?.has(id))) return false;
      return met.has(id) || knowledgeOf(knowledge, id) === 'learning';
    };
    const askedAt = (c: QuizCand): number => Math.min(...c.words.filter(may).map((p) => wordQuiz?.get(p.wordId as number)?.at ?? -Infinity));
    for (const kind of kinds) {
      const lines = (kind === 'hear' ? quizList : meaningList).filter((c) => c.words.some(may)).map((c) => ({ c, at: askedAt(c) }));
      const byNeed = lines.sort((a, b) => (a.at === b.at ? 0 : a.at - b.at)).map(({ c }) => c);
      const cand = pickByRank(byNeed, slot, GAP) ?? pickByRank(byNeed, slot, SMALL_GAP);
      const piece = cand && quizWordByNeed(cand.words.filter(may), wordQuiz, rand);
      if (cand && piece) return { cand, kind, piece };
    }
    return null;
  };

  const cards: FeedCard[] = [];
  for (let slot = 1; slot <= count; slot++) {
    const n = startAt + slot;
    let cand: { key: string; slug: string; line: FeedLine } | null = null;
    let remember: LearnEntry | null = null;
    let quizCand: QuizCand | null = null;
    let quizKind: 'hear' | 'meaning' | null = null;
    let quizPiece: SongPiece | null = null;
    let why: 'saved' | null = null;
    if (n % REMEMBER_EVERY === 0 && learnIds.length >= REMEMBER_MIN) {
      remember = pickRemember(slot); // only a line a test can be made for; none: this slot is another card
      cand = remember;
    }
    if (!cand && n % QUIZ_EVERY === 0) {
      // hearing (needs a video) and meaning (needs none) alternate; a kind with nothing to offer gives way to the other
      const turnOf = Math.floor(n / QUIZ_EVERY);
      const kinds: ('hear' | 'meaning')[] = turnOf % 2 === 1 ? ['hear', 'meaning'] : ['meaning', 'hear'];
      const hit =
        pickMissed(slot) ?? (turnOf % OLD_EVERY === 0 ? askOld(slot, kinds, true) : null) ?? askLoop(n, slot, kinds) ?? askOld(slot, kinds);
      if (hit) {
        cand = quizCand = hit.cand;
        quizKind = hit.kind;
        quizPiece = hit.piece;
      }
    }
    if (!cand && n % SAVED_EVERY === 0 && savedList.length) {
      cand = pickByRank(savedList, slot, SMALL_GAP);
      if (cand) why = 'saved';
    }
    if (!cand && n % KNOWN_EVERY === 4) cand = pickByRank(knownList, slot, GAP) ?? pickByRank(knownList, slot, SMALL_GAP);
    const again = cand ? null : dueAgain(loop, n, loop.length >= LOOP_SIZE);
    if (again) {
      cand = pickAgain(again, slot);
      if (!cand) loop = seenOn(loop, new Set([again.key]), n); // no other line to show now: it is asked next
    }
    let meet: SongPiece | null = null;
    if (!cand) {
      cand = pickFresh(mainList, slot, GAP) ?? pickByRank(knownList, slot, GAP) ?? pickOldest(allList, slot);
      if (cand && loop.length < LOOP_SIZE) meet = meetOf(cand.line);
    }
    if (!cand) break;

    let choices: SongPiece[] | null = null;
    const made = remember ? rememberChoices(remember.piece, remember.slug, hearingHere.includes(remember.slug), wordsOf, glossesOf, rand) : null;
    if (remember && made) {
      cards.push({ type: 'remember', kind: made.kind, slug: remember.slug, line: remember.line, answerPiece: remember.piece, choices: made.choices, key: remember.key });
      reviewed.set(remember.wordId, 1e15 + slot);
    } else if (quizKind && quizCand && quizPiece && (choices = quizChoicesFor(quizKind, quizCand.slug, quizPiece, wordsOf, glossesOf, rand))) {
      cards.push({ type: 'quiz', kind: quizKind, slug: cand.slug, line: cand.line, answerPiece: quizPiece, choices, key: cand.key });
    } else {
      const card: LineCard = { type: 'line', slug: cand.slug, line: cand.line, key: cand.key };
      if (why) card.why = why;
      if (meet) card.meet = meet;
      cards.push(card);
    }
    const shown = cards[cards.length - 1];
    if (shown.type !== 'line' && shown.answerPiece.wordId != null) {
      const id = shown.answerPiece.wordId;
      asked.add(id);
      loop = loop.filter((w) => w.wordId !== id);
    }
    loop = seenOn(loop, wordKeys(cand.line), n).filter((w) => n - w.last <= LOST_AFTER);
    if (meet) loop.push({ wordId: meet.wordId as number, key: keyOfPiece(meet), sights: 1, last: n, slug: cand.slug });
    meetLine(cand.line);
    lastUsed.set(cand.key, slot);
    prevKey = cand.key;
    prevSlug = cand.slug;
  }
  return { cards, loop, asked: [...asked] };
}

// ---- endless scrolling ----

/** A feed state for `nextCards`. */
export interface FeedState {
  songs: SongsInput;
  /** Set it fresh before each `nextCards`, so a word saved meanwhile counts. */
  knowledge: Knowledge;
  seed: number;
  count: number;
  video: readonly string[];
  /** See `FeedOptions.moving`. */
  moving?: readonly string[];
  /** See `FeedOptions.hearing`; set it fresh like `video`. */
  hearing?: readonly string[];
  savedFrom: Readonly<Record<number, string>>;
  review: Readonly<Record<number, number>>;
  recent: readonly string[];
  shown: number;
  /** What earlier sessions and this one remember (reelsMemory); see `FeedOptions`. */
  groupSeen: GroupSeen;
  wordQuiz: WordQuiz;
  /** Missed words not yet asked in a quiz slot (the ones asked are dropped after each batch). */
  missedFirst: readonly number[];
  reach?: Reach;
  /** The words met and not asked yet; undefined until the first batch (`FeedOptions.loop`). */
  loop?: readonly LoopWord[];
  /** The words asked in this session. */
  asked: readonly number[];
}

export function createState(
  songs: SongsInput,
  knowledge: Knowledge,
  options?: Pick<FeedOptions, 'seed' | 'count' | 'video' | 'moving' | 'hearing' | 'savedFrom' | 'review' | 'recent' | 'groupSeen' | 'wordQuiz' | 'missedFirst' | 'reach'>,
): FeedState {
  const o = options ?? {};
  return {
    songs,
    knowledge,
    seed: o.seed ?? 1,
    count: o.count ?? 30,
    video: o.video ?? [],
    moving: o.moving,
    hearing: o.hearing,
    savedFrom: o.savedFrom ?? {},
    review: o.review ?? {},
    recent: o.recent ?? [],
    shown: 0,
    groupSeen: o.groupSeen ?? new Map(),
    wordQuiz: o.wordQuiz ?? new Map(),
    missedFirst: o.missedFirst ?? [],
    reach: o.reach,
    asked: [],
  };
}

/** The next batch for endless scrolling: the cards and the next state (a new object). */
export function nextCards(state: FeedState): { cards: FeedCard[]; state: FeedState } {
  const { cards, loop, asked: askedNow } = feed(state.songs, state.knowledge, {
    seed: state.seed,
    count: state.count,
    recent: state.recent,
    startAt: state.shown,
    video: state.video,
    moving: state.moving,
    hearing: state.hearing,
    savedFrom: state.savedFrom,
    review: state.review,
    groupSeen: state.groupSeen,
    wordQuiz: state.wordQuiz,
    missedFirst: state.missedFirst,
    reach: state.reach,
    loop: state.loop,
    asked: state.asked,
  });
  // A saved word made into a card has had its turn, answered or not: the next batch tests other ones.
  let latest = Math.max(0, ...Object.values(state.review));
  const review = { ...state.review };
  for (const c of cards) if (c.type === 'remember' && c.answerPiece.wordId != null) review[c.answerPiece.wordId] = ++latest;
  const asked = new Set(cards.flatMap((c) => (c.type === 'quiz' && c.answerPiece.wordId != null ? [c.answerPiece.wordId] : [])));
  return {
    cards,
    state: {
      ...state,
      review,
      loop,
      asked: askedNow,
      missedFirst: state.missedFirst.filter((id) => !asked.has(id)),
      seed: (state.seed + 0x9e3779b9) >>> 0,
      recent: [...state.recent, ...cards.map((c) => c.key)].slice(-60),
      shown: state.shown + cards.length,
    },
  };
}

// ---- meets: a saved word met again after it was saved (3 pips) ----

/**
 * The saved (learning) word ids that earn a pip from this card.
 *   kind 'play': the card's clip played to its end: every distinct saved word of the line (line cards only);
 *   kind 'quiz': a right first answer (`right`) on a quiz or Remember card: the answer word only.
 * `skip`: ids saved on this very card (not "met again"); `done`: ids that already got a pip from this card (at most
 * one pip per word per card). Words already at MEETS_MAX still come back: `bumpMeets` keeps them at the top.
 */
export function meetIds(
  card: FeedCard | null | undefined,
  knowledge: Knowledge,
  opts: { kind: 'play' | 'quiz'; right?: boolean; skip?: ReadonlySet<number> | readonly number[]; done?: ReadonlySet<number> | readonly number[] },
): number[] {
  const skip = new Set(opts.skip ?? []);
  const done = new Set(opts.done ?? []);
  const out: number[] = [];
  const seen = new Set<number>();
  const take = (p: SongPiece | null | undefined): void => {
    if (!p || p.uncertain || p.wordId == null || seen.has(p.wordId) || skip.has(p.wordId) || done.has(p.wordId)) return;
    if (pieceState(p, knowledge) !== 'learning') return;
    seen.add(p.wordId);
    out.push(p.wordId);
  };
  if (!card) return out;
  if (opts.kind === 'quiz') {
    if (opts.right && card.type !== 'line') take(card.answerPiece);
  } else if (card.type === 'line') {
    card.line.pieces.forEach(take);
  }
  return out;
}

/** wordId -> pips met so far. */
export type Meets = Readonly<Record<number, number>>;

/** Pips of a word, 0..MEETS_MAX (a corrupt value counts as 0). */
export function pipCount(meets: Meets | null | undefined, wordId: number): number {
  return Math.max(0, Math.min(MEETS_MAX, Number(meets?.[wordId]) || 0));
}

/**
 * Add one pip to each id (at most MEETS_MAX). Returns a new map, the ids that gained, and the ids that reached
 * MEETS_MAX now. The input is not changed.
 */
export function bumpMeets(meets: Meets | null | undefined, ids: readonly number[]): { meets: Record<number, number>; bumped: number[]; full: number[] } {
  const next: Record<number, number> = { ...(meets ?? {}) };
  const bumped: number[] = [];
  const full: number[] = [];
  for (const id of ids) {
    const n = pipCount(next, id);
    if (n >= MEETS_MAX) continue;
    next[id] = n + 1;
    bumped.push(id);
    if (n + 1 === MEETS_MAX) full.push(id);
  }
  return { meets: next, bumped, full };
}

// ---- the one pool of saved words ----

/** A piece the line leaves open, as the word the learner chose for it; else the piece as it is. */
export function asChosen(piece: SongPiece, wordId: number | undefined): SongPiece {
  const option = piece.options?.find((o) => o.wordId === wordId);
  return option ? { ...piece, wordId: option.wordId, reading: option.reading, gloss: option.gloss, furigana: option.furigana } : piece;
}

/**
 * Every word whose knowledge is 'learning' found in the loaded songs, one entry each. The line is where it was saved
 * (`savedFrom[wordId]` = line key) when that line is loaded, else the first line containing it (songs and lines in order).
 * A piece that may be one of several words counts only for the one the learner saved from that very line.
 */
export function poolWords(songs: SongsInput, knowledge: Knowledge, savedFrom?: Readonly<Record<number, string>>): LearnEntry[] {
  const from = savedFrom ?? {};
  const byId = new Map<number, LearnEntry & { exact: boolean }>();
  for (const song of songArray(songs)) {
    song.lines.forEach((line, n) => {
      if (!line.jp) return;
      const key = keyOf(song.slug, typeof line.firstIndex === 'number' ? line.firstIndex : typeof line.i === 'number' ? line.i : n);
      const meant = line.pieces.flatMap((p) => (p.options ? p.options.filter((o) => from[o.wordId] === key).map((o) => asChosen(p, o.wordId)) : [p]));
      for (const p of meant) {
        if (p.kind !== 'word' || p.wordId == null || knowledgeOf(knowledge, p.wordId) !== 'learning') continue;
        const at = byId.get(p.wordId);
        if (!at) byId.set(p.wordId, { wordId: p.wordId, piece: p, slug: song.slug, line, key, exact: from[p.wordId] === key });
        else if (!at.exact && from[p.wordId] === key) Object.assign(at, { piece: p, slug: song.slug, line, key, exact: true });
      }
    });
  }
  return [...byId.values()].map(({ wordId, piece, slug, line, key }) => ({ wordId, piece, slug, line, key }));
}
