import { useEffect, useRef, useState, type RefObject } from 'react';

import type { PlayerState, YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import type { ReelSong } from '@/services/db/songImport';
import { setSongOffset } from '@/services/db/songs';
import type { PlayerCommand, RoundState } from '@/utils/gapRound';
import { lyricTimeMs, videoTimeMs } from '@/utils/reelsFeed';
import { effectiveOffsetMs, lyricSpan, nudgeOffsetMs, offsetForLineNow, pieceChars, reelClip } from '@/utils/reelsPlay';

import type { Later } from './useLater';

/** A replay clip that never reports its end is let go this long after it should have ended. */
const RANGE_SLACK_MS = 3000;
/** A stale position this close to the clip's end does not end it before the seek has landed. */
const RANGE_ARM_MS = 100;
/** The clip's end is timed from the last report when it is this close. */
const RANGE_TIMER_WINDOW_MS = 450;
/** A report from before a seek is not trusted for this long (the player says where it was for a moment). */
const SEEK_GRACE_MS = 700;
/** A report this close to where the video was, and this far from where it was sent, is from before the seek. */
const STALE_MS = 1000;
const LANDED_MS = 1500;

interface VideoOptions {
  /** The player on screen (null in text mode). */
  player: RefObject<YouTubePlayerHandle | null>;
  /** The round as it is now, for code that runs after a timer or a report. */
  roundNow: RefObject<RoundState | null>;
  song: ReelSong;
  hasVideo: boolean;
  /** A sheet is open or the app is away: nothing may start the video. */
  paused: boolean;
  later: Later;
  /** A replay clip came to its end. */
  onRangeEnd: () => void;
  /** The learner changed the song's offset. */
  onOffset: (songId: number, offsetMs: number) => void;
}

/** The round wants the video running: not waiting for an answer, or replaying a line. */
const expectsPlaying = (s: RoundState | null): boolean => !!s && s.phase === 'running' && (!s.waiting || s.replaying);

/**
 * The round's video: it carries out the round's commands, keeps the lyric clock (the last report plus the offset) and
 * holds still while the screen is held. The rules stay in `utils/gapRound.ts`.
 */
export function useRoundVideo({ player, roundNow, song, hasVideo, paused, later, onRangeEnd, onOffset }: VideoOptions) {
  const [storedOffset, setStoredOffset] = useState<number | null>(song.offsetMs);
  const [duration, setDuration] = useState<number | null>(null);
  /** What the player last reported (buffering leaves it as it was): the cover hides YouTube's own overlay unless it plays. */
  const [videoState, setVideoState] = useState<PlayerState>('unstarted');
  const offsetMs = effectiveOffsetMs(storedOffset, hasVideo ? duration : null, song.durationSec);

  // The same, for code that runs after a timer or a report
  const live = useRef({ offsetMs, paused, duration, storedOffset });
  useEffect(() => {
    live.current = { offsetMs, paused, duration, storedOffset };
  });
  const time = useRef({ videoMs: 0, at: 0 });
  const playing = useRef(false);
  const range = useRef<{ toMs: number; armed: boolean; token: number } | null>(null);
  const rangeToken = useRef(0);
  /** A replay clip asked for while the screen was held: it starts when the hold ends. */
  const pendingRange = useRef<Extract<PlayerCommand, { type: 'playRange' }> | null>(null);
  const heldBefore = useRef(false);
  /** Where the video was when a seek was ordered, and where it was sent. */
  const seeked = useRef<{ fromMs: number; toMs: number; at: number } | null>(null);
  /** The player stopped by itself and was told to play once; cleared when it plays. */
  const resumed = useRef(false);

  /** The video time of a lyric time: the offset is added here, and the result stays inside the video. */
  const videoMsOf = (lyricMs: number): number => {
    const limit = live.current.duration ? live.current.duration * 1000 : Infinity;
    return Math.min(limit, Math.max(0, videoTimeMs(lyricMs, live.current.offsetMs)));
  };

  const seekVideo = (ms: number) => {
    seeked.current = { fromMs: time.current.videoMs, toMs: ms, at: Date.now() };
    player.current?.seek(ms / 1000);
  };

  const endRange = () => {
    if (!range.current) return;
    range.current = null;
    player.current?.pause();
    onRangeEnd();
  };
  const endRangeLater = (token: number, ms: number) =>
    later(() => {
      if (range.current && range.current.token === token) endRange();
    }, ms);

  const execute = (command: PlayerCommand) => {
    const handle = player.current;
    // While a sheet is open or the app is away nothing may start the video: it goes on when the hold ends.
    const held = live.current.paused || heldBefore.current;
    switch (command.type) {
      case 'pause':
        pendingRange.current = null;
        handle?.pause();
        break;
      case 'play':
        // held: the round's state says it should run, so it starts when the hold ends
        if (!held) handle?.play();
        break;
      case 'rewind':
        pendingRange.current = null;
        seekVideo(0);
        break;
      case 'seek':
        pendingRange.current = null;
        seekVideo(videoMsOf(command.lyricMs));
        break;
      case 'playRange': {
        if (held) {
          pendingRange.current = command;
          break;
        }
        rangeToken.current += 1;
        const token = rangeToken.current;
        range.current = { toMs: command.toMs, armed: false, token };
        seekVideo(videoMsOf(command.fromMs));
        handle?.play();
        endRangeLater(token, command.toMs - command.fromMs + RANGE_SLACK_MS);
        break;
      }
    }
  };

  // ---- the lyric clock ----

  /** The lyric time now: the last report, moved on by the time since while the video plays. */
  const lyricNow = (): number | null => {
    const s = roundNow.current;
    if (!s || !s.hasVideo) return null;
    const running = playing.current && !live.current.paused && !(s.waiting && !s.replaying);
    const ahead = running ? Math.min(400, Date.now() - time.current.at) : 0;
    return lyricTimeMs(time.current.videoMs + ahead, live.current.offsetMs);
  };

  /**
   * Takes a report of the player's position and gives its lyric time; null when it is nothing for the round (from
   * before a seek, no video round, or it ended a replay clip).
   */
  const report = (ms: number): number | null => {
    const jump = seeked.current;
    if (jump) {
      const stale = Date.now() - jump.at < SEEK_GRACE_MS && Math.abs(ms - jump.fromMs) < STALE_MS && Math.abs(ms - jump.toMs) > LANDED_MS;
      if (stale) return null;
      seeked.current = null;
    }
    time.current = { videoMs: ms, at: Date.now() };
    if (!roundNow.current?.hasVideo) return null;
    const lyric = lyricTimeMs(ms, live.current.offsetMs);
    const r = range.current;
    if (r) {
      if (!r.armed) {
        if (lyric < r.toMs - RANGE_ARM_MS) range.current = { ...r, armed: true };
      } else if (lyric >= r.toMs) {
        endRange();
        return null;
      } else if (r.toMs - lyric <= RANGE_TIMER_WINDOW_MS) {
        endRangeLater(r.token, r.toMs - lyric);
      }
    }
    return lyric;
  };
  /** A replay clip is playing. */
  const inRange = (): boolean => range.current !== null;

  /** The player's state; `counting`: the countdown is open, so a video that has not started is fine. */
  const onState = (state: PlayerState, counting: boolean) => {
    playing.current = state === 'playing';
    if (state !== 'buffering') setVideoState(state);
    // The video must not run while the screen is held (a pause that did not reach the page, or buffering that ended): pause again.
    const held = live.current.paused || heldBefore.current;
    if (state === 'playing') {
      resumed.current = false;
      if (held) player.current?.pause();
    } else if ((state === 'paused' || state === 'cued') && !held && !counting && !resumed.current && expectsPlaying(roundNow.current)) {
      // It stopped (or never started) although the round runs: the player takes no touches, so this was not the
      // learner. Once, on the player's own report; no timer.
      resumed.current = true;
      player.current?.play();
    }
  };

  // ---- holding the screen ----

  /** Pauses for a sheet or another screen; false when it was held already. */
  const hold = (): boolean => {
    if (heldBefore.current) return false;
    heldBefore.current = true;
    player.current?.pause();
    return true;
  };
  /** The hold is over: the clip asked for meanwhile plays, or the round goes on. */
  const release = () => {
    if (!heldBefore.current) return;
    heldBefore.current = false;
    const clip = pendingRange.current;
    pendingRange.current = null;
    if (clip) execute(clip);
    else if (expectsPlaying(roundNow.current)) player.current?.play();
  };

  /** The gaps are over: no replay clip is left to end. */
  const dropRange = () => {
    range.current = null;
  };
  /** A new round starts. */
  const reset = () => {
    range.current = null;
    pendingRange.current = null;
    resumed.current = false;
  };

  // ---- the offset ----

  /** The video's length is known: the shift of the lyrics it brings when the learner has set none (0: none), else null. */
  const learnLength = (sec: number): number | null => {
    setDuration(sec);
    live.current.duration = sec;
    if (live.current.storedOffset != null) return null;
    const auto = effectiveOffsetMs(null, sec, song.durationSec);
    const before = live.current.offsetMs;
    if (auto === before) return null;
    live.current.offsetMs = auto;
    // The length is often known only once the video runs: keep the place in the lyrics and move the video to it.
    const s = roundNow.current;
    if (s && s.phase === 'running' && s.cur >= 0 && !range.current) seekVideo(videoMsOf(lyricTimeMs(time.current.videoMs, before)));
    return auto;
  };
  const storeOffset = (next: number) => {
    setStoredOffset(next);
    live.current.offsetMs = next;
    onOffset(song.songId, next);
    void setSongOffset(song.songId, next).catch(() => undefined);
  };
  const nudge = (deltaMs: number) => storeOffset(nudgeOffsetMs(offsetMs, deltaMs));
  const lineNow = () => {
    const s = roundNow.current;
    const line = s && s.cur >= 0 ? s.song.lines[s.cur] : null;
    if (!line || line.tMs == null) return;
    storeOffset(offsetForLineNow(time.current.videoMs, line.tMs));
  };

  /** The times a word's line is kept with (Keep): the clip for a song with a video, else the line's own times, as Reels does. */
  const savedSpan = (li: number): { startMs: number; endMs: number } => {
    const line = song.lines[li];
    const clip = song.videoId && line ? reelClip(song.lines, li, offsetMs, pieceChars(line.pieces), duration ? duration * 1000 : null) : null;
    if (clip) return { startMs: Math.round(clip.startMs), endMs: Math.round(clip.endMs) };
    const span = lyricSpan(song.lines, li);
    return span ? { startMs: Math.round(span.startMs), endMs: Math.round(span.endMs) } : { startMs: 0, endMs: 0 };
  };

  return { offsetMs, videoState, execute, lyricNow, report, inRange, onState, hold, release, dropRange, reset, learnLength, nudge, lineNow, savedSpan };
}
