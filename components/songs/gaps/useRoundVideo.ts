import { useEffect, useRef, useState, type RefObject } from 'react';

import type { PlayerState, YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import type { ReelSong } from '@/services/db/songImport';
import { setSongOffset, setSongOffsetMarks } from '@/services/db/songs';
import type { PlayerCommand, RoundState } from '@/utils/gapRound';
import { loadStarter } from '@/services/songStarter';
import { timedLengthSec } from '@/utils/songStarter';
import { effectiveOffsetMs, lyricSpan, pieceChars, reelClip } from '@/utils/reelsPlay';
import { lyricAt, offsetAt, videoAt, type OffsetMark, type SongOffset, type TimingScope } from '@/utils/songTiming';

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
/** With the Timing sheet open the song plays from this long before where the round stands. */
const LISTEN_LEAD_MS = 3000;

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
  /** The learner changed the song's timing (null: the whole song's shift is not set). */
  onOffset: (songId: number, offsetMs: number | null, marks: readonly OffsetMark[]) => void;
}

/** The round wants the video running: not waiting for an answer, or replaying a line. */
const expectsPlaying = (s: RoundState | null): boolean => !!s && s.phase === 'running' && (!s.waiting || s.replaying);

/**
 * The round's video: it carries out the round's commands, keeps the lyric clock (the last report plus the offset) and
 * holds still while the screen is held. The rules stay in `utils/gapRound.ts`.
 */
export function useRoundVideo({ player, roundNow, song, hasVideo, paused, later, onRangeEnd, onOffset }: VideoOptions) {
  const [storedOffset, setStoredOffset] = useState<number | null>(song.offsetMs);
  const [marks, setMarks] = useState<readonly OffsetMark[]>(song.offsetMarks ?? []);
  const [duration, setDuration] = useState<number | null>(null);
  /** What the player last reported (buffering leaves it as it was): the cover hides YouTube's own overlay unless it plays. */
  const [videoState, setVideoState] = useState<PlayerState>('unstarted');
  const [songSec] = useState(() => timedLengthSec(loadStarter(), song));
  const offset: SongOffset = { baseMs: effectiveOffsetMs(storedOffset, hasVideo ? duration : null, songSec), marks };

  // The same, for code that runs after a timer or a report
  const live = useRef({ offset, paused, duration, storedOffset });
  useEffect(() => {
    live.current = { offset, paused, duration, storedOffset };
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
  /** The Timing sheet is open: the song plays on, the round stays at this lyric time. */
  const listening = useRef<{ backToMs: number } | null>(null);

  /** The video time of a lyric time: the offset is added here, and the result stays inside the video. */
  const videoMsOf = (lyricMs: number): number => {
    const limit = live.current.duration ? live.current.duration * 1000 : Infinity;
    return Math.min(limit, Math.max(0, videoAt(live.current.offset, lyricMs)));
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
      // a clip held in the middle is not over: `release` times it again
      if (range.current && range.current.token === token && !heldBefore.current) endRange();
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
        // the song goes elsewhere to play on: a clip still running must not pause it at its end
        pendingRange.current = null;
        range.current = null;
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

  /**
   * Takes a report of the player's position and gives its lyric time; null when it is nothing for the round (from
   * before a seek, no video round, or it ended a replay clip).
   */
  const report = (ms: number): number | null => {
    const jump = seeked.current;
    if (jump) {
      const since = Date.now() - jump.at;
      // A short way back (a short line heard again) is told by which end of it the report is nearer to.
      const short = Math.abs(jump.fromMs - jump.toMs) <= LANDED_MS;
      const old = short ? Math.abs(ms - jump.fromMs) < Math.abs(ms - (jump.toMs + since)) : Math.abs(ms - jump.fromMs) < STALE_MS && Math.abs(ms - jump.toMs) > LANDED_MS;
      const stale = since < SEEK_GRACE_MS && old;
      if (stale) return null;
      seeked.current = null;
    }
    time.current = { videoMs: ms, at: Date.now() };
    if (!roundNow.current?.hasVideo || listening.current) return null;
    const lyric = lyricAt(live.current.offset, ms);
    const r = range.current;
    if (r) {
      if (!r.armed) {
        if (lyric < r.toMs - RANGE_ARM_MS) range.current = { ...r, armed: true };
      } else if (lyric >= r.toMs && !heldBefore.current) {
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
    const held = (live.current.paused || heldBefore.current) && !listening.current;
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
  /** The Timing sheet: the song plays on from `fromMs` (video time; without it from a little before the round's place). */
  const listen = (fromMs?: number) => {
    if (range.current) {
      // a replay that was held in the middle counts as heard
      range.current = null;
      onRangeEnd();
    }
    const backToMs = listening.current?.backToMs ?? lyricAt(live.current.offset, time.current.videoMs);
    listening.current = { backToMs };
    seekVideo(Math.max(0, fromMs ?? time.current.videoMs - LISTEN_LEAD_MS));
    player.current?.play();
  };
  /** Back to where the round stands, with the timing as it is now. */
  const stopListening = () => {
    if (!listening.current) return;
    const { backToMs } = listening.current;
    listening.current = null;
    player.current?.pause();
    seekVideo(videoMsOf(backToMs));
  };
  /** Where the video is, ms. */
  const videoNow = (): number => time.current.videoMs + (playing.current ? Math.min(400, Date.now() - time.current.at) : 0);

  /** The hold is over: the clip asked for meanwhile plays, or the round goes on. */
  const release = () => {
    if (!heldBefore.current) return;
    stopListening();
    heldBefore.current = false;
    const clip = pendingRange.current;
    pendingRange.current = null;
    if (clip) execute(clip);
    else {
      const r = range.current;
      if (r) {
        rangeToken.current += 1;
        range.current = { ...r, token: rangeToken.current };
        endRangeLater(rangeToken.current, Math.max(0, r.toMs - lyricAt(live.current.offset, time.current.videoMs)) + RANGE_SLACK_MS);
      }
      if (expectsPlaying(roundNow.current)) player.current?.play();
    }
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
    const auto = effectiveOffsetMs(null, sec, songSec);
    const before = live.current.offset;
    if (auto === before.baseMs) return null;
    live.current.offset = { ...before, baseMs: auto };
    // The length is often known only once the video runs: keep the place in the lyrics and move the video to it.
    const s = roundNow.current;
    if (s && s.phase === 'running' && s.cur >= 0 && !range.current) seekVideo(videoMsOf(lyricAt(before, time.current.videoMs)));
    return auto;
  };
  const store = (baseMs: number | null, nextMarks: readonly OffsetMark[]) => {
    setStoredOffset(baseMs);
    setMarks(nextMarks);
    live.current.storedOffset = baseMs;
    live.current.offset = { baseMs: effectiveOffsetMs(baseMs, live.current.duration, songSec), marks: nextMarks };
    onOffset(song.songId, baseMs, nextMarks);
    if (baseMs !== storedOffset) void setSongOffset(song.songId, baseMs).catch(() => undefined);
    if (nextMarks.length + marks.length > 0) void setSongOffsetMarks(song.songId, nextMarks).catch(() => undefined);
  };
  /** A change in the Timing sheet; the guess from the video's length stays a guess when only a part was set. */
  const changeOffset = (next: SongOffset, scope: TimingScope, fromMs: number, hear: boolean) => {
    store(scope === 'here' && storedOffset === null ? null : next.baseMs, next.marks);
    if (hear) listen(videoAt(next, fromMs) - LISTEN_LEAD_MS);
  };
  const resetOffset = () => store(null, []);
  const offsetIsSet = storedOffset !== null || marks.length > 0;

  /** The times a word's line is kept with (Keep): the clip for a song with a video, else the line's own times, as Reels does. */
  const savedSpan = (li: number): { startMs: number; endMs: number } => {
    const line = song.lines[li];
    const clip = song.videoId && line ? reelClip(song.lines, li, offsetAt(offset, line.tMs ?? 0), pieceChars(line.pieces), duration ? duration * 1000 : null) : null;
    if (clip) return { startMs: Math.round(clip.startMs), endMs: Math.round(clip.endMs) };
    const span = lyricSpan(song.lines, li);
    return span ? { startMs: Math.round(span.startMs), endMs: Math.round(span.endMs) } : { startMs: 0, endMs: 0 };
  };

  return { offset, offsetIsSet, videoState, execute, report, inRange, onState, hold, listen, release, dropRange, reset, learnLength, changeOffset, resetOffset, videoNow, savedSpan };
}
