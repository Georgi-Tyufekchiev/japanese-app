import { useEffect, useRef, useState, type RefObject } from 'react';

import type { PlayerState, YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import {
  endTimerDelay,
  IDLE_PLAY,
  isStaleReport,
  lyricSpan,
  MAX_ROUNDS,
  pieceChars,
  playStep,
  posterGone,
  reelClip,
  sweepFractionAt,
  type PlayState,
  type PlayStep,
  type ReelClip,
} from '@/utils/reelsPlay';
import { offsetAt } from '@/utils/songTiming';

import { useLyricSweep } from './useLyricSweep';
import type { ReelsFeed } from './useReelsFeed';
import type { SongTiming } from './useSongTiming';
import type { ShowToast } from './useToast';

/** A clip that has not started playing after this long waits for a tap. */
const NEEDS_TAP_MS = 3200;
/** The song is what the learner came for: as loud as the phone is set to. */
export const CLIP_VOLUME = 100;
/** For the Timing sheet the song plays from this long before the card's clip, so its line can be heard coming. */
const LISTEN_LEAD_MS = 3000;
/** The player's last report is moved on by the time since, up to this. */
const REPORT_AHEAD_MS = 400;

interface ClipOptions {
  /** The player on screen (null when no song has a video). */
  player: RefObject<YouTubePlayerHandle | null>;
  /** The video the player is built with; null: no song has one. */
  initialVideoId: string | null;
  feed: ReelsFeed;
  timing: SongTiming;
  alive: RefObject<boolean>;
  reduced: boolean;
  /** The clip goes round until the learner swipes on; false while they read something (a word, a sheet). */
  loop: boolean;
  showToast: ShowToast;
  /** The clip played to its end for the first time on this card. */
  onClipEnd: () => void;
  /** The video turned out to be another recording than the lyrics': the card on screen has no clip any more. */
  onUnfit: () => void;
}

/** The one player under the cards: it plays the current card's clip round and round, as a reel does (the phases are `playStep`'s). */
export function useClipPlayer({ player, initialVideoId, feed, timing, alive, reduced, loop, showToast, onClipEnd, onUnfit }: ClipOptions) {
  const [revealed, setRevealed] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const sweep = useLyricSweep();

  // For code that runs after an await or a timer
  const paused = useRef(userPaused);
  useEffect(() => {
    paused.current = userPaused;
  });
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedVideo = useRef<string | null>(initialVideoId);
  const failedVideos = useRef(new Set<string>());
  const videoNote = useRef(false);
  const play = useRef<PlayState>(IDLE_PLAY);
  const clip = useRef<ReelClip | null>(null);
  const last = useRef<{ ms: number; at: number } | null>(null);
  /** The Timing sheet is open: the song plays on, past the clip's end. */
  const listening = useRef(false);
  const playToken = useRef(0);
  const mayLoop = useRef(loop);
  useEffect(() => {
    mayLoop.current = loop;
  });
  /** Rounds played of this clip since the learner last asked for it. */
  const rounds = useRef(0);
  useEffect(
    () => () => {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      if (endTimer.current) clearTimeout(endTimer.current);
    },
    [],
  );

  const clipOf = (i: number): ReelClip | null => {
    const card = feed.cardAt(i);
    const song = feed.songOf(i);
    if (!card || !song || !song.videoId) return null;
    const sec = timing.lengthOf(song);
    return reelClip(song.lines, card.line.i, offsetAt(timing.offsetOf(song), card.line.tMs ?? 0), pieceChars(card.line.pieces), sec ? sec * 1000 : null, card.line.until);
  };
  /**
   * Card `i` has a clip the player can play; without one the line is read aloud. A video of another length than the lyrics
   * were timed to would play some other part of the song, so it stays quiet until its timing is set.
   */
  const canPlay = (i: number): boolean => {
    const song = feed.songOf(i);
    return !!song?.videoId && !!clipOf(i) && !failedVideos.current.has(song.videoId) && !timing.unsureOf(song);
  };
  /** The clip's times as they are kept with the word: the video's for a song with a video, else the lyric's. */
  const savedSpan = (i: number): { startMs: number; endMs: number } => {
    const card = feed.cardAt(i);
    const song = feed.songOf(i);
    const c = clipOf(i);
    if (c) return { startMs: Math.round(c.startMs), endMs: Math.round(c.endMs) };
    const span = song && card ? lyricSpan(song.lines, card.line.i, card.line.until) : null;
    return span ? { startMs: Math.round(span.startMs), endMs: Math.round(span.endMs) } : { startMs: 0, endMs: 0 };
  };

  const clearEndTimer = () => {
    if (endTimer.current) clearTimeout(endTimer.current);
    endTimer.current = null;
  };

  const loopNow = (): boolean => mayLoop.current && rounds.current < MAX_ROUNDS;

  const apply = (step: PlayStep) => {
    play.current = step.state;
    const gone = posterGone(step.state);
    setRevealed((was) => (was === gone ? was : gone));
    if (step.state.phase !== 'playing') clearEndTimer();
    if (step.pause) player.current?.pause();
    if (step.again && clip.current) {
      rounds.current += 1;
      clearEndTimer();
      player.current?.seek(clip.current.startMs / 1000);
      player.current?.play();
      sweep.stop(true);
      sweep.startOver(!reduced);
    }
    if (step.state.phase === 'ended') sweep.stop(true);
    if (step.meet) onClipEnd();
  };

  /**
   * The clip ends right at its end: a timer from the last report to the clip end pauses the video (the player reports
   * only every 250 ms, so waiting for a report ran up to that far past it). The check in `onTime` stays as the backstop.
   */
  const scheduleEnd = (videoMs: number) => {
    clearEndTimer();
    const c = clip.current;
    if (!c || !alive.current || play.current.phase !== 'playing' || paused.current) return;
    const delay = endTimerDelay(videoMs, c);
    if (delay === null) return;
    const token = playToken.current;
    endTimer.current = setTimeout(() => {
      endTimer.current = null;
      const now = clip.current;
      if (!alive.current || token !== playToken.current || !now) return;
      apply(playStep(play.current, { type: 'time', ms: now.endMs, now: Date.now(), clip: now, loop: loopNow() }));
    }, delay);
  };

  /** Seek to the card's clip and play it (a new video is loaded when the card is from another song). */
  const begin = (i: number, fresh: boolean) => {
    const song = feed.songOf(i);
    listening.current = false;
    sweep.stop(true);
    clearEndTimer();
    playToken.current += 1;
    clip.current = clipOf(i);
    const handle = player.current;
    if (!song || !handle) {
      apply({ state: IDLE_PLAY, pause: false, meet: false });
      return;
    }
    const c = clip.current;
    if (!song.videoId || !c || !canPlay(i)) {
      handle.pause();
      apply({ state: IDLE_PLAY, pause: false, meet: false });
      return;
    }
    apply(playStep(play.current, { type: 'start', now: Date.now(), fresh }));
    handle.setVolume(CLIP_VOLUME); // every clip, a question's too, is as loud as the others
    if (loadedVideo.current !== song.videoId) {
      handle.load(song.videoId, c.startMs / 1000);
      loadedVideo.current = song.videoId;
    } else {
      handle.seek(c.startMs / 1000);
      handle.play();
    }
    sweep.startOver(!reduced); // the line waits dim until it is sung
    // The phone may hold the video back until it is touched: the line must not stay dim, and a tap plays it.
    playToken.current += 1;
    const token = playToken.current;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => {
      if (!alive.current || token !== playToken.current || play.current.phase !== 'seeking') return;
      sweep.stop(true);
      showToast('Tap the card to play');
    }, NEEDS_TAP_MS);
  };

  const startPlay = (i: number, fresh: boolean) => {
    rounds.current = 0;
    begin(i, fresh);
  };
  /** The clip stopped at its end: one more round. */
  const goRound = () => {
    rounds.current += 1;
    begin(feed.indexNow(), false);
  };
  /** What the learner was reading is closed: a clip that ended meanwhile goes on. */
  const goOn = () => {
    if (play.current.phase === 'ended' && !paused.current && loopNow()) goRound();
  };

  /** Plays the song on from `fromMs` (without it from a little before card `i`'s clip), until the next `startPlay`. */
  const listen = (i: number, fromMs?: number) => {
    const song = feed.songOf(i);
    const c = clipOf(i);
    if (!song?.videoId || !c || failedVideos.current.has(song.videoId)) return;
    playToken.current += 1;
    clearEndTimer();
    sweep.stop(true);
    listening.current = true;
    last.current = null;
    const startSec = Math.max(0, fromMs ?? c.startMs - LISTEN_LEAD_MS) / 1000;
    if (loadedVideo.current !== song.videoId) {
      player.current?.load(song.videoId, startSec);
      loadedVideo.current = song.videoId;
    } else {
      player.current?.seek(startSec);
      player.current?.play();
    }
    setUserPaused(false);
    apply({ state: { ...play.current, phase: 'playing' }, pause: false, meet: false });
  };

  const pauseNow = () => {
    playToken.current += 1;
    clearEndTimer();
    player.current?.pause();
    setUserPaused(true);
    sweep.stop(false);
  };
  /** Another screen is over this one (the screen sets `userPaused` itself). */
  const holdStill = () => {
    player.current?.pause();
    if (endTimer.current) clearTimeout(endTimer.current);
    sweep.value.stopAnimation();
  };

  /** A tap on a card that can play: pause, go on, or (`replay`) the clip once more. */
  const togglePlay = (replay: () => void) => {
    const phase = play.current.phase;
    if (phase === 'ended' || phase === 'idle' || (phase === 'seeking' && !play.current.playerPlaying)) {
      replay();
    } else if (paused.current) {
      player.current?.play();
      setUserPaused(false);
    } else if (phase === 'playing' && !play.current.showing) {
      player.current?.play(); // it stopped by itself (the poster is over it): a tap goes on
    } else {
      pauseNow();
    }
  };

  // ---- the player's reports ----

  const onTime = (ms: number) => {
    last.current = { ms, at: Date.now() };
    if (listening.current) return;
    const c = clip.current;
    const now = Date.now();
    if (c && isStaleReport(play.current, ms, now, c)) return;
    const step = playStep(play.current, { type: 'time', ms, now, clip: c, loop: loopNow() });
    apply(step);
    if (step.again) return;
    scheduleEnd(ms);
    if (!c || reduced || play.current.phase !== 'playing' || paused.current) return;
    sweep.follow(sweepFractionAt(ms, c), c.sweepMs);
  };
  const onState = (state: PlayerState) => {
    const was = play.current.phase;
    apply(playStep(play.current, { type: 'state', state }));
    // the video itself ended (the song's last line)
    if (!listening.current && was === 'playing' && play.current.phase === 'ended' && loopNow()) goRound();
  };
  const onError = (code: number) => {
    const id = loadedVideo.current;
    if (id) {
      failedVideos.current.add(id);
      setFailed([...failedVideos.current]);
    }
    clip.current = null;
    apply({ state: IDLE_PLAY, pause: false, meet: false });
    sweep.stop(true);
    if (code === 101 || code === 150) showToast('This video cannot be embedded');
    else if (!videoNote.current) {
      // the cards go on without the video (a line is read aloud, a quiz is a meaning quiz); said once
      videoNote.current = true;
      showToast("Video can't play here. Settings › Video test", undefined, 'amber');
    }
  };
  const onDuration = (sec: number) => {
    const id = loadedVideo.current;
    if (!id) return;
    timing.learnLength(id, sec);
    feed.dropUnsureHearing(feed.indexNow());
    // Not the recording the lyrics were timed to: its clips stop, the line is read instead.
    const song = feed.songOf(feed.indexNow());
    if (song?.videoId !== id || listening.current || !timing.unsureOf(song)) return;
    startPlay(feed.indexNow(), false);
    onUnfit();
  };
  /** Where the video is, ms; null: it has not said yet. */
  const videoNow = (): number | null => {
    if (!last.current) return null;
    const { ms, at } = last.current;
    return play.current.playerPlaying ? ms + Math.min(REPORT_AHEAD_MS, Date.now() - at) : ms;
  };

  return { sweep, revealed, userPaused, setUserPaused, failed, canPlay, savedSpan, startPlay, listen, goOn, pauseNow, holdStill, togglePlay, videoNow, onTime, onState, onError, onDuration };
}
