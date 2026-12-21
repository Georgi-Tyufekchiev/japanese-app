import {
  lineSpan,
  lineState,
  mulberry32,
  pieceState,
  type FeedLine,
  type FeedSong,
  type FuriganaPart,
  type Knowledge,
  type SongPiece,
} from './reelsFeed';

/**
 * The rules of the gap game (docs/songs.md 12): which words become gaps, the choices for a gap, a missed word coming
 * back, where the video waits, scoring, rank, Mix, Echo. A port of `prototypes/songs/c-gaps.js`. Pure and seeded
 * (never `Math.random`); every time is in ms on the lyric clock (the song's own time, before the offset). The song
 * shape is the Reels one (`FeedSong`); a line's key is its `i`, which is also its place in `song.lines`.
 */

// ---- seeded randomness ----

export type Seed = string | number;

function hashSeed(value: Seed): number {
  const s = String(value);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** A PRNG from any seed (a string is hashed): returns a function giving floats in [0, 1). */
export function rng(seed: Seed): () => number {
  return mulberry32(hashSeed(seed));
}

function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

const len = (text: string | null | undefined): number => Array.from(String(text ?? '')).length;

// ---- script classes ----

export type Script = 'kanji' | 'kata' | 'hira' | 'other';

const KANJI_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3005]/;
const HIRA_RE = /^[\u3041-\u309f]+$/;
const KATA_RE = /^[\u30a0-\u30ff\uff66-\uff9f]+$/;

/** 'kanji' (has a kanji), 'kata' (katakana only), 'hira' (hiragana only), or 'other'. A long mark ー or a dot is ignored. */
export function scriptOf(surface: string | null | undefined): Script {
  const s = String(surface ?? '');
  if (KANJI_RE.test(s)) return 'kanji';
  const bare = s.replace(/[\u30fc\u30fb]/g, '');
  if (HIRA_RE.test(bare)) return 'hira';
  if (KATA_RE.test(bare) || (bare === '' && s !== '')) return 'kata';
  return 'other';
}

/** A kana-only piece of 1 or 2 characters (a lone な, はい, ね): too easy or silly as a choice, and never a gap. */
export function isTiny(surface: string | null | undefined): boolean {
  const script = scriptOf(surface);
  return (script === 'hira' || script === 'kata') && len(surface) <= 2;
}

// ---- lines ----

const lineKey = (line: FeedLine, position: number): number => (typeof line.i === 'number' ? line.i : position);

function findLineIndex(song: FeedSong | null | undefined, li: number): number {
  const lines = song?.lines ?? [];
  for (let n = 0; n < lines.length; n++) {
    if (lineKey(lines[n], n) === li) return n;
  }
  return -1;
}

/** The line with key `li` (its `i`), or null. */
export function findLine(song: FeedSong | null | undefined, li: number): FeedLine | null {
  const at = findLineIndex(song, li);
  return at < 0 ? null : (song as FeedSong).lines[at];
}

const hasTime = (line: { tMs: number | null } | null | undefined): line is { tMs: number } =>
  !!line && typeof line.tMs === 'number' && Number.isFinite(line.tMs);

function isGapLine(line: FeedLine | null | undefined): boolean {
  return !!line && line.jp !== false && hasTime(line) && !!line.pieces && line.pieces.length > 0;
}

const groupKey = (line: FeedLine, position: number): number => (typeof line.firstIndex === 'number' ? line.firstIndex : lineKey(line, position));

// ---- gaps ----

export type GapLevel = 'one' | 'all';

/** Prefer a longer word (two letters or more) when the tier has one, then pick one with the PRNG. */
function pickFrom(tier: number[], line: FeedLine, rand: () => number): number {
  const long = tier.filter((p) => len(line.pieces[p].surface) >= 2);
  const from = long.length ? long : tier;
  return from[Math.floor(rand() * from.length)];
}

function clearCandidates(line: FeedLine, knowledge: Knowledge): number[] {
  const out: number[] = [];
  line.pieces.forEach((piece, p) => {
    if (piece.kind === 'word' && piece.wordId != null && piece.gloss && pieceState(piece, knowledge) === 'clear') out.push(p);
  });
  return out;
}

function chooseForLine(line: FeedLine, knowledge: Knowledge, level: GapLevel, rand: () => number): number[] {
  const st = lineState(line, knowledge);
  const ok = (p: number): boolean => !isTiny(line.pieces[p].surface);
  if (level === 'all') return st.learning.concat(st.barred).filter(ok).sort((a, b) => a - b);
  const tiers = [
    st.learning.filter(ok),
    st.state === 'near' ? st.barred.filter(ok) : [],
    st.barred.filter(ok),
    clearCandidates(line, knowledge).filter(ok),
  ];
  for (const tier of tiers) {
    if (tier.length) return [pickFrom(tier, line, rand)];
  }
  return [];
}

const sameWord = (a: SongPiece | undefined, b: SongPiece | undefined): boolean =>
  !!a && !!b && a.surface === b.surface && a.wordId === b.wordId;

/** line key -> piece indexes (ascending) of the gaps of that line. */
export type GapMap = Record<number, number[]>;

/**
 * The lines that have a gap (an object keyed by the line's `i`). Only Japanese lines with a time; only 'word' pieces with
 * a wordId; never grammar, punctuation, unknown or a tiny kana word. level 'one': at most one gap per line (a learning
 * word, then a new one in a near line, then any new one, then a known word with a gloss). level 'all': every learning and
 * new word. A repeat group gets the same gaps in every line.
 */
export function chooseGaps(song: FeedSong, knowledge: Knowledge, options?: { level?: GapLevel; seed?: Seed }): GapMap {
  const level: GapLevel = options?.level === 'all' ? 'all' : 'one';
  const seed = options?.seed ?? 0;
  const out: GapMap = {};
  const groups = new Map<number, { line: FeedLine; picked: number[] }>();
  song.lines.forEach((line, n) => {
    if (!isGapLine(line)) return;
    const key = groupKey(line, n);
    const rep = groups.get(key);
    let picked: number[];
    if (rep && rep.picked.every((p) => sameWord(line.pieces[p], rep.line.pieces[p]))) {
      picked = rep.picked.slice();
    } else {
      picked = chooseForLine(line, knowledge, level, rng(`${seed}:g${key}:${rep ? lineKey(line, n) : ''}`));
      if (!rep) groups.set(key, { line, picked });
    }
    if (picked.length) out[lineKey(line, n)] = picked;
  });
  return out;
}

// ---- choices ----

export interface Choice {
  surface: string;
  reading: string | null;
  furigana: FuriganaPart[] | null;
  gloss: string | null;
  wordId: number | null;
  correct: boolean;
  piece: SongPiece;
}

/**
 * Unique (by wordId and by surface) word pieces of the Japanese lines, in song order, without the answer. Never a single
 * kana; never a kana-only piece of 1-2 characters unless the answer is one too.
 */
function pool(song: FeedSong, answer: SongPiece): SongPiece[] {
  const seenSurface = new Set<string>([answer.surface]);
  const seenId = new Set<number>();
  if (answer.wordId != null) seenId.add(answer.wordId);
  const tinyOk = isTiny(answer.surface);
  const out: SongPiece[] = [];
  for (const line of song.lines) {
    if (line.jp === false) continue;
    for (const piece of line.pieces ?? []) {
      if (piece.kind !== 'word' || piece.wordId == null || !String(piece.surface || '').trim()) continue;
      if (seenSurface.has(piece.surface) || seenId.has(piece.wordId)) continue;
      if (isTiny(piece.surface) && (!tinyOk || len(piece.surface) < 2)) continue;
      seenSurface.add(piece.surface);
      seenId.add(piece.wordId);
      out.push(piece);
    }
  }
  return out;
}

/**
 * Up to `count` (3) other word pieces of the song, the likest first: the same script mix (kanji / katakana / hiragana),
 * then the nearest length; a seeded shuffle breaks ties. Never a word printed elsewhere in `line` (it would give itself away).
 */
export function distractorPieces(song: FeedSong, piece: SongPiece, seed: Seed, count?: number, line?: FeedLine | null): SongPiece[] {
  const rand = rng(`d:${seed}:${piece.wordId}:${piece.surface}`);
  const script = scriptOf(piece.surface);
  const size = len(piece.surface);
  const shown = new Set<string>();
  for (const p of line?.pieces ?? []) {
    if (p !== piece) shown.add(p.surface);
  }
  const ranked = shuffle(
    pool(song, piece).filter((p) => !shown.has(p.surface)),
    rand,
  ).map((p, order) => ({ p, miss: scriptOf(p.surface) === script ? 0 : 1, gap: Math.abs(len(p.surface) - size), order }));
  ranked.sort((a, b) => a.miss - b.miss || a.gap - b.gap || a.order - b.order);
  return ranked.slice(0, count == null ? 3 : Math.max(0, count)).map((r) => r.p);
}

export function distractors(song: FeedSong, piece: SongPiece, seed: Seed): string[] {
  return distractorPieces(song, piece, seed).map((p) => p.surface);
}

/** The answer and its distractors, shuffled (`size` choices at most, 4 by default). */
export function choicesFor(song: FeedSong, piece: SongPiece, seed: Seed, size?: number, line?: FeedLine | null): Choice[] {
  const rand = rng(`c:${seed}:${piece.wordId}:${piece.surface}`);
  const all = [piece].concat(distractorPieces(song, piece, seed, (size == null ? 4 : size) - 1, line));
  return shuffle(all, rand).map((p) => ({
    surface: p.surface,
    reading: p.reading ?? null,
    furigana: p.furigana ?? null,
    gloss: p.gloss ?? null,
    wordId: p.wordId,
    correct: p === piece,
    piece: p,
  }));
}

// ---- a missed word comes back ----

/**
 * The gaps of line `li` once the learner has missed some words: a later line that holds a missed wordId (a chorus
 * repeat) gets that word as its gap. level 'one': the missed word replaces the planned gap (a planned one that already
 * is a missed word stays; else the first, longer word wins); level 'all': it is added to the planned gaps. Without a
 * missed word the gaps stay as planned. `missed` is an array of wordIds or an object keyed by wordId. A new array.
 */
export function retryGaps(
  song: FeedSong,
  li: number,
  planned: readonly number[] | null | undefined,
  missed: readonly number[] | Readonly<Record<number, unknown>> | null | undefined,
  level?: GapLevel,
): number[] {
  const base = (planned ?? []).slice();
  const line = findLine(song, li);
  if (!line || !line.pieces || !missed) return base;
  const set = new Set<string>((Array.isArray(missed) ? (missed as readonly number[]) : Object.keys(missed)).map(String));
  const cands: number[] = [];
  line.pieces.forEach((piece, p) => {
    if (piece.kind === 'word' && piece.wordId != null && piece.gloss && set.has(String(piece.wordId)) && !isTiny(piece.surface)) cands.push(p);
  });
  if (!cands.length) return base;
  if (level === 'all') {
    for (const p of cands) {
      if (!base.includes(p)) base.push(p);
    }
    return base.sort((a, b) => a - b);
  }
  for (const b of base) {
    if (cands.includes(b)) return [b];
  }
  const long = cands.filter((p) => len(line.pieces[p].surface) >= 2);
  return [(long.length ? long : cands)[0]];
}

// ---- learning helpers ----

/**
 * A short gloss for under a word: the first sense (up to ; , / or a bracket), at most `max` characters (an ellipsis
 * when cut). Not `shortGloss` of reelsFeed: that one has no limit and keeps a slash.
 */
export function shortGlossMax(gloss: string | null | undefined, max?: number): string {
  const limit = max || 16;
  const first = String(gloss ?? '')
    .split(/[;,/(]/)[0]
    .trim();
  if (!first) return '';
  const chars = Array.from(first);
  return chars.length <= limit ? first : `${chars.slice(0, limit - 1).join('').trim()}\u2026`;
}

/** Whole percent of the song's Japanese lines that are open (nothing new in them) for this knowledge. */
export function readableShare(song: FeedSong | null | undefined, knowledge: Knowledge): number {
  let total = 0;
  let open = 0;
  for (const line of song?.lines ?? []) {
    if (!line || line.jp === false || !line.pieces || !line.pieces.length) continue;
    total++;
    if (lineState(line, knowledge).state === 'open') open++;
  }
  return total ? Math.round((open / total) * 100) : 0;
}

// ---- line end, where the video waits, the replay window (ms on the lyric clock) ----

/** The end of line `li`: the next later timed line (6 s after the last one); null for a line without a time or an unknown line. */
export function lineEnd(song: FeedSong | null | undefined, li: number): number | null {
  const at = findLineIndex(song, li);
  if (at < 0) return null;
  const span = lineSpan((song as FeedSong).lines, at);
  return span ? span.endMs : null;
}

export const GRACE_MS = 500; // the line may be sung a little past the next line's timestamp
export const MIN_AFTER_START_MS = 1200; // never wait this soon after a line begins
export const REPLAY_LEAD_MS = 400; // a replay starts a little before the line
const BEFORE_NEXT_MS = 50;

/**
 * The lyric time at which "Wait for me" pauses after line `li`: the line's end plus a 0.5 s grace, so the whole line
 * has been sung. If the line after the next one starts before that, pause just before it (50 ms). Never sooner than
 * 1.2 s after the line began. null for a line without a time.
 */
export function pausePoint(song: FeedSong, li: number): number | null {
  const line = findLine(song, li);
  if (!line || !hasTime(line)) return null;
  const end = lineEnd(song, li);
  if (end == null) return null;
  let point = end + GRACE_MS;
  let after: number | null = null;
  for (const l of song.lines) {
    if (hasTime(l) && l.tMs > end && (after == null || l.tMs < after)) after = l.tMs;
  }
  if (after != null && after < point) point = after - BEFORE_NEXT_MS;
  return Math.max(point, line.tMs + MIN_AFTER_START_MS);
}

/** { fromMs, toMs } for "Replay line": from 0.4 s before the line to where the video would wait. */
export function replayRange(song: FeedSong, li: number): { fromMs: number; toMs: number } | null {
  const line = findLine(song, li);
  const toMs = pausePoint(song, li);
  if (!line || !hasTime(line) || toMs == null) return null;
  return { fromMs: Math.max(0, line.tMs - REPLAY_LEAD_MS), toMs };
}

// ---- scoring (rhythm-game style) ----

export type Judgement = 'perfect' | 'great' | 'good';
export const BASE_POINTS: Readonly<Record<Judgement, number>> = { perfect: 300, great: 200, good: 100 };
export const JUDGE_NAMES: Readonly<Record<Judgement, string>> = { perfect: 'Perfect', great: 'Great', good: 'Good' };
export const FEVER_AT = 10;
export const ECHO_POINTS = 20;

/**
 * Judgement from how much of the line had passed when the answer came (0 = at its start, 1 = at its end): up to 40%
 * Perfect, up to 75% Great, the rest Good. After waiting at the line end it is just Good.
 */
export function judge(fraction: number | null | undefined, waited: boolean): Judgement {
  if (waited) return 'good';
  const f = typeof fraction === 'number' && Number.isFinite(fraction) ? fraction : 1;
  if (f <= 0.4) return 'perfect';
  if (f <= 0.75) return 'great';
  return 'good';
}

/** x1, x2 from a combo of 10, x3 from 25, x4 from 50. */
export function multiplier(combo: number): number {
  return combo >= 50 ? 4 : combo >= 25 ? 3 : combo >= FEVER_AT ? 2 : 1;
}

/** Points for a hit; `comboAfter` is the combo including this hit. */
export function points(judgement: Judgement, comboAfter: number): number {
  return (BASE_POINTS[judgement] || 0) * multiplier(comboAfter);
}

export interface Run {
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  echo: number;
}

export function newRun(): Run {
  return { score: 0, combo: 0, maxCombo: 0, perfect: 0, great: 0, good: 0, miss: 0, echo: 0 };
}

/** A hit: the new run and the points it earned (the run given is not changed). */
export function recordHit(run: Run, judgement: Judgement): { run: Run; points: number } {
  if (!BASE_POINTS[judgement]) throw new Error(`Bad judgement: ${String(judgement)}`);
  const combo = run.combo + 1;
  const earned = points(judgement, combo);
  return {
    run: { ...run, combo, maxCombo: Math.max(run.maxCombo, combo), [judgement]: run[judgement] + 1, score: run.score + earned },
    points: earned,
  };
}

/** A miss (wrong or let go) breaks the combo. */
export function recordMiss(run: Run): Run {
  return { ...run, combo: 0, miss: run.miss + 1 };
}

/** An echo (a word answered earlier in this round, met again in a later line): +20, the combo is not touched. */
export function recordEcho(run: Run): { run: Run; points: number } {
  return { run: { ...run, echo: (run.echo || 0) + 1, score: run.score + ECHO_POINTS }, points: ECHO_POINTS };
}

type Counts = Pick<Run, 'perfect' | 'great' | 'good' | 'miss'>;
const hits = (run: Counts): number => run.perfect + run.great + run.good;

/** Whole percent of the answered gaps that were right (0 with none). */
export function accuracy(run: Counts): number {
  const total = hits(run) + run.miss;
  return total ? Math.round((hits(run) / total) * 100) : 0;
}

export type Rank = 'S' | 'A' | 'B' | 'C';

/** S: every gap Perfect or Great. A: 90% or more. B: 75% or more. C: below. */
export function rank(run: Counts): Rank {
  const total = hits(run) + run.miss;
  if (!total) return 'C';
  if (run.miss === 0 && run.good === 0) return 'S';
  const h = hits(run);
  if (h * 100 >= 90 * total) return 'A';
  if (h * 100 >= 75 * total) return 'B';
  return 'C';
}

const PENTATONIC = [0, 2, 4, 7, 9];

/** Frequency (Hz) of the hit sound: steps up a major pentatonic scale with the combo, two octaves at most. */
export function hitFrequency(combo: number): number {
  const n = Math.min(Math.max((combo || 1) - 1, 0), 9);
  const semis = PENTATONIC[n % 5] + 12 * Math.floor(n / 5);
  return 261.63 * Math.pow(2, semis / 12);
}

/** Does this score beat the saved best for the song and level? */
export function isNewBest(score: number, previousBest?: number | null): boolean {
  return score > 0 && score > (previousBest || 0);
}

// ---- Mix mode: which type each gap line asks ----

export type GapType = 'read' | 'meaning' | 'listen';
export const MIX_TYPES: readonly GapType[] = ['read', 'meaning', 'listen'];

/**
 * `count` types for Mix mode, in order, from `allowed` (default Read / Meaning / Listen; without a video pass
 * ['read', 'meaning']). Seeded; it rotates (the same type again is less likely than a change) and never gives the same
 * type 3 times in a row.
 */
export function mixTypes(count: number, seed: Seed, allowed?: readonly GapType[] | null): GapType[] {
  let types = (allowed && allowed.length ? allowed : MIX_TYPES).filter((t) => MIX_TYPES.includes(t));
  if (!types.length) types = MIX_TYPES.slice();
  const rand = rng(`mix:${seed}`);
  const out: GapType[] = [];
  for (let n = 0; n < count; n++) {
    const prev = out[n - 1];
    const banned = n >= 2 && out[n - 2] === prev ? prev : null;
    const weights: number[] = types.map((t) => (types.length === 1 ? 1 : t === banned ? 0 : t === prev ? 1 : 3));
    const sum = weights.reduce((a, b) => a + b, 0);
    let roll = rand() * sum;
    let pick = -1;
    for (let m = 0; m < types.length; m++) {
      if (weights[m] <= 0) continue;
      pick = m; // the last allowed one, if rounding leaves the roll at the end
      roll -= weights[m];
      if (roll < 0) break;
    }
    out.push(types[pick]);
  }
  return out;
}

// ---- Retry my misses ----

export type GapStatus = 'right' | 'miss' | 'late' | null;

/**
 * `lineGaps`: { lineIndex: [{ pi, status }] } after a round. Returns { lineIndex: [pi, ...] } for the gaps that were
 * missed (wrong, or let go), only for lines that had one, pi ascending. Empty when nothing was missed.
 */
export function missedPlan(lineGaps: Readonly<Record<number, readonly { pi: number; status: GapStatus }[] | null | undefined>> | null | undefined): GapMap {
  const out: GapMap = {};
  for (const key of Object.keys(lineGaps ?? {})) {
    const li = Number(key);
    const picks = (lineGaps?.[li] ?? [])
      .filter((gp) => !!gp && (gp.status === 'miss' || gp.status === 'late'))
      .map((gp) => gp.pi)
      .sort((a, b) => a - b);
    if (picks.length) out[li] = picks;
  }
  return out;
}

// ---- Echo: a word answered earlier in the round, met again ----

/**
 * Piece indexes of `line` (number `li`) that are an echo: a word piece whose wordId was answered in an EARLIER line
 * (`answeredAt`: wordId -> line index), not a gap of this line (`gapPis`), not a tiny kana word. Every occurrence counts.
 */
export function echoPieces(
  line: FeedLine | null | undefined,
  li: number,
  answeredAt: Readonly<Record<number, number>> | null | undefined,
  gapPis?: readonly number[] | null,
): number[] {
  const out: number[] = [];
  if (!line || !line.pieces || !answeredAt) return out;
  line.pieces.forEach((piece, p) => {
    if (piece.kind !== 'word' || piece.wordId == null || isTiny(piece.surface)) return;
    if (gapPis && gapPis.includes(p)) return;
    const at = answeredAt[piece.wordId];
    if (typeof at === 'number' && at < li) out.push(p);
  });
  return out;
}

// ---- where a line may wrap ----

/**
 * Groups the piece indexes of a line into wrap units: grammar and punctuation stay with the piece before them, so a
 * line only wraps between words (never leaving a particle or a comma alone at the start of a row).
 */
export function wrapUnits(pieces: readonly { kind: string }[] | null | undefined): number[][] {
  const units: number[][] = [];
  (pieces ?? []).forEach((piece, i) => {
    const glue = !!piece && (piece.kind === 'grammar' || piece.kind === 'punct');
    if (glue && units.length) units[units.length - 1].push(i);
    else units.push([i]);
  });
  return units;
}
