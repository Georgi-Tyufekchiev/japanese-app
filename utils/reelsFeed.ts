import type { SongLine } from './songLines';

/**
 * The pure logic of the lyric reels (docs/songs.md 11.3): the order of the cards, the clips and their timing, the
 * quizzes, Remember cards and the pips a saved word earns. A port of `prototypes/songs/b-feed.js` and the parts of
 * `unlock.js` and `player.js` it uses. Seeded and deterministic: the same inputs give the same feed (never
 * `Math.random`). State the prototype kept in localStorage is plain inputs and outputs here.
 *
 * Cards: a `line`; a `quiz` ("Which word did you hear?" needs a video; "What does this mean?" needs none); a
 * `remember` card for a saved word. Order: lines with 1-2 new words first (repeats / choruses first), then lines with
 * 3+ new words, an all-known line every 6th card, every 3rd a line with a saved word, every 5th a quiz (hear and
 * meaning alternate), every 7th a Remember card once 3 or more words are saved. Lines with no Japanese word piece
 * never come. Songs with a video are favoured 3:1 when some of the songs have none.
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
}

/** A song line with its pieces (empty for a line without Japanese). */
export interface FeedLine extends SongLine {
  pieces: readonly SongPiece[];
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
export interface RememberCard {
  type: 'remember';
  slug: string;
  line: FeedLine;
  answerPiece: SongPiece;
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

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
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
const AUTO_OFFSET_MIN_MS = 1500;
const AUTO_OFFSET_MAX_MS = 40_000;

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

/** From the line's time to the next later one (6 s for the last line); null for a line without a time. */
export function lineSpan(lines: readonly TimedLine[], i: number): Span | null {
  const line = lines[i];
  if (!timed(line)) return null;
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

/** The clip to play: a short lead-in before the line, at least `minMs` and at most `maxMs` long. */
export function clipSpan(lines: readonly TimedLine[], i: number, opts?: { minMs?: number; maxMs?: number; leadMs?: number }): Span | null {
  const minMs = opts?.minMs ?? 4000;
  const maxMs = opts?.maxMs ?? 8000;
  const leadMs = opts?.leadMs ?? 300;
  const span = lineSpan(lines, i);
  if (!span) return null;
  const startMs = Math.max(0, span.startMs - leadMs);
  return { startMs, endMs: Math.min(Math.max(span.endMs, startMs + minMs), startMs + maxMs) };
}

/**
 * The first time a video is mounted with no saved offset: a music video is usually longer than the song by its
 * intro. The offset (rounded to a tenth of a second) when the video is 1.5-40 s longer than the song, else null.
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

/** The number of distinct new words of a line. */
export function newCount(line: FeedLine, knowledge: Knowledge): number {
  const seen = new Set<number>();
  for (const p of line.pieces) {
    if (pieceState(p, knowledge) === 'barred') seen.add(p.wordId as number);
  }
  return seen.size;
}

/** The piece to blank in a quiz: the first new word, else the first word being learned; null when there is none. */
function blankPiece(line: FeedLine, knowledge: Knowledge): SongPiece | null {
  let learning: SongPiece | null = null;
  for (const p of line.pieces) {
    const s = pieceState(p, knowledge);
    if (s === 'barred') return p;
    if (s === 'learning' && !learning) learning = p;
  }
  return learning;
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

/** The song's pieces that carry a gloss (words and grammar), one per distinct short gloss, in line order. */
export function glossPieces(song: FeedSong): SongPiece[] {
  const seen = new Set<string>();
  const out: SongPiece[] = [];
  for (const line of song.lines) {
    if (!line.jp) continue;
    for (const p of line.pieces) {
      if (p.kind !== 'word' && p.kind !== 'grammar') continue;
      const key = glossKey(p);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

/**
 * Two wrong glosses for a meaning quiz: other pieces of the same song with another short gloss (and another wordId),
 * each gloss different from the others, same `kind` as the answer first (so grammar fills in only when the song has too
 * few other words). null when fewer than two exist.
 */
export function glossDistractors(answer: SongPiece, pieces: readonly SongPiece[], rand: () => number): SongPiece[] | null {
  const taken = new Set<string>([glossKey(answer)]);
  const pool = shuffle(
    pieces.filter((p) => glossKey(p) && (answer.wordId == null || p.wordId == null || p.wordId !== answer.wordId)),
    rand,
  );
  const ordered = [...pool.filter((p) => p.kind === answer.kind), ...pool.filter((p) => p.kind !== answer.kind)];
  const out: SongPiece[] = [];
  for (const p of ordered) {
    const key = glossKey(p);
    if (out.length >= 2 || taken.has(key)) continue;
    taken.add(key);
    out.push(p);
  }
  return out.length === 2 ? out : null;
}

/** The answer piece and its two wrong glosses, shuffled; null when the song cannot give two distinct wrong glosses. */
export function glossChoices(answer: SongPiece | null, pieces: readonly SongPiece[], rand: () => number): SongPiece[] | null {
  if (!answer || !glossKey(answer)) return null;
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
  jitter: number;
}
interface QuizCand {
  slug: string;
  line: FeedLine;
  repeat: number;
  key: LineKey;
  tier: number;
  jitter: number;
  blank: SongPiece;
}
/** A saved word seen in a line. */
export interface LearnEntry {
  wordId: number;
  piece: SongPiece;
  slug: string;
  line: FeedLine;
  key: LineKey;
}

const byRepeat = (a: { repeat: number; jitter: number }, b: { repeat: number; jitter: number }): number =>
  a.repeat !== b.repeat ? b.repeat - a.repeat : a.jitter - b.jitter;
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
function analyseSong(song: FeedSong, knowledge: Knowledge, rand: () => number): Analysis {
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
    const cand: Cand = { slug: song.slug, line, repeat: group.repeat || 1, key: keyOf(song.slug, group.firstIndex), nNew, tier, jitter: rand() };
    (tier === 0 ? few : tier === 1 ? many : known).push(cand);
    const lp = learningPieces(line, knowledge);
    if (lp.length) {
      saved.push(cand);
      for (const p of lp) learn.push({ wordId: p.wordId as number, piece: p, slug: cand.slug, line, key: cand.key });
    }
    const blank = blankPiece(line, knowledge);
    const qc = (b: SongPiece): QuizCand => ({ slug: cand.slug, line, repeat: cand.repeat, key: cand.key, tier, jitter: cand.jitter, blank: b });
    if (blank && blank.wordId != null && distractorPool(words, blank).length >= 2) quiz.push(qc(blank));
    // a meaning quiz needs no video: the blank word and two other glosses of the song
    if (blank && blank.wordId != null && glossKey(blank) && glossDistractors(blank, glosses, rand)) meaning.push(qc(blank));
  }
  few.sort(byRepeat);
  many.sort((a, b) => (a.repeat !== b.repeat ? b.repeat - a.repeat : a.nNew !== b.nNew ? a.nNew - b.nNew : a.jitter - b.jitter));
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

/** Reorder a ranked list so cards of the preferred songs come 3 for every 1 of the others (ranks kept inside each group). */
function weave<T extends { slug: string }>(list: readonly T[], prefer: readonly string[]): T[] {
  if (!prefer.length) return list.slice();
  const yes: T[] = [];
  const no: T[] = [];
  for (const c of list) (prefer.includes(c.slug) ? yes : no).push(c);
  const out: T[] = [];
  let a = 0;
  let b = 0;
  while (a < yes.length || b < no.length) {
    for (let n = 0; n < PREFER_RATIO && a < yes.length; n++) out.push(yes[a++]);
    if (b < no.length) out.push(no[b++]);
  }
  return out;
}

/** Where the saved words are: wordId -> entries over the songs, in song and line order. */
function learnEntries(songs: SongsInput, knowledge: Knowledge): Map<number, LearnEntry[]> {
  const rand = mulberry32(1);
  const byId = new Map<number, LearnEntry[]>();
  for (const song of songArray(songs)) {
    for (const e of analyseSong(song, knowledge, rand).learn) {
      const list = byId.get(e.wordId);
      if (list) list.push(e);
      else byId.set(e.wordId, [e]);
    }
  }
  return byId;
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
}

/**
 * A Remember card for one saved word (used to bring a "Not yet" word back soon). null when the word is not saved
 * or has no line.
 */
export function makeRemember(songs: SongsInput, knowledge: Knowledge, wordId: number, options?: RememberOptions): RememberCard | null {
  const e = bestEntry(learnEntries(songs, knowledge).get(wordId), options?.savedFrom?.[wordId], options?.avoidKey);
  return e ? { type: 'remember', slug: e.slug, line: e.line, answerPiece: e.piece, key: e.key } : null;
}

// ---- the feed ----

export interface FeedOptions {
  seed?: number;
  count?: number;
  /** Group keys already shown (oldest first; the last is the card just before this batch). */
  recent?: readonly string[];
  /** How many cards came before (keeps the card rhythm across batches). */
  startAt?: number;
  /** Slugs of the songs that have a video: only they get hearing quizzes, and they are favoured 3:1 when some songs have none. */
  video?: readonly string[];
  /** wordId -> key of the line it was saved from. */
  savedFrom?: Readonly<Record<number, string>>;
  /** wordId -> when it was last reviewed (a larger number is later); the word reviewed longest ago comes first. */
  review?: Readonly<Record<number, number>>;
}

function quizChoicesFor(
  kind: 'hear' | 'meaning',
  cand: QuizCand,
  wordsOf: ReadonlyMap<string, SongPiece[]>,
  glossesOf: ReadonlyMap<string, SongPiece[]>,
  rand: () => number,
): SongPiece[] | null {
  const out = kind === 'hear' ? makeChoices(cand.blank, wordsOf.get(cand.slug) ?? [], rand) : glossChoices(cand.blank, glossesOf.get(cand.slug) ?? [], rand);
  return out && out.length === 3 ? out : null;
}

/** `count` cards. Pure: the same songs, knowledge and options always give the same cards. */
export function buildFeed(songs: SongsInput, knowledge: Knowledge, options?: FeedOptions): FeedCard[] {
  const o = options ?? {};
  const seed = o.seed ?? 1;
  const count = o.count ?? 30;
  const recent = o.recent ?? [];
  const startAt = o.startAt ?? 0;
  const video = o.video ?? [];
  const savedFrom = o.savedFrom ?? {};
  const review = o.review ?? {};
  const rand = mulberry32(seed);

  const list = songArray(songs);
  const per = list.map((song) => analyseSong(song, knowledge, rand));
  const wordsOf = new Map<string, SongPiece[]>();
  const glossesOf = new Map<string, SongPiece[]>();
  list.forEach((song, n) => {
    wordsOf.set(song.slug, per[n].words);
    glossesOf.set(song.slug, per[n].glosses);
  });
  const videoHere = video.filter((slug) => list.some((s) => s.slug === slug));
  const prefer = videoHere.length && videoHere.length < list.length ? videoHere : [];
  const pool = <K extends 'few' | 'many' | 'known' | 'saved'>(field: K): Cand[] => weave(interleave(per.map((p) => p[field])), prefer);
  const poolQuiz = (field: 'quiz' | 'meaning'): QuizCand[] => weave(interleave(per.map((p) => p[field])), prefer);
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
  for (const id of learnIds) {
    (learnMap.get(id) as LearnEntry[]).sort((a, b) => Number(videoHere.includes(b.slug)) - Number(videoHere.includes(a.slug)));
  }
  const reviewed = new Map<number, number>();
  const quizList = poolQuiz('quiz').filter((c) => videoHere.includes(c.slug));
  const meaningList = poolQuiz('meaning');

  const lastUsed = new Map<string, number>();
  recent.forEach((key, at) => lastUsed.set(key, 1 - (recent.length - 1 - at))); // the latest counts as slot 1, so it stays out of all of the next 20 cards
  let prevKey: string | null = recent.length ? recent[recent.length - 1] : null;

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
      const entries = (learnMap.get(id) as LearnEntry[]).filter((e) => e.key !== prevKey && ago(e, slot) >= SMALL_GAP);
      const e = bestEntry(entries, savedFrom[id], null);
      if (e) return e;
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
    let why: 'saved' | null = null;
    if (n % REMEMBER_EVERY === 0 && learnIds.length >= REMEMBER_MIN) {
      remember = pickRemember(slot);
      cand = remember;
    }
    if (!cand && n % QUIZ_EVERY === 0) {
      // hearing (needs a video) and meaning (needs none) alternate; a kind with nothing to offer gives way to the other
      const kinds: ('hear' | 'meaning')[] = Math.floor(n / QUIZ_EVERY) % 2 === 1 ? ['hear', 'meaning'] : ['meaning', 'hear'];
      for (let q = 0; q < kinds.length && !cand; q++) {
        const ql = kinds[q] === 'hear' ? quizList : meaningList;
        quizCand = pickByRank(ql, slot, GAP) ?? pickByRank(ql, slot, SMALL_GAP);
        cand = quizCand;
        if (cand) quizKind = kinds[q];
      }
    }
    if (!cand && n % SAVED_EVERY === 0 && savedList.length) {
      cand = pickByRank(savedList, slot, SMALL_GAP);
      if (cand) why = 'saved';
    }
    if (!cand && n % KNOWN_EVERY === 4) cand = pickByRank(knownList, slot, GAP) ?? pickByRank(knownList, slot, SMALL_GAP);
    if (!cand) cand = pickByRank(mainList, slot, GAP) ?? pickByRank(knownList, slot, GAP) ?? pickOldest(allList, slot);
    if (!cand) break;

    let choices: SongPiece[] | null = null;
    if (remember) {
      cards.push({ type: 'remember', slug: remember.slug, line: remember.line, answerPiece: remember.piece, key: remember.key });
      reviewed.set(remember.wordId, 1e15 + slot);
    } else if (quizKind && quizCand && (choices = quizChoicesFor(quizKind, quizCand, wordsOf, glossesOf, rand))) {
      cards.push({ type: 'quiz', kind: quizKind, slug: cand.slug, line: cand.line, answerPiece: quizCand.blank, choices, key: cand.key });
    } else {
      const card: LineCard = { type: 'line', slug: cand.slug, line: cand.line, key: cand.key };
      if (why) card.why = why;
      cards.push(card);
    }
    lastUsed.set(cand.key, slot);
    prevKey = cand.key;
  }
  return cards;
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
  savedFrom: Readonly<Record<number, string>>;
  review: Readonly<Record<number, number>>;
  recent: readonly string[];
  shown: number;
}

export function createState(songs: SongsInput, knowledge: Knowledge, options?: Pick<FeedOptions, 'seed' | 'count' | 'video' | 'savedFrom' | 'review'>): FeedState {
  const o = options ?? {};
  return {
    songs,
    knowledge,
    seed: o.seed ?? 1,
    count: o.count ?? 30,
    video: o.video ?? [],
    savedFrom: o.savedFrom ?? {},
    review: o.review ?? {},
    recent: [],
    shown: 0,
  };
}

/** The next batch for endless scrolling: the cards and the next state (a new object). */
export function nextCards(state: FeedState): { cards: FeedCard[]; state: FeedState } {
  const cards = buildFeed(state.songs, state.knowledge, {
    seed: state.seed,
    count: state.count,
    recent: state.recent,
    startAt: state.shown,
    video: state.video,
    savedFrom: state.savedFrom,
    review: state.review,
  });
  return {
    cards,
    state: {
      ...state,
      seed: (state.seed + 0x9e3779b9) >>> 0,
      recent: [...state.recent, ...cards.map((c) => c.key)].slice(-60),
      shown: state.shown + cards.length,
    },
  };
}

// ---- meets: a saved word met again after it was saved (3 pips) ----

/**
 * The saved (learning) word ids that earn a pip from this card.
 *   kind 'play': the card's clip played to its end: every distinct saved word of the line (line and Remember cards);
 *   kind 'quiz': a correct quiz answer (`right`): the answer word only.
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
    if (!p || p.wordId == null || seen.has(p.wordId) || skip.has(p.wordId) || done.has(p.wordId)) return;
    if (pieceState(p, knowledge) !== 'learning') return;
    seen.add(p.wordId);
    out.push(p.wordId);
  };
  if (!card) return out;
  if (opts.kind === 'quiz') {
    if (opts.right && card.type === 'quiz') take(card.answerPiece);
  } else if (card.type === 'line' || card.type === 'remember') {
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

/**
 * Every word whose knowledge is 'learning' found in the loaded songs, one entry each. The line is where it was saved
 * (`savedFrom[wordId]` = line key) when that line is loaded, else the first line containing it (songs and lines in order).
 */
export function poolWords(songs: SongsInput, knowledge: Knowledge, savedFrom?: Readonly<Record<number, string>>): LearnEntry[] {
  const from = savedFrom ?? {};
  const byId = new Map<number, LearnEntry & { exact: boolean }>();
  for (const song of songArray(songs)) {
    song.lines.forEach((line, n) => {
      if (!line.jp) return;
      const key = keyOf(song.slug, typeof line.firstIndex === 'number' ? line.firstIndex : typeof line.i === 'number' ? line.i : n);
      for (const p of line.pieces) {
        if (p.kind !== 'word' || p.wordId == null || knowledgeOf(knowledge, p.wordId) !== 'learning') continue;
        const at = byId.get(p.wordId);
        if (!at) byId.set(p.wordId, { wordId: p.wordId, piece: p, slug: song.slug, line, key, exact: from[p.wordId] === key });
        else if (!at.exact && from[p.wordId] === key) Object.assign(at, { piece: p, slug: song.slug, line, key, exact: true });
      }
    });
  }
  return [...byId.values()].map(({ wordId, piece, slug, line, key }) => ({ wordId, piece, slug, line, key }));
}
