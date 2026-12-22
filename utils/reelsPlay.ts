import { AUTO_OFFSET_MIN_MS, autoOffsetMs, clipSpan, lineSpan, roundOffsetMs, type Span, type TimedLine } from './reelsFeed';
import { sungLength } from './reelsView';
import type { PlayerState } from './youtubeBridge';

/**
 * The pure parts of the lyric reels screen (docs/songs.md 11): where a card's clip plays, what the player's reports
 * mean for the card (the state machine behind the poster, the pause at the clip end and the meets), and how a second
 * tap on a word is told from a first. The screen only carries the results out.
 */

/** A second tap on the same word within this long saves it. */
export const DOUBLE_TAP_MS = 300;
/** A clip plays round and round at most this often: a phone left lying about goes quiet. */
export const MAX_ROUNDS = 20;
/** The Undo toast stays this long. */
export const UNDO_MS = 4000;
/** After a seek the player's old time and state are not trusted for this long. */
export const SEEK_GRACE_MS = 700;
/** A clip shorter than this (in the video) is not played. */
export const MIN_CLIP_MS = 1000;
/** A report this far before the clip's start still counts as "in the clip" (a seek lands a little early). */
const EARLY_MS = 1500;
/** The Timing buttons move the lyrics by this much. */
export const TIMING_STEP_MS = 500;

// ---- the clip of a card ----

/** All in the video's clock (ms). */
export interface ReelClip {
  /** Where the clip starts (a short lead-in before the line) and ends (a little after it). */
  startMs: number;
  endMs: number;
  /** When the line itself starts, and how long the karaoke sweep takes (the line's own span, at most a third of a second a kana). */
  lineStartMs: number;
  sweepMs: number;
}

/** The kana of a line's pieces: what the sweep is spread over. */
export function pieceChars(pieces: readonly Parameters<typeof sungLength>[0][]): number {
  return pieces.reduce((n, p) => n + sungLength(p), 0);
}

/**
 * The clip of line `i` (`clipSpan`, with the song's offset, inside the video) plus where the sweep runs. null for a line
 * with no timing (plain lyrics) or a clip under a second. `until`: the last line of a phrase.
 */
export function reelClip(lines: readonly TimedLine[], i: number, offsetMs: number, chars: number, videoMs?: number | null, until = i): ReelClip | null {
  const clip = clipSpan(lines, i, offsetMs, videoMs, until);
  const line = lineSpan(lines, i, until);
  if (!clip || !line) return null;
  const { startMs, endMs } = clip;
  if (endMs - startMs < MIN_CLIP_MS) return null;
  const sweepMs = Math.max(1, Math.min(line.endMs - line.startMs, Math.max(2500, chars * 350)));
  return { startMs, endMs, lineStartMs: line.startMs + offsetMs, sweepMs };
}

/** The line's own times in the lyric clock (what is saved for a song without a video). */
export function lyricSpan(lines: readonly TimedLine[], i: number, until = i): Span | null {
  return lineSpan(lines, i, until);
}

/** The offset in use: the one the learner stored (0 included; null is "never set"), else the one the video's length suggests, else 0. */
export function effectiveOffsetMs(storedMs: number | null | undefined, videoDurationSec: number | null | undefined, songDurationSec: number): number {
  if (storedMs != null) return storedMs;
  if (!videoDurationSec || videoDurationSec <= 0) return 0;
  return autoOffsetMs(videoDurationSec * 1000, songDurationSec * 1000) ?? 0;
}

/**
 * The offset in use is only a guess that may miss the word: none is stored (0 is one) and the video is known to be 1.5 s or
 * more longer or shorter than the song (also when too long for the automatic offset, where 0 is used). Such a song gets no
 * hearing question.
 */
export function timingUnsure(storedMs: number | null | undefined, videoDurationSec: number | null | undefined, songDurationSec: number): boolean {
  if (storedMs != null || !videoDurationSec || videoDurationSec <= 0 || !(songDurationSec > 0)) return false;
  return Math.abs(Math.round((videoDurationSec - songDurationSec) * 1000)) >= AUTO_OFFSET_MIN_MS;
}

/** "This line is now": the offset that puts the line's start at the video's current time. */
export function offsetForLineNow(videoMs: number, lineTMs: number): number {
  return roundOffsetMs(videoMs - lineTMs);
}

/** The offset after the Timing buttons (whole tenths of a second). */
export function nudgeOffsetMs(offsetMs: number, deltaMs: number): number {
  return roundOffsetMs(offsetMs + deltaMs);
}

/** "+1.5 s", "-0.5 s", "0 s". */
export function formatOffset(offsetMs: number): string {
  const sec = Math.round(offsetMs / 100) / 10;
  if (sec === 0) return '0 s';
  return `${sec > 0 ? '+' : '-'}${Math.abs(sec).toFixed(1)} s`;
}

// ---- what the player's reports mean for the current card ----

export type Phase = 'idle' | 'seeking' | 'playing' | 'ended';

/** The playback of the card that is showing. */
export interface PlayState {
  phase: Phase;
  /** When the last seek was ordered (ms on any steady clock): the card's start, or the last time round. */
  seekAt: number;
  /** The player's latest state is 'playing' (from `state` events). */
  playerPlaying: boolean;
  /** The last state that was not buffering is 'playing': the picture is the video's, without YouTube's own overlay. */
  showing: boolean;
  /** The clip has played to its end once on this card (a meet is given once; Replay does not give another). */
  endedOnce: boolean;
}

export const IDLE_PLAY: PlayState = { phase: 'idle', seekAt: 0, playerPlaying: false, showing: false, endedOnce: false };

export type PlayEvent =
  /** The card settled (`fresh`) or Replay was pressed: seek + play were ordered. */
  | { type: 'start'; now: number; fresh: boolean }
  | { type: 'state'; state: PlayerState }
  /** `loop`: at its end the clip plays again instead of stopping. */
  | { type: 'time'; ms: number; now: number; clip: ReelClip | null; loop?: boolean };

export interface PlayStep {
  state: PlayState;
  /** Pause the player: the clip reached its end. */
  pause: boolean;
  /** The clip played to its end for the first time on this card: saved words in the line are met again. */
  meet: boolean;
  /** Play the clip again from its start (`loop`); the picture stays, so nothing flashes between two rounds. */
  again?: boolean;
}

/** Just after the seek of a new round the player may still report the old end: such a report says nothing. */
export function isStaleReport(state: PlayState, ms: number, now: number, clip: ReelClip): boolean {
  return state.phase === 'playing' && now - state.seekAt < SEEK_GRACE_MS && ms >= clip.endMs;
}

/**
 * The card's phase: `seeking` until the player really plays inside the clip (after a short grace, so its old state and
 * time are not mistaken for it), then `playing`; at the clip's end `ended` (pause, and one meet per card), or with
 * `loop` another round.
 */
export function playStep(prev: PlayState, event: PlayEvent): PlayStep {
  const same: PlayStep = { state: prev, pause: false, meet: false };
  switch (event.type) {
    case 'start':
      return { ...same, state: { phase: 'seeking', seekAt: event.now, playerPlaying: prev.playerPlaying, showing: prev.showing, endedOnce: event.fresh ? false : prev.endedOnce } };
    case 'state': {
      const playerPlaying = event.state === 'playing';
      const showing = event.state === 'buffering' ? prev.showing : playerPlaying;
      // The video itself ended inside the clip (the last line of a song): the clip is over too.
      if (event.state === 'ended' && prev.phase === 'playing') {
        return { state: { ...prev, phase: 'ended', playerPlaying: false, showing: false, endedOnce: true }, pause: false, meet: !prev.endedOnce };
      }
      if (playerPlaying === prev.playerPlaying && showing === prev.showing) return same;
      return { ...same, state: { ...prev, playerPlaying, showing } };
    }
    case 'time': {
      const { clip, ms, now } = event;
      if (!clip) return same;
      if (prev.phase === 'seeking') {
        const inClip = ms >= clip.startMs - EARLY_MS && ms < clip.endMs;
        if (prev.playerPlaying && now - prev.seekAt >= SEEK_GRACE_MS && inClip) return { ...same, state: { ...prev, phase: 'playing' } };
        return same;
      }
      if (prev.phase === 'playing' && ms >= clip.endMs) {
        if (isStaleReport(prev, ms, now, clip)) return same;
        if (event.loop) return { state: { ...prev, seekAt: now, endedOnce: true }, pause: false, meet: !prev.endedOnce, again: true };
        return { state: { ...prev, phase: 'ended', endedOnce: true }, pause: true, meet: !prev.endedOnce };
      }
      return same;
    }
  }
}

/**
 * How long until the clip ends when the player reported `videoMs` (at normal speed): the pause is timed from this, so it
 * lands at the clip's end and not up to a report later. 0 when the clip is over already.
 */
export function msUntilClipEnd(videoMs: number, clip: ReelClip): number {
  return Math.max(0, Math.round(clip.endMs - videoMs));
}

/** The pause is timed only when the clip ends within this long (the player reports every 250 ms, so a report always comes first otherwise: a stalled video is not paused early). */
export const END_TIMER_WINDOW_MS = 600;

/** The delay of the pause timer set from a report at `videoMs`, or null when the clip ends later than the window (the next report sets it). */
export function endTimerDelay(videoMs: number, clip: ReelClip): number | null {
  const wait = msUntilClipEnd(videoMs, clip);
  return wait <= END_TIMER_WINDOW_MS ? wait : null;
}

/**
 * The poster of the card leaves only while the clip is really playing. A video at rest (ended, paused, cued) shows
 * YouTube's own play or pause button, which cannot be styled from here, so the poster covers it again.
 */
export function posterGone(state: PlayState): boolean {
  return state.phase === 'playing' && state.showing;
}

// ---- the karaoke sweep ----

/** How far into the line the video is, 0..1. */
export function sweepFractionAt(videoMs: number, clip: ReelClip): number {
  return Math.max(0, Math.min(1, (videoMs - clip.lineStartMs) / clip.sweepMs));
}

/** Where the running sweep animation started: its fraction then, and the time. */
export interface SweepAnchor {
  fraction: number;
  at: number;
}

/** The sweep is started again when the video's real position is further from the animation's than `tolerance`. */
export function sweepNeedsSync(anchor: SweepAnchor | null, fraction: number, now: number, sweepMs: number, tolerance = 0.08): boolean {
  if (!anchor) return true;
  const expected = Math.min(1, anchor.fraction + (now - anchor.at) / sweepMs);
  return Math.abs(expected - fraction) > tolerance;
}

// ---- taps ----

export interface TapRecord {
  /** Which card and which piece. */
  card: number;
  piece: number;
  at: number;
}

/** 'double' when this tap is the second on the same word of the same card within `DOUBLE_TAP_MS`. */
export function classifyTap(last: TapRecord | null, tap: TapRecord): 'single' | 'double' {
  return last && last.card === tap.card && last.piece === tap.piece && tap.at - last.at <= DOUBLE_TAP_MS && tap.at >= last.at ? 'double' : 'single';
}
