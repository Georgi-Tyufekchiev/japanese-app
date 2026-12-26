import {
  chooseGaps,
  choicesFor,
  isNewBest,
  lineEnd,
  missedPlan,
  pausePoint,
  percentRight,
  readableShare,
  replayRange,
  retryGaps,
  type Choice,
  type GapLevel,
  type GapMap,
  type GapStatus,
  type Seed,
} from './gapGame';
import { lineTask, mixTasks, ORDER_MISTAKES, taskRight, tileFits, type LineTask, type TaskKind } from './gapTasks';
import { mayAsk } from './learningEvidence';
import { lineAt, type FeedSong, type Knowledge, type SongPiece } from './reelsFeed';
import { hasJapanese, normaliseRepeat } from './songLines';

/**
 * One round of the gap game as a pure reducer (docs/songs.md 12.3): a port of the state machine of
 * `prototypes/songs/c-game.js`. Every function takes a `RoundState` and returns `{ state, commands, events }`: the
 * new state (the one given is never changed; when nothing happened the very same object comes back), the commands the
 * screen sends to the player, and the events it turns into sound and haptics. The screen only renders the state,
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
export const GO_ON_MS = 500; // answered at the pause, the line is sung again this soon (plus the reveal hold), under the card
export const RESUME_LEAD_MS = 600; // Wait for me turned off while waiting: the song goes on from this long before the next line
export const REVEAL_OK_MS = 320; // the buttons show right / wrong for this long (0 with Reduce Motion for a right one)
export const REVEAL_MISS_MS = 650;
export const REVIEW_HOLD_OK_MS = 700; // after a review answer, until reviewNext
export const REVIEW_HOLD_MISS_MS = 1300;
export const COUNTDOWN_STEP_MS = 800; // 3, 2, 1, then begin()
export const REVIEW_MAX = 10;
export const REVIEW_CHOICES = 3;
export const RETRY_LEAD_MS = 1500; // a retry round starts, and jumps, this far before the line
export const RETRY_JUMP_MIN_AHEAD_MS = 4000; // jump only when the next line is further away than this
export const RETRY_JUMP_THROTTLE_MS = 1500;
/** After a seek back to a line's start, a position from just before the line's end to this far past it is from before the seek. */
const STALE_BEFORE_END_MS = 100;
const STALE_PAST_END_MS = 1500;
/** After going to another line, a position outside it is from before the seek, for this long at most. */
const STEP_SETTLE_MS = 1500;

// ---- types ----

export type Phase = 'ready' | 'running' | 'review' | 'ended';

export interface GapRecord {
  pi: number;
  status: GapStatus;
  /** a missed word that came back into this line (it was not in the plan) */
  retry: boolean;
}

export interface LineRecord {
  visited: boolean;
  misses: number;
  gaps: GapRecord[];
  /** a line task: the whole line is asked instead of a gap (`gaps` is empty then) */
  task: LineTask | null;
  /** everything asked here is answered and the song waits: 'due' until the line is sung again from its start, then 'done' */
  again: 'due' | 'done' | null;
  /** the video waited at the line's end */
  sung: boolean;
}

export interface ActiveGap {
  li: number;
  pi: number;
  piece: SongPiece;
  choices: Choice[];
  retry: boolean;
}

export interface WordLogEntry {
  piece: SongPiece;
  /** the last answer for this word was right */
  got: boolean;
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
  /** gaps and lines answered right, out of all that were asked (the let go ones too) */
  right: number;
  asked: number;
  /** no gap was missed */
  perfectRun: boolean;
  /** readableShare when the round started; the screen computes the one after Keep with `readableShare` */
  shareBefore: number;
  /** every word met, the missed ones first, then in the order they came (the reviewed flag fills in with the review) */
  words: WordResult[];
  /** words whose last answer was right (the screen counts a meet for the saved ones among them) */
  rightWordIds: number[];
}

export interface RetryPlan {
  plan: GapMap;
  /** the line tasks missed */
  tasks: Record<number, TaskKind>;
}

/** How the round stands: answered right, and missed (wrong or let go). */
export interface Run {
  right: number;
  miss: number;
}

export interface RoundState {
  songId: string;
  song: FeedSong;
  level: GapLevel;
  /** the learner's "Wait for me" (a line task waits anyway, with a video) */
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
  /** the furthest line the round has been on */
  reached: number;
  active: ActiveGap | null;
  waiting: boolean;
  /** a Replay clip of a line with something still open is running */
  replaying: boolean;
  /**
   * the line sought to its start, to be heard again; `landed`: the video has reported from there; `until`: the learner went
   * to it from another line (`goToLine`), and until then a position outside it is an old one
   */
  hearing: { li: number; landed: boolean; until?: number } | null;
  /** the last gap of a waiting line was answered: after GO_ON_MS, call finishWait */
  resumeAfterCard: boolean;
  /** answers are ignored until then (the reveal hold) */
  lockUntilMs: number;
  lastJumpMs: number | null;
  run: Run;
  wordLog: Record<number, WordLogEntry>;
  wordOrder: number[];
  /** words missed and not yet answered right: they come back in a later line */
  missedIds: Record<number, true>;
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
  | ({ type: 'hit' } & AnswerInfo)
  | ({ type: 'miss'; reason: 'wrong' | 'late' } & AnswerInfo)
  /** A tile of a line task was placed, or was not the next one. */
  | { type: 'tile'; li: number; ok: boolean; tile: number }
  /** A line task is over; not `right`: missed (`late`: the song went on without an answer). */
  | { type: 'task'; li: number; right: boolean; late: boolean; holdMs: number }
  | { type: 'lineClear'; li: number }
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
  level: GapLevel;
  wait: boolean;
  hasVideo: boolean;
  seed: Seed;
  /** from `retryPlan` of the round before: only the missed gaps */
  retry?: RetryPlan | null;
  /** the lines in English by a person's hand, by line index, for the line meanings */
  english?: Readonly<Record<number, string>> | null;
  reduceMotion?: boolean;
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

/** The line task the round is on and that is not answered yet, or null. */
export function openTask(state: RoundState): LineTask | null {
  const l = state.phase === 'running' && state.cur >= 0 ? state.lines[state.cur] : undefined;
  return l?.visited && l.task && l.task.status === null ? l.task : null;
}

/** "Wait for me" is on, or the line is a line task with a video: the song must wait so the line can be answered after it was heard. */
export function waitOn(state: RoundState): boolean {
  return state.wait || (state.hasVideo && state.cur >= 0 && !!state.lines[state.cur]?.task);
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

/**
 * The lines the round has been on that may be looked at in the breakdown: never one with a gap or a task not
 * answered (seen or passed by), nor one that reads the same as such a line (a chorus), which would give the answer away.
 */
export function pastLines(state: RoundState): number[] {
  if (state.phase !== 'running' || state.cur < 0) return [];
  const { lines } = state.song;
  const last = Math.max(state.cur, state.reached);
  const hidden = new Set<string>();
  for (let li = 0; li <= last; li++) if (lineOpen(state, li)) hidden.add(normaliseRepeat(lines[li].text));
  const past: number[] = [];
  for (let li = 0; li <= last; li++) {
    const line = lines[li];
    if (hidden.has(normaliseRepeat(line.text)) || !line.pieces.some((piece) => hasJapanese(piece.surface))) continue;
    past.push(li);
  }
  return past;
}

/**
 * The line before or after the one the round is on, for `goToLine`; null: there is none. With a video every sung line up to
 * the last asked one (in a retry round only the asked ones); without one the lines with something asked.
 */
export function stepTarget(state: RoundState, dir: -1 | 1): number | null {
  if (state.phase !== 'running') return null;
  if (!state.hasVideo) return state.textOrder[state.textPos + dir] ?? null;
  const { lines } = state.song;
  const from = state.cur >= 0 ? (lines[state.cur].tMs ?? null) : -Infinity;
  if (from === null) return null;
  const fits = (li: number): boolean => {
    const t = lines[li]?.tMs;
    if (typeof t !== 'number' || (dir > 0 ? t <= from : t >= from)) return false;
    // of two lines at one time only the later one is ever sung
    return state.retry || (lines[li].text.trim() !== '' && lineAt(lines, t) === li);
  };
  const all = state.retry ? state.order : lines.map((_, li) => li).filter((li) => li <= state.lastGapLine);
  return (dir > 0 ? all.find(fits) : all.findLast(fits)) ?? null;
}

/** The gaps missed (wrong or let go) in this round, for `startRound({ retry })`; null when nothing was missed. */
export function retryPlan(state: RoundState): RetryPlan | null {
  const lineGaps: Record<number, GapRecord[]> = {};
  const tasks: Record<number, TaskKind> = {};
  for (const k of Object.keys(state.lines)) {
    lineGaps[Number(k)] = state.lines[Number(k)].gaps;
    const task = state.lines[Number(k)].task;
    if (task?.status === 'miss' || task?.status === 'late') tasks[Number(k)] = task.kind;
  }
  const plan = missedPlan(lineGaps);
  for (const k of Object.keys(tasks)) plan[Number(k)] = [];
  return Object.keys(plan).length ? { plan, tasks } : null;
}

/**
 * The share right this round, whether it is to be saved as the song's best, and whether it beats one that was saved (the
 * first round of a song beats nothing). A retry round is a part of the song: no best.
 */
export function bestResult(end: EndSummary, previousBest?: number | null): { percent: number; save: boolean; isNew: boolean } {
  const percent = percentRight(end.right, end.asked);
  const save = !end.retry && isNewBest(percent, previousBest);
  return { percent, save, isNew: save && previousBest != null };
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
    l.gaps = next.map((pi) => ({ pi, status: null, retry: !planned.includes(pi) }));
  }
}

/** The learner came back to a line the song had passed without an answer: it is asked again. A wrong answer stays one. */
function reopen(w: Work, li: number): void {
  const l = w.s.lines[li];
  if (!l) return;
  const late = l.gaps.filter((g) => g.status === 'late');
  for (const g of late) g.status = null;
  let back = late.length;
  if (l.task?.status === 'late') {
    l.task.status = null;
    back += 1;
  }
  if (back === 0) return;
  l.misses -= back;
  w.s.run.miss -= back;
  w.dirty = true;
}

/** The round is on line `li` now. */
function enter(w: Work, li: number): void {
  w.s.cur = li;
  w.s.reached = Math.max(w.s.reached, li);
  if (li >= 0) {
    reopen(w, li);
    visit(w, li);
  }
  refreshActive(w);
  w.dirty = true;
}

function refreshActive(w: Work): void {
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
    retry: gap.retry,
  };
}

function recordWord(s: RoundState, piece: SongPiece, got: boolean): void {
  const id = piece.wordId as number;
  const entry = s.wordLog[id];
  if (!entry) {
    s.wordLog[id] = { piece, got, reviewed: false };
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
  s.run.miss += 1;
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

/** Everything asked on line `li` was just answered: with a video that waits for the learner it is sung once more. */
function noteAnswered(w: Work, li: number): void {
  const s = w.s;
  const l = s.lines[li];
  if (s.hasVideo && waitOn(s) && l.again === null) l.again = 'due';
  if (s.waiting) s.resumeAfterCard = true;
}

/** A line task is over: right, or a miss. */
function endTask(w: Work, li: number, task: LineTask, late: boolean): void {
  const s = w.s;
  const right = !late && taskRight(task);
  task.status = right ? 'right' : late ? 'late' : 'miss';
  if (right) {
    s.run.right += 1;
  } else {
    s.run.miss += 1;
    s.lines[li].misses += 1;
  }
  const holdMs = late ? 0 : right ? (s.reduceMotion ? 0 : REVEAL_OK_MS) : REVEAL_MISS_MS;
  w.events.push({ type: 'task', li, right, late, holdMs });
  if (right && task.mistakes === 0) w.events.push({ type: 'lineClear', li });
  if (!late) noteAnswered(w, li);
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

/**
 * Wait for me was turned off while the song waits: it goes on. It stopped a little inside the next line, so it goes back
 * to just before that one: played on from there, the line's start would be missing. After the last gap line nothing
 * follows that has to be heard whole.
 */
function resume(w: Work): void {
  const s = w.s;
  s.waiting = false;
  s.replaying = false;
  s.resumeAfterCard = false;
  const l = s.lines[s.cur];
  if (l?.again === 'due') l.again = null;
  w.dirty = true;
  if (!s.hasVideo) return;
  const end = lineEnd(s.song, s.cur);
  if (end != null && s.cur !== s.lastGapLine) w.commands.push({ type: 'seek', lyricMs: Math.max(0, end - RESUME_LEAD_MS) });
  w.commands.push({ type: 'play' });
}

/** The current line is sung again from its start, and the song plays on from there: no clip, no pause at its end. */
function singAgain(w: Work): void {
  const s = w.s;
  s.waiting = false;
  s.replaying = false;
  s.resumeAfterCard = false;
  w.dirty = true;
  const l = s.lines[s.cur];
  if (l) l.again = 'done';
  const range = replayRange(s.song, s.cur);
  if (range) {
    s.hearing = { li: s.cur, landed: false };
    w.commands.push({ type: 'seek', lyricMs: range.fromMs });
  }
  w.commands.push({ type: 'play' });
}

function jumpToNextRetry(w: Work, lyricMs: number, nowMs: number): void {
  const s = w.s;
  if (s.lastJumpMs != null && nowMs - s.lastJumpMs < RETRY_JUMP_THROTTLE_MS) return;
  const next = s.order.find((li) => li > s.cur);
  if (next == null) return;
  const t = s.song.lines[next].tMs;
  if (typeof t !== 'number' || t - lyricMs < RETRY_JUMP_MIN_AHEAD_MS) return;
  s.lastJumpMs = nowMs;
  w.dirty = true;
  w.commands.push({ type: 'seek', lyricMs: Math.max(0, t - RETRY_LEAD_MS) });
}

/** Plays the current line, with something still open on it, as a clip (0.6 s before it to 0.3 s after). */
function playRange(w: Work, li: number): void {
  const range = replayRange(w.s.song, li);
  if (!range) return;
  w.dirty = true;
  w.s.replaying = true;
  w.s.hearing = null;
  w.commands.push({ type: 'playRange', fromMs: range.fromMs, toMs: range.toMs });
}

function endWords(s: RoundState): WordResult[] {
  const words = s.wordOrder.map((id) => ({ wordId: id, ...s.wordLog[id] }));
  // a stable sort: the missed first, the rest in the order they came
  return words.map((x, n) => ({ x, n })).sort((a, b) => Number(a.x.got) - Number(b.x.got) || a.n - b.n).map((r) => r.x);
}

/** The review shows a word's meaning and asks for the word: only where the line said which meaning it is. */
export const reviewable = (piece: SongPiece): boolean => mayAsk(piece, 'clue');

const reviewChoices = (s: RoundState, piece: SongPiece): Choice[] => choicesFor(s.song, piece, `rv:${s.seed}:${piece.wordId}`, REVIEW_CHOICES, null, true);

function reviewIds(s: RoundState): number[] {
  return s.wordOrder.filter((id) => !s.wordLog[id].got && reviewable(s.wordLog[id].piece) && reviewChoices(s, s.wordLog[id].piece).length > 1).slice(0, REVIEW_MAX);
}

function buildReviewQuestion(s: RoundState): void {
  const r = s.review as ReviewState;
  const piece = s.wordLog[r.ids[r.pos]].piece;
  r.choices = reviewChoices(s, piece);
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
  // the lines the learner went past without answering count as missed, without a sound each
  const heard = w.events.length;
  for (const li of s.order) if (s.lines[li].visited) leaveLine(w, li);
  w.events.length = heard;
  if (s.hasVideo) w.commands.push({ type: 'pause' });
  s.waiting = false;
  s.replaying = false;
  s.hearing = null;
  s.resumeAfterCard = false;
  s.active = null;
  s.end = {
    retry: s.retry,
    right: s.run.right,
    asked: s.run.right + s.run.miss,
    perfectRun: s.run.miss === 0,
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
  const tasks = retry ? {} : mixTasks(song, order, english, opts.seed);
  const lines: Record<number, LineRecord> = {};
  let total = 0;
  order.forEach((li) => {
    const again = retry?.tasks?.[li];
    const task = again ? lineTask(song, li, again, english, opts.seed) : (tasks[li] ?? null);
    lines[li] = {
      visited: false,
      misses: 0,
      gaps: task ? [] : map[li].map((pi) => ({ pi, status: null, retry: false })),
      task,
      again: null,
      sung: false,
    };
    total += task ? 1 : map[li].length;
  });
  const state: RoundState = {
    songId: song.slug,
    song,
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
    reached: -1,
    active: null,
    waiting: false,
    replaying: false,
    hearing: null,
    resumeAfterCard: false,
    lockUntilMs: 0,
    lastJumpMs: null,
    run: { right: 0, miss: 0 },
    wordLog: {},
    wordOrder: [],
    missedIds: {},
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
    if (order.length) enter(w, order[0]);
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
      if (s.hearing && !s.hearing.landed) {
        const end = lineEnd(s.song, s.hearing.li);
        if (s.hearing.until !== undefined) {
          const from = replayRange(s.song, s.hearing.li)?.fromMs ?? 0;
          if (nowMs < s.hearing.until && (lyricMs < from - STALE_PAST_END_MS || (end != null && lyricMs >= end))) return;
        } else if (end != null && lyricMs >= end - STALE_BEFORE_END_MS && lyricMs < end + STALE_PAST_END_MS) return;
        s.hearing = { ...s.hearing, landed: true };
        w.dirty = true;
      }
      const rec = s.lines[s.cur];
      if (rec?.again === 'due') {
        if (!waitOn(s)) {
          rec.again = null;
          w.dirty = true;
        } else {
          // answered while it was still being sung: it is sung to its end first
          const end = lineEnd(s.song, s.cur);
          if (end != null && lyricMs >= end) {
            singAgain(w);
            return;
          }
        }
      }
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
      // The song went back to just before this line (`singAgain`, `resume`): the line before it is not come back to.
      const start = s.cur >= 0 ? s.song.lines[s.cur].tMs : null;
      if (li < s.cur && start != null && start - lyricMs <= RESUME_LEAD_MS + 400) holding = true;
      if (li !== s.cur && !holding) {
        if (s.cur >= 0 && hasOpen(s, s.cur)) leaveLine(w, s.cur);
        s.hearing = null;
        enter(w, li);
      }
      // not before a line sung again has come to its end (`hearing` goes when the next line starts)
      if (s.retry && !s.waiting && !s.replaying && !s.hearing && s.cur >= 0 && !hasOpen(s, s.cur) && s.lines[s.cur]?.again !== 'due') jumpToNextRetry(w, lyricMs, nowMs);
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
 * The learner picked button `n` of the active gap. Ignored while the buttons are still
 * showing the last answer (the reveal hold).
 */
export function answer(state: RoundState, n: number, nowMs: number): RoundStep {
  const a = state.active;
  if (state.phase !== 'running' || !a || nowMs < state.lockUntilMs || !a.choices[n]) {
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
    const holdMs = choice.correct ? (s.reduceMotion ? 0 : REVEAL_OK_MS) : REVEAL_MISS_MS;
    const info = { wordId, li, pi: gap.pi, piece: act.piece, choices: act.choices, picked: n, correctIndex, retry: gap.retry, holdMs };
    if (choice.correct) {
      s.run.right += 1;
      gap.status = 'right';
      delete s.missedIds[wordId];
      recordWord(s, act.piece, true);
      w.events.push({ type: 'hit', ...info });
    } else {
      noteMiss(w, li, gap, 'miss', info);
    }
    s.lockUntilMs = nowMs + holdMs;
    const rest = l.gaps.some((g) => g.status === null);
    if (!rest && l.misses === 0) w.events.push({ type: 'lineClear', li });
    refreshActive(w);
    if (!rest) noteAnswered(w, li);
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
 * The last gap of a waiting line was answered, a moment ago: the line is heard once more and the song plays on. Nothing
 * happens unless the answer asked for it (`resumeAfterCard`).
 */
export function finishWait(state: RoundState): RoundStep {
  if (!state.resumeAfterCard || state.phase !== 'running') return { state, commands: [], events: [] };
  return step(state, (w) => {
    if (w.s.lines[w.s.cur]?.again === 'due' && waitOn(w.s)) singAgain(w);
    else resume(w);
  });
}

// ---- replay ----

/**
 * "Replay line". With something still open: the line as a clip; call `replayDone` when the player says it ended.
 * Otherwise the song goes back to the line's start and plays on.
 */
export function replay(state: RoundState): RoundStep {
  if (state.phase !== 'running' || !state.hasVideo || state.replaying || state.cur < 0) return { state, commands: [], events: [] };
  return step(state, (w) => {
    if (hasOpen(w.s, w.s.cur)) playRange(w, w.s.cur);
    else singAgain(w);
  });
}

/**
 * The replay clip ended: a line with an open gap is "Your turn" again. Answered during the clip, the line is heard again
 * as any answered line is (without Wait for me the song just goes on).
 */
export function replayDone(state: RoundState): RoundStep {
  if (!state.replaying || state.phase !== 'running') return { state, commands: [], events: [] };
  return step(state, (w) => {
    const s = w.s;
    s.replaying = false;
    if (hasOpen(s, s.cur)) {
      s.waiting = true;
      w.events.push({ type: 'yourTurn', li: s.cur });
    } else if (s.lines[s.cur]?.again === 'due' && waitOn(s)) {
      singAgain(w);
    } else {
      resume(w);
    }
  });
}

// ---- another line ----

/**
 * The learner goes one line back or on (`stepTarget`). The line plays from its start: an answered one is only sung and the
 * song goes on, one with something open is asked as ever. The line left keeps its open gaps: they are asked when it is come
 * back to, and count as missed only at the end of the round.
 */
export function goToLine(state: RoundState, dir: -1 | 1, nowMs: number): RoundStep {
  const li = stepTarget(state, dir);
  if (li === null) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const s = w.s;
    const left = s.lines[s.cur];
    if (left?.again === 'due') left.again = 'done';
    s.waiting = false;
    s.replaying = false;
    s.resumeAfterCard = false;
    s.lockUntilMs = 0;
    enter(w, li);
    if (!s.hasVideo) {
      s.textPos += dir;
      return;
    }
    s.hearing = { li, landed: false, until: nowMs + STEP_SETTLE_MS };
    w.commands.push({ type: 'seek', lyricMs: replayRange(s.song, li)?.fromMs ?? 0 }, { type: 'play' });
  });
}

// ---- text mode (no video) ----

/** Next line (only when this one has no open gap); after the last one the round ends. */
export function nextLine(state: RoundState): RoundStep {
  if (state.phase !== 'running' || state.hasVideo || hasOpen(state, state.cur)) return { state, commands: [], events: [] };
  return step(state, (w) => {
    const s = w.s;
    s.textPos += 1;
    if (s.textPos >= s.textOrder.length) {
      doFinish(w);
      return;
    }
    enter(w, s.textOrder[s.textPos]);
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
