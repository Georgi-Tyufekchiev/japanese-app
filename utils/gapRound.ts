import {
  ECHO_POINTS,
  FEVER_AT,
  accuracy,
  chooseGaps,
  choicesFor,
  echoPieces,
  isNewBest,
  judge,
  lineEnd,
  mixTypes,
  missedPlan,
  newRun,
  pausePoint,
  rank,
  readableShare,
  recordEcho,
  recordHit,
  recordMiss,
  replayRange,
  retryGaps,
  type Choice,
  type GapLevel,
  type GapMap,
  type GapStatus,
  type GapType,
  type Judgement,
  type Rank,
  type Run,
  type Seed,
} from './gapGame';
import { lineTask, mixTasks, ORDER_MISTAKES, taskJudgement, tileFits, type LineTask, type TaskKind } from './gapTasks';
import { lineAt, type FeedSong, type Knowledge, type SongPiece } from './reelsFeed';

/**
 * One round of the gap game as a pure reducer (docs/songs.md 12.3): a port of the state machine of
 * `prototypes/songs/c-game.js`. Every function takes a `RoundState` and returns `{ state, commands, events }`: the
 * new state (the one given is never changed; when nothing happened the very same object comes back), the commands the
 * screen sends to the player, and the events it turns into juice, sound and haptics. The screen only renders the state,
 * sends the commands, and keeps the timers (word card, reveal, countdown, review hold; the lengths are exported here).
 *
 * Times are ms. `lyricMs` is the song's own clock (video time minus the offset); commands are in lyric ms too, the
 * screen adds the offset. A line's key is its `i`, which is its place in `song.lines`.
 *
 * Nothing here saves a word: a right answer is only recorded in the round (and in the summary's `rightWordIds`); the
 * screen saves on the learner's Keep (docs/songs.md 12.2).
 */

// ---- constants the screen's timers use ----

export const WORD_CARD_HOLD_MS = 1600; // the word card after an answer (plus the reveal hold)
export const GO_ON_MS = 500; // after a right answer the song goes on this soon (plus the reveal hold), under the card
export const RESUME_LEAD_MS = 600; // the song goes on from this long before the next line, so its start is heard
export const REVEAL_OK_MS = 320; // the buttons show right / wrong for this long (0 with Reduce Motion for a right one)
export const REVEAL_MISS_MS = 650;
export const REVIEW_HOLD_OK_MS = 700; // after a review answer, until reviewNext
export const REVIEW_HOLD_MISS_MS = 1300;
export const COUNTDOWN_STEP_MS = 800; // 3, 2, 1, then begin()
export const REVIEW_MAX = 10;
export const REVIEW_CHOICES = 3;
export const TEXT_FRACTION_MS = 10_000; // without a video a line's "fraction" is the time since its gap opened over this
export const RETRY_LEAD_MS = 1500; // a retry round starts, and jumps, this far before the line
export const RETRY_JUMP_MIN_AHEAD_MS = 4000; // jump only when the next line is further away than this
export const RETRY_JUMP_THROTTLE_MS = 1500;

// ---- types ----

export type GapMode = GapType | 'mix';
export type Phase = 'ready' | 'running' | 'review' | 'ended';

export interface GapRecord {
  pi: number;
  status: GapStatus;
  judgement: Judgement | null;
  /** a missed word that came back into this line (it was not in the plan) */
  retry: boolean;
}

export interface LineRecord {
  visited: boolean;
  misses: number;
  /** what this line asks: the mode, or in Mix the type it was given */
  type: GapType;
  gaps: GapRecord[];
  /** Mix: the whole line is asked instead of a gap (`gaps` is empty then) */
  task: LineTask | null;
  /** the fraction of the line that had passed when the first replay began (a replay is free: Perfect stays possible) */
  frozen: number | null;
  /** the whole line was heard once more after a miss */
  replayed: boolean;
  /** the video waited at the line's end */
  sung: boolean;
}

export interface ActiveGap {
  li: number;
  pi: number;
  piece: SongPiece;
  choices: Choice[];
  sinceMs: number;
  retry: boolean;
}

export interface WordLogEntry {
  piece: SongPiece;
  /** the last answer for this word was right */
  got: boolean;
  /** right, but only as a Good while the video was running */
  slow: boolean;
  /** right in the review */
  reviewed: boolean;
}

export interface WordResult extends WordLogEntry {
  wordId: number;
}

export interface ReviewState {
  ids: number[];
  pos: number;
  choices: Choice[];
  picked: number | null;
  correct: number;
  ok: boolean;
}

export interface EndSummary {
  retry: boolean;
  score: number;
  rank: Rank;
  accuracy: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  echo: number;
  /** no gap was missed */
  perfectRun: boolean;
  /** readableShare when the round started; the screen computes the one after Keep with `readableShare` */
  shareBefore: number;
  /** every word met, the missed ones first, then in the order they came (the reviewed flag fills in with the review) */
  words: WordResult[];
  /** words whose last answer was right (the screen bumps the pips of the saved ones among them) */
  rightWordIds: number[];
}

export interface RetryPlan {
  plan: GapMap;
  types: Record<number, GapType>;
  /** the line tasks missed */
  tasks: Record<number, TaskKind>;
}

export interface RoundState {
  songId: string;
  song: FeedSong;
  mode: GapMode;
  level: GapLevel;
  /** the learner's "Wait for me" (Listen waits anyway, with a video) */
  wait: boolean;
  hasVideo: boolean;
  reduceMotion: boolean;
  seed: Seed;
  retry: boolean;
  phase: Phase;
  /** line key -> its gaps and flags, for the lines that have a gap */
  lines: Record<number, LineRecord>;
  /** keys of the gap lines, ascending */
  order: number[];
  total: number;
  firstGapLine: number;
  lastGapLine: number;
  cur: number;
  active: ActiveGap | null;
  waiting: boolean;
  replaying: boolean;
  /** how the running replay was started: by the learner, or the full line after a miss */
  replayKind: 'manual' | 'auto' | null;
  /** the last gap of a waiting line was answered: when its word card is gone, call finishWait */
  resumeAfterCard: boolean;
  /** answers are ignored until then (the reveal hold) */
  lockUntilMs: number;
  lastJumpMs: number | null;
  run: Run;
  wordLog: Record<number, WordLogEntry>;
  wordOrder: number[];
  /** words missed and not yet answered right: they come back in a later line */
  missedIds: Record<number, true>;
  /** word id -> the line it was first answered in */
  answeredAt: Record<number, number>;
  /** 'li:pi' -> true once its echo was paid */
  echoed: Record<string, true>;
  textOrder: number[];
  textPos: number;
  shareBefore: number;
  review: ReviewState | null;
  end: EndSummary | null;
}

export type PlayerCommand =
  | { type: 'pause' }
  | { type: 'play' }
  /** to the start of the video (not lyric time 0: the intro before the first line counts) */
  | { type: 'rewind' }
  | { type: 'seek'; lyricMs: number }
  /** play from `fromMs` to `toMs` and pause there */
  | { type: 'playRange'; fromMs: number; toMs: number };

interface AnswerInfo {
  wordId: number;
  li: number;
  pi: number;
  piece: SongPiece;
  /** the buttons of the gap that was answered (null when a gap was let go) */
  choices: Choice[] | null;
  picked: number | null;
  correctIndex: number | null;
  retry: boolean;
  /** how long the buttons show right / wrong */
  holdMs: number;
}

export type RoundEvent =
  | ({ type: 'hit'; judgement: Judgement; points: number; combo: number; fever: boolean } & AnswerInfo)
  | ({ type: 'miss'; reason: 'wrong' | 'late' } & AnswerInfo)
  /** A tile of a line task was placed, or was not the next one. */
  | { type: 'tile'; li: number; ok: boolean; tile: number }
  /** A line task is over; `judgement` null: missed (`late`: the song went on without an answer). */
  | { type: 'task'; li: number; judgement: Judgement | null; late: boolean; points: number; combo: number; fever: boolean; holdMs: number }
  | { type: 'lineClear'; li: number }
  | { type: 'echo'; li: number; pi: number; points: number }
  | { type: 'yourTurn'; li: number }
  | { type: 'reviewAnswer'; ok: boolean; picked: number; correctIndex: number; holdMs: number }
  | { type: 'finished' }
  | { type: 'ended' };

export interface RoundStep {
  state: RoundState;
  commands: PlayerCommand[];
  events: RoundEvent[];
}

export interface RoundOptions {
  mode: GapMode;
  level: GapLevel;
  wait: boolean;
  hasVideo: boolean;
  seed: Seed;
  /** from `retryPlan` of the round before: only the missed gaps */
  retry?: RetryPlan | null;
  /** the lines in English by a person's hand, by line index, for Mix's line meanings */
  english?: Readonly<Record<number, string>> | null;
  reduceMotion?: boolean;
  nowMs: number;
}

// ---- working copy ----

interface Work {
  s: RoundState;
  commands: PlayerCommand[];
  events: RoundEvent[];
  dirty: boolean;
}

function copyState(s: RoundState): RoundState {
  const lines: Record<number, LineRecord> = {};
  for (const k of Object.keys(s.lines)) {
    const l = s.lines[Number(k)];
    lines[Number(k)] = { ...l, gaps: l.gaps.map((g) => ({ ...g })), task: l.task ? { ...l.task, used: l.task.used.slice() } : null };
  }
  const wordLog: Record<number, WordLogEntry> = {};
  for (const k of Object.keys(s.wordLog)) wordLog[Number(k)] = { ...s.wordLog[Number(k)] };
  return {
    ...s,
    lines,
    wordLog,
    run: { ...s.run },
    wordOrder: s.wordOrder.slice(),
    missedIds: { ...s.missedIds },
    answeredAt: { ...s.answeredAt },
    echoed: { ...s.echoed },
    active: s.active ? { ...s.active } : null,
    review: s.review ? { ...s.review, ids: s.review.ids.slice() } : null,
    end: s.end ? { ...s.end, words: s.end.words.slice(), rightWordIds: s.end.rightWordIds.slice() } : null,
  };
}

/** Runs `fn` on a copy; the given state comes back unchanged when `fn` left `dirty` false. */
function step(state: RoundState, fn: (w: Work) => void, dirty = true): RoundStep {
  const w: Work = { s: copyState(state), commands: [], events: [], dirty };
  fn(w);
  return { state: w.dirty ? w.s : state, commands: w.commands, events: w.events };
}

// ---- queries ----

/** The type a line asks: the chosen mode, or in Mix the type the line was given. */
export function modeOf(state: RoundState, li: number): GapType {
  if (state.mode !== 'mix') return state.mode;
  return state.lines[li]?.type ?? 'read';
}

/** Listen: the buttons appear at the pause, after the line was sung once. Everything else: from the line's start. */
export function choicesVisible(state: RoundState): boolean {
  return !!state.active && (modeOf(state, state.active.li) !== 'listen' || !state.hasVideo || state.waiting);
}

/** The line task the round is on and that is not answered yet, or null. */
export function openTask(state: RoundState): LineTask | null {
  const l = state.phase === 'running' && state.cur >= 0 ? state.lines[state.cur] : undefined;
  return l?.visited && l.task && l.task.status === null ? l.task : null;
}

/** "Wait for me" is on, or the line is a Listen line or a line task with a video: the song must wait so the line can be answered after it was heard. */
export function waitOn(state: RoundState): boolean {
  return state.wait || (state.hasVideo && state.cur >= 0 && (modeOf(state, state.cur) === 'listen' || !!state.lines[state.cur]?.task));
}

const isOpen = (l: LineRecord): boolean => l.gaps.some((g) => g.status === null) || (!!l.task && l.task.status === null);

/** The line has a gap (or a task) that was seen and is not answered yet. */
export function hasOpen(state: RoundState, li: number): boolean {
  const l = state.lines[li];
  return !!l && l.visited && isOpen(l);
}

/** The line has a gap not answered yet (seen or not). */
export function lineOpen(state: RoundState, li: number): boolean {
  const l = state.lines[li];
  return !!l && isOpen(l);
}

export function canStart(state: RoundState): boolean {
  return state.total > 0;
}

/** Piece indexes of line `li` (default: the current one) that echo a word answered earlier and have not paid yet. */
export function echoCandidates(state: RoundState, li: number = state.cur): number[] {
  const line = state.song.lines[li];
  if (!line || state.lines[li]?.task?.status === null) return [];
  const gapPis = (state.lines[li]?.gaps ?? []).map((g) => g.pi);
  return echoPieces(line, li, state.answeredAt, gapPis).filter((pi) => !state.echoed[`${li}:${pi}`]);
}

/** The gaps missed (wrong or let go) in this round, for `startRound({ retry })`; null when nothing was missed. */
export function retryPlan(state: RoundState): RetryPlan | null {
  const lineGaps: Record<number, GapRecord[]> = {};
  const types: Record<number, GapType> = {};
  const tasks: Record<number, TaskKind> = {};
  for (const k of Object.keys(state.lines)) {
    lineGaps[Number(k)] = state.lines[Number(k)].gaps;
    types[Number(k)] = state.lines[Number(k)].type;
    const task = state.lines[Number(k)].task;
    if (task?.status === 'miss' || task?.status === 'late') tasks[Number(k)] = task.kind;
  }
  const plan = missedPlan(lineGaps);
  for (const k of Object.keys(tasks)) plan[Number(k)] = [];
  return Object.keys(plan).length ? { plan, types, tasks } : null;
}

/** A saved best for the song and level, and whether this round beats it (a retry round is a part of the song: no best). */
export function bestResult(end: EndSummary, previousBest?: number | null): { isBest: boolean; best: number } {
  const isBest = !end.retry && isNewBest(end.score, previousBest);
  return { isBest, best: isBest ? end.score : (previousBest ?? 0) };
}

/** The line a word was gapped in: the first one it was answered in, else any line that has it. */
export function gapLineOf(round: RoundState, wordId: number): number | null {
  let any: number | null = null;
  for (const key of Object.keys(round.lines)) {
    const li = Number(key);
    const pieces = round.song.lines[li]?.pieces ?? [];
    for (const gap of round.lines[li].gaps) {
      if (pieces[gap.pi]?.wordId !== wordId) continue;
      if (gap.status !== null) return li;
      if (any === null) any = li;
    }
  }
  return any;
}

/** The word the review asks about now (its gloss is the clue), or null. */
export function reviewPiece(state: RoundState): SongPiece | null {
  const r = state.review;
  if (!r) return null;
  return state.wordLog[r.ids[r.pos]]?.piece ?? null;
}

// ---- the round's inner steps ----

function visit(w: Work, li: number): void {
  const l = w.s.lines[li];
  if (!l || l.visited) return;
  l.visited = true;
  w.dirty = true;
  if (w.s.retry || l.task) return; // a retry round keeps exactly the gaps that were missed
  const planned = l.gaps.map((g) => g.pi);
  const next = retryGaps(w.s.song, li, planned, w.s.missedIds, w.s.level);
  if (next.join(',') !== planned.join(',')) {
    w.s.total += next.length - planned.length;
    l.gaps = next.map((pi) => ({ pi, status: null, judgement: null, retry: !planned.includes(pi) }));
  }
}

function refreshActive(w: Work, nowMs: number): void {
  const s = w.s;
  s.active = null;
  if (s.phase !== 'running' || s.cur < 0) return;
  const l = s.lines[s.cur];
  if (!l || !l.visited) return;
  const gap = l.gaps.find((g) => g.status === null);
  if (!gap) return;
  const line = s.song.lines[s.cur];
  const piece = line.pieces[gap.pi];
  s.active = {
    li: s.cur,
    pi: gap.pi,
    piece,
    choices: choicesFor(s.song, piece, `${s.seed}:${s.cur}:${gap.pi}`, undefined, line),
    sinceMs: nowMs,
    retry: gap.retry,
  };
}

function recordWord(s: RoundState, piece: SongPiece, got: boolean): void {
  const id = piece.wordId as number;
  const entry = s.wordLog[id];
  if (!entry) {
    s.wordLog[id] = { piece, got, slow: false, reviewed: false };
    s.wordOrder.push(id);
  } else {
    entry.got = got;
  }
}

function noteMiss(w: Work, li: number, gap: GapRecord, why: 'miss' | 'late', info: Partial<AnswerInfo>): void {
  const s = w.s;
  const piece = s.song.lines[li].pieces[gap.pi];
  gap.status = why;
  s.lines[li].misses += 1;
  s.run = recordMiss(s.run);
  s.missedIds[piece.wordId as number] = true;
  recordWord(s, piece, false);
  w.events.push({
    type: 'miss',
    reason: why === 'miss' ? 'wrong' : 'late',
    wordId: piece.wordId as number,
    li,
    pi: gap.pi,
    piece,
    choices: null,
    picked: null,
    correctIndex: null,
    retry: gap.retry,
    holdMs: 0,
    ...info,
  });
}

/** A line task is over: the points, or a miss. */
function endTask(w: Work, li: number, task: LineTask, late: boolean): void {
  const s = w.s;
  const judgement = late ? null : taskJudgement(task);
  task.judgement = judgement;
  task.status = judgement ? 'right' : late ? 'late' : 'miss';
  let points = 0;
  if (judgement) {
    const hit = recordHit(s.run, judgement);
    s.run = hit.run;
    points = hit.points;
  } else {
    s.run = recordMiss(s.run);
    s.lines[li].misses += 1;
  }
  const holdMs = late ? 0 : judgement ? (s.reduceMotion ? 0 : REVEAL_OK_MS) : REVEAL_MISS_MS;
  w.events.push({ type: 'task', li, judgement, late, points, combo: s.run.combo, fever: s.run.combo >= FEVER_AT, holdMs });
  if (judgement === 'perfect') w.events.push({ type: 'lineClear', li });
  if (!late && s.waiting) s.resumeAfterCard = true;
  w.dirty = true;
}

/** The line is over: every gap still open is let go. */
function leaveLine(w: Work, li: number): void {
  const l = w.s.lines[li];
  if (!l) return;
  if (l.task && l.task.status === null) endTask(w, li, l.task, true);
  for (const g of l.gaps) {
    if (g.status === null) {
      noteMiss(w, li, g, 'late', {});
      w.dirty = true;
    }
  }
}

function fractionNow(s: RoundState, li: number, lyricMs: number | null, nowMs: number): number {
  if (!s.hasVideo || lyricMs == null) return s.active ? (nowMs - s.active.sinceMs) / TEXT_FRACTION_MS : 1;
  const line = s.song.lines[li];
  const end = lineEnd(s.song, li);
  if (end == null || line.tMs == null || !(end > line.tMs)) return 1;
  return (lyricMs - line.tMs) / (end - line.tMs);
}

/**
 * The song goes on. It stopped (or a replay ended) a little inside the next line, so it goes back to just before that one: played
 * on from there, the line's start would be missing. After the last gap line nothing follows that has to be heard whole.
 */
function resume(w: Work): void {
  const s = w.s;
  s.waiting = false;
  s.resumeAfterCard = false;
  w.dirty = true;
  if (!s.hasVideo) return;
  const end = lineEnd(s.song, s.cur);
  if (end != null && s.cur !== s.lastGapLine) w.commands.push({ type: 'seek', lyricMs: Math.max(0, end - RESUME_LEAD_MS) });
  w.commands.push({ type: 'play' });
}

function jumpToNextRetry(w: Work, lyricMs: number, nowMs: number): void {
  const s = w.s;
  if (s.lastJumpMs != null && nowMs - s.lastJumpMs < RETRY_JUMP_THROTTLE_MS) return;
  const next = s.order.find((li) => li > s.cur && !s.lines[li].visited);
  if (next == null) return;
  const t = s.song.lines[next].tMs;
  if (typeof t !== 'number' || t - lyricMs < RETRY_JUMP_MIN_AHEAD_MS) return;
  s.lastJumpMs = nowMs;
  w.dirty = true;
  w.commands.push({ type: 'seek', lyricMs: Math.max(0, t - RETRY_LEAD_MS) });
}

/** Plays line `li` once more (0.4 s before it to its pause point). Without a range it is over at once. */
function playRange(w: Work, li: number, kind: 'manual' | 'auto'): void {
  const range = replayRange(w.s.song, li);
  w.dirty = true;
  if (!range) {
    w.s.replayKind = kind;
    w.s.replaying = true;
    replayEnded(w);
    return;
  }
  w.s.replaying = true;
  w.s.replayKind = kind;
  w.commands.push({ type: 'playRange', fromMs: range.fromMs, toMs: range.toMs });
}

function replayEnded(w: Work): void {
  const s = w.s;
  const kind = s.replayKind;
  s.replaying = false;
  s.replayKind = null;
  if (kind === 'auto') {
    resume(w);
  } else if (hasOpen(s, s.cur)) {
    s.waiting = true;
    w.events.push({ type: 'yourTurn', li: s.cur });
  } else {
    resume(w);
  }
}

function endWords(s: RoundState): WordResult[] {
  const words = s.wordOrder.map((id) => ({ wordId: id, ...s.wordLog[id] }));
  // a stable sort: the missed first, the rest in the order they came
  return words.map((x, n) => ({ x, n })).sort((a, b) => Number(a.x.got) - Number(b.x.got) || a.n - b.n).map((r) => r.x);
}

function reviewIds(s: RoundState): number[] {
  return s.wordOrder.filter((id) => !s.wordLog[id].got || s.wordLog[id].slow).slice(0, REVIEW_MAX);
}

function buildReviewQuestion(s: RoundState): void {
  const r = s.review as ReviewState;
  const piece = s.wordLog[r.ids[r.pos]].piece;
  r.choices = choicesFor(s.song, piece, `rv:${s.seed}:${piece.wordId}`, REVIEW_CHOICES);
  r.picked = null;
  r.ok = false;
  r.correct = r.choices.findIndex((c) => c.correct);
}

function toEnded(w: Work): void {
  const s = w.s;
  s.phase = 'ended';
  s.review = null;
  if (s.end) s.end = { ...s.end, words: endWords(s) };
  w.dirty = true;
  w.events.push({ type: 'ended' });
}

function doFinish(w: Work): void {
  const s = w.s;
  if (s.phase !== 'running') return;
  w.dirty = true;
  if (s.hasVideo) w.commands.push({ type: 'pause' });
  s.waiting = false;
  s.replaying = false;
  s.replayKind = null;
  s.resumeAfterCard = false;
  s.active = null;
  const run = s.run;
  s.end = {
    retry: s.retry,
    score: run.score,
    rank: rank(run),
    accuracy: accuracy(run),
    maxCombo: run.maxCombo,
    perfect: run.perfect,
    great: run.great,
    good: run.good,
    miss: run.miss,
    echo: run.echo,
    perfectRun: run.miss === 0,
    shareBefore: s.shareBefore,
    words: endWords(s),
    rightWordIds: s.wordOrder.filter((id) => s.wordLog[id].got),
  };
  w.events.push({ type: 'finished' });
  const ids = reviewIds(s);
  if (ids.length) {
    s.phase = 'review';
    s.review = { ids, pos: 0, choices: [], picked: null, correct: 0, ok: false };
    buildReviewQuestion(s);
  } else {
    toEnded(w);
  }
}

// ---- start ----

/**
 * A round: the whole song, or (`retry`) only the gaps missed in the round before. With a video the round is 'ready'
 * (commands: pause; the screen counts 3-2-1 and calls `begin`); without one (text mode) it is 'running' on the first line.
 * `knowledge` is read here only (the gaps, the readable share before); a right answer never changes it.
 */
export function startRound(song: FeedSong, knowledge: Knowledge, opts: RoundOptions): RoundStep {
  const retry = opts.retry ?? null;
  const map: GapMap = retry ? retry.plan : chooseGaps(song, knowledge, { level: opts.level, seed: opts.seed });
  const order = Object.keys(map)
    .map(Number)
    .sort((a, b) => a - b);
  const english = opts.english ?? null;
  const tasks = retry || opts.mode !== 'mix' ? {} : mixTasks(song, order, english, opts.seed);
  const mix = mixTypes(order.length, opts.seed, opts.hasVideo ? ['read', 'meaning', 'listen'] : ['read', 'meaning']);
  const lines: Record<number, LineRecord> = {};
  let total = 0;
  order.forEach((li, at) => {
    const again = retry?.tasks?.[li];
    const task = again ? lineTask(song, li, again, english, opts.seed) : (tasks[li] ?? null);
    lines[li] = {
      visited: false,
      misses: 0,
      type: task ? 'read' : retry?.types?.[li] ?? (opts.mode === 'mix' ? mix[at] : opts.mode),
      gaps: task ? [] : map[li].map((pi) => ({ pi, status: null, judgement: null, retry: false })),
      task,
      frozen: null,
      replayed: false,
      sung: false,
    };
    total += task ? 1 : map[li].length;
  });
  const state: RoundState = {
    songId: song.slug,
    song,
    mode: opts.mode,
    level: opts.level,
    wait: opts.wait,
    hasVideo: opts.hasVideo,
    reduceMotion: !!opts.reduceMotion,
    seed: opts.seed,
    retry: !!retry,
    phase: opts.hasVideo ? 'ready' : 'running',
    lines,
    order,
    total,
    firstGapLine: order.length ? order[0] : -1,
    lastGapLine: order.length ? order[order.length - 1] : -1,
    cur: -1,
    active: null,
    waiting: false,
    replaying: false,
    replayKind: null,
    resumeAfterCard: false,
    lockUntilMs: 0,
    lastJumpMs: null,
    run: newRun(),
    wordLog: {},
    wordOrder: [],
    missedIds: {},
    answeredAt: {},
    echoed: {},
    textOrder: opts.hasVideo ? [] : order.slice(),
    textPos: 0,
    shareBefore: readableShare(song, knowledge),
    review: null,
    end: null,
  };
  return step(state, (w) => {
    if (opts.hasVideo) {
      w.commands.push({ type: 'pause' });
      return;
    }
    if (order.length) {
      w.s.cur = order[0];
      visit(w, w.s.cur);
      refreshActive(w, opts.nowMs);
    }
  });
}

/** After the countdown (video): the round runs from the start of the video, or (retry) from just before the first gap line. */
export function begin(state: RoundState): RoundStep {
  if (state.phase !== 'ready') return { state, commands: [], events: [] };
  return step(state, (w) => {
    w.s.phase = 'running';
    if (w.s.retry && w.s.firstGapLine >= 0) {
      const t = w.s.song.lines[w.s.firstGapLine].tMs ?? 0;
      w.commands.push({ type: 'seek', lyricMs: Math.max(0, t - RETRY_LEAD_MS) });
    } else {
      w.commands.push({ type: 'rewind' });
    }
    w.commands.push({ type: 'play' });
  });
}

// ---- the video clock ----

/** Feed it the lyric time every ~250 ms (video time minus the offset). The same state comes back when nothing changed. */
export function tick(state: RoundState, lyricMs: number, nowMs: number): RoundStep {
  if (state.phase !== 'running' || state.waiting || state.replaying || !state.hasVideo) return { state, commands: [], events: [] };
  return step(
    state,
    (w) => {
      const s = w.s;
      const li = lineAt(s.song.lines, lyricMs);
      let holding = false;
      if (s.cur >= 0 && hasOpen(s, s.cur)) {
        if (waitOn(s)) {
          // the line stays up until it has been fully sung: its end plus a grace
          const point = pausePoint(s.song, s.cur);
          if (point != null && lyricMs >= point) {
            s.waiting = true;
            s.lines[s.cur].sung = true;
            w.dirty = true;
            w.commands.push({ type: 'pause' });
            w.events.push({ type: 'yourTurn', li: s.cur });
            return;
          }
          holding = li >= s.cur;
        } else {
          const end = lineEnd(s.song, s.cur);
          if (end != null && lyricMs >= end) {
            leaveLine(w, s.cur);
            s.active = null;
            w.dirty = true;
          }
        }
      }
      // The song went back to just before this line (`resume`): a report from before that seek must not undo the step.
      const start = s.cur >= 0 ? s.song.lines[s.cur].tMs : null;
      if (li < s.cur && start != null && start - lyricMs <= RESUME_LEAD_MS + 400) holding = true;
      if (li !== s.cur && !holding) {
        if (s.cur >= 0 && hasOpen(s, s.cur)) leaveLine(w, s.cur);
        s.cur = li;
        if (li >= 0) visit(w, li);
        refreshActive(w, nowMs);
        w.dirty = true;
      }
      if (s.retry && !s.waiting && !s.replaying && s.cur >= 0 && !hasOpen(s, s.cur)) jumpToNextRetry(w, lyricMs, nowMs);
      if (s.lastGapLine >= 0 && s.lines[s.lastGapLine].visited && !hasOpen(s, s.lastGapLine)) {
        const lastEnd = lineEnd(s.song, s.lastGapLine);
        if (lastEnd != null && lyricMs >= lastEnd) doFinish(w);
      }
    },
    false,
  );
}

// ---- answering ----

/**
 * The learner picked button `n` of the active gap. `lyricMs` is the lyric time now (null in text mode, where the
 * judgement goes by the seconds since the gap opened). Ignored while the buttons are hidden (Listen before the pause)
 * or still showing the last answer (the reveal hold).
 */
export function answer(state: RoundState, n: number, lyricMs: number | null, nowMs: number): RoundStep {
  const a = state.active;
  if (state.phase !== 'running' || !a || !choicesVisible(state) || nowMs < state.lockUntilMs || !a.choices[n]) {
    return { state, commands: [], events: [] };
  }
  return step(state, (w) => {
    const s = w.s;
    const act = s.active as ActiveGap;
    const choice = act.choices[n];
    const li = act.li;
    const l = s.lines[li];
    const gap = l.gaps.find((g) => g.pi === act.pi) as GapRecord;
    const correctIndex = act.choices.findIndex((c) => c.correct);
    const wordId = act.piece.wordId as number;
    if (s.answeredAt[wordId] == null) s.answeredAt[wordId] = li;
    const holdMs = choice.correct ? (s.reduceMotion ? 0 : REVEAL_OK_MS) : REVEAL_MISS_MS;
    const info = { wordId, li, pi: gap.pi, piece: act.piece, choices: act.choices, picked: n, correctIndex, retry: gap.retry, holdMs };
    if (choice.correct) {
      const fraction = l.frozen != null ? l.frozen : fractionNow(s, li, lyricMs, nowMs);
      const judgement = judge(fraction, s.waiting);
      const hit = recordHit(s.run, judgement);
      s.run = hit.run;
      gap.status = 'right';
      gap.judgement = judgement;
      delete s.missedIds[wordId];
      recordWord(s, act.piece, true);
      if (judgement === 'good' && !s.waiting) s.wordLog[wordId].slow = true;
      w.events.push({ type: 'hit', judgement, points: hit.points, combo: s.run.combo, fever: s.run.combo >= FEVER_AT, ...info });
    } else {
      noteMiss(w, li, gap, 'miss', info);
    }
    s.lockUntilMs = nowMs + holdMs;
    const rest = l.gaps.some((g) => g.status === null);
    if (!rest && l.misses === 0) w.events.push({ type: 'lineClear', li });
    refreshActive(w, nowMs);
    if (!rest && s.waiting) s.resumeAfterCard = true;
  });
}

/** The learner tapped tile `n` of the line being built. A wrong one is only shaken off; the third one ends it. */
export function placeTile(state: RoundState, n: number, nowMs: number): RoundStep {
  const task = openTask(state);
  if (!task || task.kind !== 'order' || nowMs < state.lockUntilMs || task.tiles[n] === undefined || task.used.includes(n)) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const li = w.s.cur;
    const t = w.s.lines[li].task as LineTask;
    const ok = tileFits(w.s.song.lines[li], t, n);
    if (ok) t.used.push(n);
    else t.mistakes += 1;
    w.events.push({ type: 'tile', li, ok, tile: n });
    if (t.used.length === t.chunks.length || t.mistakes >= ORDER_MISTAKES) endTask(w, li, t, false);
  });
}

/** The learner picked meaning `n` of the line. */
export function pickSense(state: RoundState, n: number, nowMs: number): RoundStep {
  const task = openTask(state);
  if (!task || task.kind !== 'sense' || nowMs < state.lockUntilMs || task.options[n] === undefined) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const t = w.s.lines[w.s.cur].task as LineTask;
    t.picked = n;
    if (n !== t.correct) t.mistakes += 1;
    endTask(w, w.s.cur, t, false);
  });
}

/** Go on after the pause: play. */
export function resumePlay(state: RoundState): RoundStep {
  return step(state, (w) => resume(w));
}

/**
 * The last gap of a waiting line was answered and its word card is gone: after a miss, hear the full line once, then go
 * on; otherwise go on at once. Nothing happens unless the answer asked for it (`resumeAfterCard`).
 */
export function finishWait(state: RoundState): RoundStep {
  if (!state.resumeAfterCard || state.phase !== 'running') return { state, commands: [], events: [] };
  return step(state, (w) => {
    const l = w.s.lines[w.s.cur];
    if (l && l.misses > 0 && !l.replayed && w.s.hasVideo) {
      l.replayed = true;
      w.s.resumeAfterCard = false;
      playRange(w, w.s.cur, 'auto');
      return;
    }
    resume(w);
  });
}

// ---- replay ----

/**
 * "Replay line": no answer, no points, the combo stays. The speed of the first pass is frozen, so a replay is free.
 * Command: playRange; call `replayDone` when the player says the clip ended.
 */
export function replay(state: RoundState, lyricMs: number | null, nowMs: number): RoundStep {
  if (state.phase !== 'running' || !state.hasVideo || state.replaying || state.cur < 0) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const s = w.s;
    const l = s.lines[s.cur];
    if (l && !s.waiting && l.frozen == null && hasOpen(s, s.cur)) l.frozen = fractionNow(s, s.cur, lyricMs, nowMs);
    playRange(w, s.cur, 'manual');
  });
}

/** The replay clip ended: a line with an open gap is "Your turn" again, otherwise the video goes on. */
export function replayDone(state: RoundState): RoundStep {
  if (!state.replaying || state.phase !== 'running') return { state, commands: [], events: [] };
  return step(state, (w) => replayEnded(w));
}

// ---- text mode (no video) ----

/** Next line (only when this one has no open gap); after the last one the round ends. */
export function nextLine(state: RoundState, nowMs: number): RoundStep {
  if (state.phase !== 'running' || state.hasVideo || hasOpen(state, state.cur)) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const s = w.s;
    s.textPos += 1;
    if (s.textPos >= s.textOrder.length) {
      doFinish(w);
      return;
    }
    s.cur = s.textOrder[s.textPos];
    visit(w, s.cur);
    refreshActive(w, nowMs);
  });
}

/** Let go of the open gaps of this line (they count as missed). */
export function skipLine(state: RoundState): RoundStep {
  if (state.phase !== 'running' || state.hasVideo || !hasOpen(state, state.cur)) return { state, commands: [], events: [] };
  return step(state, (w) => {
    leaveLine(w, w.s.cur);
    w.s.active = null;
  });
}

// ---- echo ----

/**
 * The karaoke sweep passed an echo word (a word answered earlier in the round, met again in a later line): +20, once,
 * the combo is not touched. The screen decides when (the sweep, or at once in text mode); a piece that is no echo
 * is ignored.
 */
export function fireEcho(state: RoundState, li: number, pi: number): RoundStep {
  if (state.phase !== 'running' || !echoCandidates(state, li).includes(pi)) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const echo = recordEcho(w.s.run);
    w.s.run = echo.run;
    w.s.echoed[`${li}:${pi}`] = true;
    w.events.push({ type: 'echo', li, pi, points: ECHO_POINTS });
  });
}

// ---- finish and review ----

/** End the gaps part now (the last line was sung, or the learner left the video): the review, or the end. */
export function finish(state: RoundState): RoundStep {
  if (state.phase !== 'running') return { state, commands: [], events: [] };
  return step(state, (w) => doFinish(w));
}

/** Review: the learner picked button `n` (Meaning style: the gloss is the clue). No timer: the screen calls `reviewNext` after the hold. */
export function reviewAnswer(state: RoundState, n: number): RoundStep {
  const r = state.review;
  if (state.phase !== 'review' || !r || r.picked != null || !r.choices[n]) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const rv = w.s.review as ReviewState;
    rv.picked = n;
    rv.ok = !!rv.choices[n].correct;
    if (rv.ok) w.s.wordLog[rv.ids[rv.pos]].reviewed = true;
    w.events.push({ type: 'reviewAnswer', ok: rv.ok, picked: n, correctIndex: rv.correct, holdMs: rv.ok ? REVIEW_HOLD_OK_MS : REVIEW_HOLD_MISS_MS });
  });
}

/** The next review question after the hold, or the end after the last one. */
export function reviewNext(state: RoundState): RoundStep {
  const r = state.review;
  if (state.phase !== 'review' || !r || r.picked == null) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const rv = w.s.review as ReviewState;
    rv.pos += 1;
    if (rv.pos >= rv.ids.length) {
      toEnded(w);
      return;
    }
    buildReviewQuestion(w.s);
  });
}

/** Leave the review for the end screen. */
export function skipReview(state: RoundState): RoundStep {
  if (state.phase !== 'review') return { state, commands: [], events: [] };
  return step(state, (w) => toEnded(w));
}
