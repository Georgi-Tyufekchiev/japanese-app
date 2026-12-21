import { StatusBar } from 'expo-status-bar';
import { Settings, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SquishPressable } from '@/components/Motion';
import { YouTubePlayer, type PlayerState, type YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { TimingSheet } from '@/components/songs/reels/TimingSheet';
import { Toast, type ToastData } from '@/components/songs/reels/Toast';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import type { ReelSong } from '@/services/db/songImport';
import { setSongOffset } from '@/services/db/songs';
import { playClear, playEcho, playHit, playMiss, playTick } from '@/services/sfx';
import { FEVER_AT, JUDGE_NAMES, lineEnd, multiplier, type GapLevel } from '@/utils/gapGame';
import {
  answer,
  begin,
  choicesVisible,
  COUNTDOWN_STEP_MS,
  echoCandidates,
  finish,
  finishWait,
  fireEcho,
  hasOpen,
  modeOf,
  nextLine,
  replay,
  replayDone,
  resumePlay,
  retryPlan,
  skipLine,
  startRound,
  tick,
  waitOn,
  WORD_CARD_HOLD_MS,
  type GapMode,
  type PlayerCommand,
  type RetryPlan,
  type RoundEvent,
  type RoundState,
  type RoundStep,
} from '@/utils/gapRound';
import { lyricTimeMs, videoTimeMs, type SongPiece, type WordKnowledge } from '@/utils/reelsFeed';
import { effectiveOffsetMs, lyricSpan, nudgeOffsetMs, offsetForLineNow, pieceChars, reelClip, sweepNeedsSync, UNDO_MS } from '@/utils/reelsPlay';
import { lyricFontSize, pieceWindows, songTitleOnly } from '@/utils/reelsView';

import { Choices, WordCard, type Reveal } from './GapChoices';
import { GapEnd } from './GapEnd';
import { Burst, Pop, ScoreText, type BurstData, type PopData, type PopTone } from './GapFx';
import { GapLine, type SlotNode, type SlotRefs } from './GapLine';
import { GapSettingsSheet } from './GapSettingsSheet';
import type { GapSettings } from './gapSettings';
import { MODE_LABEL, playsWithVideo } from './modes';
import { Game, R, Scrim } from './palette';
import { VideoCover } from './VideoCover';

/** How long the player may take to be ready before the round goes on as text. */
const READY_TIMEOUT_MS = 15_000;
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
/** Under this height the dim lines before and after the current one are left out. */
const SHORT_SCREEN = 720;

interface PlayProps {
  song: ReelSong;
  /** The song's line translations by line index (`SongLine.i`); null: none. */
  translation?: Readonly<Record<number, string>> | null;
  /** What the learner knows of the song's words when the round starts (a new round reads them again through `refreshKnowledge`). */
  knowledge: ReadonlyMap<number, WordKnowledge>;
  refreshKnowledge: () => Promise<ReadonlyMap<number, WordKnowledge>>;
  mode: GapMode;
  level: GapLevel;
  settings: GapSettings;
  /** False while another screen is over this one: the video pauses. */
  focused: boolean;
  reduceMotion: boolean;
  /** Back to the start screen. */
  onExit: () => void;
  /** The offset the learner stored for the song (kept by the screen so the next round has it). */
  onOffset: (songId: number, offsetMs: number) => void;
}

/** What the screen does, read through a ref so timers and the player's reports always see the latest state. */
interface Api {
  onTime: (ms: number) => void;
  onState: (state: PlayerState) => void;
  onReady: () => void;
  onError: (code: number) => void;
  onDuration: (sec: number) => void;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));

/** One round of the gap game: the video on top, the lyrics with their gaps, the choices, the score. */
export function GapPlay({ song, translation = null, knowledge, refreshKnowledge, mode, level, settings, focused, reduceMotion, onExit, onOffset }: PlayProps) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const videoCapable = playsWithVideo(song);

  // ---- the round ----
  const [textFallback, setTextFallback] = useState(false);
  const hasVideo = videoCapable && !textFallback;
  const [first] = useState(() =>
    startRound(song, knowledge, {
      mode,
      level,
      wait: settings.wait,
      hasVideo: videoCapable,
      seed: Date.now() % 1_000_000_000,
      reduceMotion,
      nowMs: Date.now(),
    }),
  );
  const roundRef = useRef<RoundState | null>(first.state);
  const [round, setRound] = useState<RoundState>(first.state);
  const [roundId, setRoundId] = useState(0);

  // ---- what the screen shows besides the round ----
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [away, setAway] = useState(false);
  const [sheet, setSheet] = useState<'settings' | 'timing' | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [card, setCard] = useState<{ n: number; piece: SongPiece; ok: boolean; retry: boolean; line: string | null } | null>(null);
  const [pops, setPops] = useState<PopData[]>([]);
  const [bursts, setBursts] = useState<BurstData[]>([]);
  const [shake, setShake] = useState<{ key: string; n: number } | null>(null);
  const [announce, setAnnounce] = useState('');
  const [toast, setToast] = useState<ToastData | null>(null);
  const [storedOffset, setStoredOffset] = useState<number | null>(song.offsetMs);
  const [duration, setDuration] = useState<number | null>(null);
  /** What the player last reported (buffering leaves it as it was): the cover hides YouTube's own overlay unless it plays. */
  const [videoState, setVideoState] = useState<PlayerState>('unstarted');
  const [startVolume] = useState(settings.volume);

  const paused = sheet !== null || away;
  const offsetMs = effectiveOffsetMs(storedOffset, hasVideo ? duration : null, song.durationSec);

  // ---- refs for code that runs later ----
  const player = useRef<YouTubePlayerHandle>(null);
  const alive = useRef(true);
  const api = useRef<Api | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const live = useRef({ offsetMs, paused, reduceMotion, hasVideo, settings, duration, storedOffset });
  useEffect(() => {
    live.current = { offsetMs, paused, reduceMotion, hasVideo, settings, duration, storedOffset };
  });
  const time = useRef({ videoMs: 0, at: 0 });
  const playing = useRef(false);
  const range = useRef<{ toMs: number; armed: boolean; token: number } | null>(null);
  const rangeToken = useRef(0);
  const countdownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownOpen = useRef(false);
  const cdStarted = useRef(false);
  /** A replay clip asked for while the screen was held: it starts when the hold ends. */
  const pendingRange = useRef<Extract<PlayerCommand, { type: 'playRange' }> | null>(null);
  const heldBefore = useRef(false);
  /** Where the video was when a seek was ordered, and where it was sent. */
  const seeked = useRef<{ fromMs: number; toMs: number; at: number } | null>(null);
  /** The player stopped by itself and was told to play once; cleared when it plays. */
  const resumed = useRef(false);
  const revealToken = useRef(0);
  const cardToken = useRef(0);
  const popId = useRef(0);
  const burstId = useRef(0);
  const shakeN = useRef(0);
  const toastId = useRef(0);
  const slotRefs: SlotRefs = useRef(new Map<string, SlotNode | null>());
  const sweepAnchor = useRef<{ fraction: number; at: number } | null>(null);
  const [sweep] = useState(() => new Animated.Value(1));
  const [flash] = useState(() => new Animated.Value(0));
  const lateHeard = useRef(false);
  const dropPop = useCallback((id: number) => setPops((list) => list.filter((p) => p.id !== id)), []);
  const dropBurst = useCallback((id: number) => setBursts((list) => list.filter((b) => b.id !== id)), []);

  const later = (fn: () => void, ms: number): ReturnType<typeof setTimeout> => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      if (alive.current) fn();
    }, ms);
    timers.current.add(timer);
    return timer;
  };

  const showToast = (text: string, undo?: () => void) => {
    toastId.current += 1;
    const id = toastId.current;
    setToast({
      id,
      text,
      undo: undo
        ? () => {
            setToast((t) => (t && t.id === id ? null : t));
            undo();
          }
        : undefined,
    });
    later(() => setToast((t) => (t && t.id === id ? null : t)), undo ? UNDO_MS : 3000);
  };

  /** The times a word's line is kept with (Keep): the clip for a song with a video, else the line's own times, as Reels does. */
  const savedSpan = (li: number): { startMs: number; endMs: number } => {
    const line = song.lines[li];
    const clip = song.videoId && line ? reelClip(song.lines, li, offsetMs, pieceChars(line.pieces), duration ? duration * 1000 : null) : null;
    if (clip) return { startMs: Math.round(clip.startMs), endMs: Math.round(clip.endMs) };
    const span = lyricSpan(song.lines, li);
    return span ? { startMs: Math.round(span.startMs), endMs: Math.round(span.endMs) } : { startMs: 0, endMs: 0 };
  };

  // ---- the player ----

  /** The video time of a lyric time: the offset is added here, and the result stays inside the video. */
  const videoMsOf = (lyricMs: number): number => {
    const limit = live.current.duration ? live.current.duration * 1000 : Infinity;
    return Math.min(limit, Math.max(0, videoTimeMs(lyricMs, live.current.offsetMs)));
  };

  const seekVideo = (ms: number) => {
    seeked.current = { fromMs: time.current.videoMs, toMs: ms, at: Date.now() };
    player.current?.seek(ms / 1000);
  };

  /** The round wants the video running: not waiting for an answer, or replaying a line. */
  const expectsPlaying = (s: RoundState | null): boolean => !!s && s.phase === 'running' && (!s.waiting || s.replaying);

  const endRange = () => {
    if (!range.current) return;
    range.current = null;
    player.current?.pause();
    const s = roundRef.current;
    if (s) commit(replayDone(s));
  };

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
        later(() => {
          if (range.current && range.current.token === token) endRange();
        }, command.toMs - command.fromMs + RANGE_SLACK_MS);
        break;
      }
    }
  };

  const stopSweep = (full: boolean) => {
    sweep.stopAnimation();
    sweepAnchor.current = null;
    if (full) sweep.setValue(1);
  };

  /** The lyric time now: the last report, moved on by the time since while the video plays. */
  const lyricNow = (): number | null => {
    const s = roundRef.current;
    if (!s || !s.hasVideo) return null;
    const running = playing.current && !live.current.paused && !(s.waiting && !s.replaying);
    const ahead = running ? Math.min(400, Date.now() - time.current.at) : 0;
    return lyricTimeMs(time.current.videoMs + ahead, live.current.offsetMs);
  };

  // ---- applying a step of the round ----

  const popUp = (text: string, tone: PopTone) => {
    popId.current += 1;
    const pop: PopData = { id: popId.current, text, tone };
    setPops((list) => [...list.slice(-2), pop]);
  };

  const burstAt = (li: number, pi: number) => {
    if (live.current.reduceMotion) return;
    const node = slotRefs.current.get(`${li}:${pi}`);
    if (!node || typeof node.measureInWindow !== 'function') return;
    node.measureInWindow((x, y, width, height) => {
      if (!alive.current || !(width > 0 || height > 0)) return;
      burstId.current += 1;
      const burst: BurstData = { id: burstId.current, x: x + width / 2, y: y + height / 2 };
      setBursts((list) => [...list.slice(-3), burst]);
    });
  };

  const say = (text: string) => {
    setAnnounce(text);
    void AccessibilityInfo.announceForAccessibility(text);
  };

  const showAnswer = (e: Extract<RoundEvent, { type: 'hit' | 'miss' }>) => {
    const ok = e.type === 'hit';
    if (e.holdMs > 0 && e.choices && e.picked !== null && e.correctIndex !== null) {
      revealToken.current += 1;
      const token = revealToken.current;
      setReveal({ choices: e.choices, picked: e.picked, correct: e.correctIndex, ok });
      later(() => {
        if (revealToken.current === token) setReveal(null);
      }, e.holdMs);
    } else {
      revealToken.current += 1;
      setReveal(null);
    }
    cardToken.current += 1;
    const n = cardToken.current;
    setCard({ n, piece: e.piece, ok, retry: e.retry, line: translation?.[song.lines[e.li]?.i ?? -1] ?? null });
    later(() => {
      if (cardToken.current === n) cardGone();
    }, WORD_CARD_HOLD_MS + e.holdMs);
  };

  const handleEvents = (events: readonly RoundEvent[]) => {
    for (const e of events) {
      switch (e.type) {
        case 'hit':
          playHit(e.combo, e.fever);
          popUp(`${JUDGE_NAMES[e.judgement]} +${e.points}`, e.judgement);
          burstAt(e.li, e.pi);
          say(`${JUDGE_NAMES[e.judgement]}, ${e.points} points`);
          showAnswer(e);
          break;
        case 'miss':
          if (e.reason === 'wrong') {
            playMiss();
            popUp('Miss', 'miss');
            shakeN.current += 1;
            setShake({ key: `${e.li}:${e.pi}`, n: shakeN.current });
            say(`Missed, ${e.piece.surface}`);
            showAnswer(e);
          } else if (!lateHeard.current) {
            lateHeard.current = true;
            playMiss();
            popUp('Miss', 'miss');
            say('Missed');
          }
          break;
        case 'lineClear':
          playClear();
          if (!live.current.reduceMotion) {
            flash.setValue(0);
            Animated.sequence([
              Animated.timing(flash, { toValue: 1, duration: 140, useNativeDriver: true }),
              Animated.timing(flash, { toValue: 0, duration: 380, useNativeDriver: true }),
            ]).start();
          }
          break;
        case 'echo':
          playEcho();
          popUp(`Echo +${e.points}`, 'echo');
          break;
        case 'ended':
          playClear();
          break;
        default:
          break;
      }
    }
  };

  const commit = (step: RoundStep) => {
    const prev = roundRef.current;
    lateHeard.current = false;
    const changed = step.state !== prev;
    if (changed) {
      roundRef.current = step.state;
      setRound(step.state);
    }
    for (const command of step.commands) execute(command);
    handleEvents(step.events);
    if (!changed) return;
    const next = step.state;
    if (next.waiting && !next.replaying) {
      stopSweep(true);
      flushEchoes(next);
    }
    if (next.phase === 'review' || next.phase === 'ended') {
      stopSweep(true);
      range.current = null;
    }
  };

  const run = (fn: (state: RoundState) => RoundStep) => {
    const s = roundRef.current;
    if (!s) return;
    commit(fn(s));
  };

  /** A word answered earlier and met again pays +20 once the sweep has passed it (all at once when the line is fully sung). */
  const flushEchoes = (s: RoundState, fraction = 1) => {
    if (s.phase !== 'running' || s.cur < 0) return;
    const candidates = echoCandidates(s, s.cur);
    if (candidates.length === 0) return;
    const windows = pieceWindows(s.song.lines[s.cur].pieces);
    let state = s;
    const events: RoundEvent[] = [];
    for (const pi of candidates) {
      const w = windows[pi];
      if (w && fraction >= (w.start + w.end) / 2) {
        const step = fireEcho(state, s.cur, pi);
        if (step.state !== state) {
          state = step.state;
          events.push(...step.events);
        }
      }
    }
    if (state !== s) {
      roundRef.current = state;
      setRound(state);
      handleEvents(events);
    }
  };

  // ---- the word card ----

  const cardGone = () => {
    cardToken.current += 1;
    setCard(null);
    run(finishWait);
  };

  // ---- the countdown ----

  const clearCountdown = () => {
    if (countdownTimer.current) clearTimeout(countdownTimer.current);
    countdownTimer.current = null;
  };

  const startCountdown = () => {
    clearCountdown();
    cdStarted.current = true;
    countdownOpen.current = true;
    let n = 3;
    setCountdown(n);
    playTick(false);
    const stepOn = () => {
      n -= 1;
      if (n > 0) {
        setCountdown(n);
        playTick(false);
        countdownTimer.current = setTimeout(stepOn, COUNTDOWN_STEP_MS);
        return;
      }
      countdownTimer.current = null;
      countdownOpen.current = false;
      setCountdown(0);
      playTick(true);
      run(begin);
    };
    countdownTimer.current = setTimeout(stepOn, COUNTDOWN_STEP_MS);
  };

  // ---- a new round ----

  const startNew = async (retry: RetryPlan | null, fresh: boolean) => {
    const known = fresh ? await refreshKnowledge() : knowledge;
    if (!alive.current) return;
    clearCountdown();
    countdownOpen.current = false;
    range.current = null;
    pendingRange.current = null;
    resumed.current = false;
    revealToken.current += 1;
    cardToken.current += 1;
    setReveal(null);
    setCard(null);
    setPops([]);
    setBursts([]);
    setShake(null);
    setCountdown(0);
    stopSweep(true);
    cdStarted.current = false;
    const step = startRound(song, known, {
      mode,
      level,
      wait: live.current.settings.wait,
      hasVideo: live.current.hasVideo,
      seed: Date.now() % 1_000_000_000,
      retry,
      reduceMotion: live.current.reduceMotion,
      nowMs: Date.now(),
    });
    roundRef.current = step.state;
    setRound(step.state);
    for (const command of step.commands) execute(command);
    setRoundId((id) => id + 1);
  };

  // The countdown starts once the video is ready (and nothing holds the screen).
  useEffect(() => {
    if (!hasVideo || !ready || paused || round.phase !== 'ready' || cdStarted.current || round.total === 0) return;
    startCountdown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasVideo, ready, paused, round.phase, roundId]);

  // ---- the player's reports ----

  /** The sweep over the current line, kept in step with the video (reduce motion: none). */
  const syncSweep = (s: RoundState, lyric: number) => {
    if (live.current.reduceMotion) return;
    const line = s.cur >= 0 ? s.song.lines[s.cur] : null;
    const end = s.cur >= 0 ? lineEnd(s.song, s.cur) : null;
    if (s.phase !== 'running' || !line || line.tMs == null || end == null || !(end > line.tMs) || (s.waiting && !s.replaying) || live.current.paused) {
      return;
    }
    const sweepMs = end - line.tMs;
    const fraction = clamp01((lyric - line.tMs) / sweepMs);
    if (fraction >= 1) {
      stopSweep(true);
      return;
    }
    const now = Date.now();
    if (!sweepNeedsSync(sweepAnchor.current, fraction, now, sweepMs)) return;
    sweepAnchor.current = { fraction, at: now };
    sweep.stopAnimation();
    sweep.setValue(fraction);
    Animated.timing(sweep, { toValue: 1, duration: Math.max(1, (1 - fraction) * sweepMs), easing: Easing.linear, useNativeDriver: true }).start();
  };

  const nextApi: Api = {
    onTime: (ms) => {
      const jump = seeked.current;
      if (jump) {
        const stale = Date.now() - jump.at < SEEK_GRACE_MS && Math.abs(ms - jump.fromMs) < STALE_MS && Math.abs(ms - jump.toMs) > LANDED_MS;
        if (stale) return;
        seeked.current = null;
      }
      time.current = { videoMs: ms, at: Date.now() };
      const s = roundRef.current;
      if (!s || !s.hasVideo) return;
      const lyric = lyricTimeMs(ms, live.current.offsetMs);
      const r = range.current;
      if (r) {
        if (!r.armed) {
          if (lyric < r.toMs - RANGE_ARM_MS) r.armed = true;
        } else if (lyric >= r.toMs) {
          endRange();
          return;
        } else if (r.toMs - lyric <= RANGE_TIMER_WINDOW_MS) {
          const token = r.token;
          later(() => {
            if (range.current && range.current.token === token) endRange();
          }, r.toMs - lyric);
        }
      }
      if (countdownOpen.current || live.current.paused) return;
      const before = s.cur;
      if (!r) run((state) => tick(state, lyric, Date.now()));
      const now = roundRef.current as RoundState;
      if (now.cur !== before) {
        sweepAnchor.current = null;
        if (!live.current.reduceMotion) sweep.setValue(0);
      }
      syncSweep(now, lyric);
      if (now.phase === 'running' && now.cur >= 0 && !now.replaying) {
        const line = now.song.lines[now.cur];
        const end = lineEnd(now.song, now.cur);
        if (line && line.tMs != null && end != null && end > line.tMs) flushEchoes(now, clamp01((lyric - line.tMs) / (end - line.tMs)));
      }
    },
    onState: (state) => {
      playing.current = state === 'playing';
      if (state !== 'buffering') setVideoState(state);
      // The video must not run while the screen is held (a pause that did not reach the page, or buffering that ended): pause again.
      const held = live.current.paused || heldBefore.current;
      if (state === 'playing') {
        resumed.current = false;
        if (held) player.current?.pause();
      } else if ((state === 'paused' || state === 'cued') && !held && !countdownOpen.current && !resumed.current && expectsPlaying(roundRef.current)) {
        // It stopped (or never started) although the round runs: the player takes no touches, so this was not the
        // learner. Once, on the player's own report; no timer.
        resumed.current = true;
        player.current?.play();
      }
      if (state === 'ended') run((s) => (s.phase === 'running' ? finish(s) : { state: s, commands: [], events: [] }));
    },
    onReady: () => {
      setReady(true);
      player.current?.setVolume(live.current.settings.volume);
    },
    onError: (code) => {
      if (!live.current.hasVideo) return;
      // the song goes on as text, from the top
      showToast(code === 101 || code === 150 ? 'This video cannot be embedded' : 'The video could not play');
      live.current.hasVideo = false;
      setTextFallback(true);
      void startNew(null, false);
    },
    onDuration: (sec) => {
      setDuration(sec);
      live.current.duration = sec;
      if (live.current.storedOffset != null) return;
      const auto = effectiveOffsetMs(null, sec, song.durationSec);
      const before = live.current.offsetMs;
      if (auto === before) return;
      live.current.offsetMs = auto;
      // The length is often known only once the video runs: keep the place in the lyrics and move the video to it.
      const s = roundRef.current;
      if (s && s.phase === 'running' && s.cur >= 0 && !range.current) seekVideo(videoMsOf(lyricTimeMs(time.current.videoMs, before)));
      if (auto !== 0) showToast(`Timing adjusted ${auto > 0 ? '+' : ''}${(auto / 1000).toFixed(1)} s. Fix it in Settings`);
    },
  };
  useEffect(() => {
    api.current = nextApi;
  });

  // ---- text mode: echoes at once, the card gives way to the buttons ----

  useEffect(() => {
    if (hasVideo || round.phase !== 'running' || round.cur < 0) return;
    for (const pi of echoCandidates(round, round.cur)) run((s) => fireEcho(s, s.cur, pi));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasVideo, round.cur, round.phase]);

  // ---- holding the screen: settings, timing, another screen, the app in the background ----

  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (!focused && hasVideo) setAway(true);
  }
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && live.current.hasVideo) setAway(true);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!hasVideo) return;
    if (paused && !heldBefore.current) {
      heldBefore.current = true;
      player.current?.pause();
      sweep.stopAnimation();
      sweepAnchor.current = null;
      if (countdownOpen.current) {
        clearCountdown();
        countdownOpen.current = false;
        cdStarted.current = false;
        setCountdown(0);
      }
    } else if (!paused && heldBefore.current) {
      heldBefore.current = false;
      const clip = pendingRange.current;
      pendingRange.current = null;
      if (clip) execute(clip);
      else if (expectsPlaying(roundRef.current)) player.current?.play();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, hasVideo]);

  // The video that never gets ready: the song goes on as text.
  useEffect(() => {
    if (!hasVideo || ready) return;
    const timer = setTimeout(() => api.current?.onError(-2), READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [hasVideo, ready]);

  useEffect(() => {
    alive.current = true;
    const pending = timers.current;
    const handle = player;
    return () => {
      alive.current = false;
      handle.current?.pause();
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
      if (countdownTimer.current) clearTimeout(countdownTimer.current);
      sweep.stopAnimation();
    };
  }, [sweep]);

  // ---- the learner's moves ----

  const pick = (n: number) => {
    const s = roundRef.current;
    if (!s) return;
    const step = answer(s, n, lyricNow(), Date.now());
    if (step.state !== s) commit(step);
  };

  const doReplay = () => run((s) => replay(s, lyricNow(), Date.now()));
  const doNext = () => {
    revealToken.current += 1;
    cardToken.current += 1;
    setReveal(null);
    setCard(null);
    run((s) => nextLine(s, Date.now()));
  };
  const doSkip = () => run((s) => skipLine(s));

  /** Closing a sheet lets the video go on; a line that waited and no longer should (Wait for me turned off) goes on too. */
  const closeSheet = () => {
    setSheet(null);
    const s = roundRef.current;
    if (s && s.phase === 'running' && s.waiting && !s.replaying && !waitOn(s)) commit(resumePlay(s));
  };

  const leave = () => {
    player.current?.pause();
    onExit();
  };

  const nudge = (deltaMs: number) => {
    const next = nudgeOffsetMs(offsetMs, deltaMs);
    setStoredOffset(next);
    live.current.offsetMs = next;
    onOffset(song.songId, next);
    void setSongOffset(song.songId, next).catch(() => undefined);
  };
  const lineNow = () => {
    const s = roundRef.current;
    const line = s && s.cur >= 0 ? s.song.lines[s.cur] : null;
    if (!line || line.tMs == null) return;
    const next = offsetForLineNow(time.current.videoMs, line.tMs);
    setStoredOffset(next);
    live.current.offsetMs = next;
    onOffset(song.songId, next);
    void setSongOffset(song.songId, next).catch(() => undefined);
  };

  // ---- rendering ----

  const fever = round.run.combo >= FEVER_AT;
  const curChars = round.cur >= 0 ? Array.from(round.song.lines[round.cur]?.text ?? '').length : 0;
  // a long line gets smaller letters and no dim neighbours, so it still fits above the buttons
  const curSize = Math.min(curChars > 22 ? 22 : curChars > 14 ? 26 : 30, lyricFontSize(window.width - 16));
  const videoHeight = Math.round((window.width * 9) / 16);
  const compact = window.height < SHORT_SCREEN || curChars > 14;
  const cur = round.cur;
  const prevLi = cur > 0 ? cur - 1 : -1;
  const nextLi = cur < 0 ? (round.song.lines.length > 0 ? 0 : -1) : cur + 1 < round.song.lines.length ? cur + 1 : -1;
  const running = round.phase === 'running' || round.phase === 'ready';
  const yourTurn = round.phase === 'running' && round.waiting && !round.replaying && cur >= 0 && hasOpen(round, cur);
  const mixType = round.mode === 'mix' && cur >= 0 && round.lines[cur] ? modeOf(round, cur) : null;
  const showChoices = round.phase === 'running' && !reveal && !!round.active && choicesVisible(round);
  // The word card shows for the last gap of a line; the next gap's buttons take its place.
  const showCard = !!card && !reveal && !showChoices;
  const hiddenChoices = round.phase === 'running' && !reveal && !!round.active && !choicesVisible(round);
  const sweepValue = hasVideo && !reduceMotion ? sweep : null;
  const noGaps = round.total === 0;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={[styles.topbar, { paddingTop: insets.top }]}>
        <View style={styles.topRow}>
          <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel="Back to songs" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <X size={IconSize.lg} color={R.text} />
          </Pressable>
          {fever ? (
            <View style={styles.feverTag} accessibilityLabel={`Fever, times ${multiplier(round.run.combo)}`}>
              <Text style={styles.feverLabel}>{`Fever x${multiplier(round.run.combo)}`}</Text>
            </View>
          ) : (
            <Text style={styles.songTitle} numberOfLines={1}>
              {songTitleOnly(song.artist, song.title)}
            </Text>
          )}
          <View style={styles.scoreBox}>
            <ScoreText score={round.run.score} reduceMotion={reduceMotion} />
            <Text style={[styles.combo, round.run.combo === 0 && styles.hidden]} accessibilityElementsHidden={round.run.combo === 0}>
              {`x${round.run.combo} combo`}
            </Text>
          </View>
          <Pressable onPress={() => setSheet('settings')} accessibilityRole="button" accessibilityLabel="Settings" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <Settings size={IconSize.lg} color={R.text} />
          </Pressable>
        </View>
      </View>

      {hasVideo && song.videoId ? (
        <View style={[styles.video, { height: videoHeight }, !running && styles.videoAway]}>
          <YouTubePlayer
            ref={player}
            videoId={song.videoId}
            startVolume={startVolume}
            style={{ width: window.width, height: videoHeight }}
            onReady={() => api.current?.onReady()}
            onTime={(ms) => api.current?.onTime(ms)}
            onState={(state) => api.current?.onState(state)}
            onError={(code) => api.current?.onError(code)}
            onDuration={(sec) => api.current?.onDuration(sec)}
          />
          <VideoCover videoId={song.videoId} width={window.width} height={videoHeight} shown={!ready || videoState !== 'playing'} reduceMotion={reduceMotion} />
          {!ready ? (
            <View style={styles.veil} accessibilityLabel="Loading the video">
              <ActivityIndicator color={R.textSecondary} />
            </View>
          ) : null}
          {countdown > 0 ? (
            <View style={styles.veil} accessibilityLiveRegion="assertive" accessibilityLabel={String(countdown)}>
              <Text style={styles.countdown}>{countdown}</Text>
            </View>
          ) : null}
          {/* The judgement pops over the video, never over the lyrics. */}
          {pops.map((pop) => (
            <Pop key={pop.id} pop={pop} reduceMotion={reduceMotion} onDone={dropPop} />
          ))}
        </View>
      ) : null}

      <View
        style={[
          styles.stage,
          { marginBottom: Spacing.sm + insets.bottom },
        ]}
      >
        {/* Fever: an amber ring drawn over the stage's edge, so the 1 pt border and the layout never change. */}
        {fever ? <View style={styles.feverRing} pointerEvents="none" /> : null}
        {!hasVideo && running && !noGaps ? (
          // No video to pop over: the judgement has a band of its own above the lyrics.
          <View style={styles.popBand} pointerEvents="none">
            {pops.map((pop) => (
              <Pop key={pop.id} pop={pop} reduceMotion={reduceMotion} onDone={dropPop} band />
            ))}
          </View>
        ) : null}
        {noGaps ? (
          <View style={styles.center}>
            <Text style={styles.plainText}>No gaps in this song</Text>
          </View>
        ) : running ? (
          <>
            <ScrollView style={styles.mid} contentContainerStyle={styles.midContent} bounces={false} showsVerticalScrollIndicator={false}>
              <View style={styles.tagRow}>
                {mixType ? (
                  <View style={[styles.typeTag, mixType === 'listen' && styles.typeListen, mixType === 'meaning' && styles.typeMeaning]}>
                    <Text style={[styles.typeLabel, mixType === 'listen' && styles.typeListenLabel, mixType === 'meaning' && styles.typeMeaningLabel]}>{MODE_LABEL[mixType]}</Text>
                  </View>
                ) : null}
                {yourTurn ? (
                  <View style={styles.turn} accessibilityLiveRegion="polite">
                    <Text style={styles.turnLabel}>Your turn</Text>
                  </View>
                ) : null}
              </View>
              {prevLi >= 0 && !compact ? (
                <View style={styles.dimPrev}>
                  <GapLine round={round} li={prevLi} role="prev" furigana={settings.furigana} fontSize={Type.md} sweep={null} shake={null} reduceMotion={reduceMotion} fever={fever} />
                </View>
              ) : null}
              <View style={styles.cur}>
                <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flash }]} />
                {cur >= 0 ? (
                  <GapLine
                    round={round}
                    li={cur}
                    role="cur"
                    furigana={settings.furigana}
                    fontSize={curSize}
                    sweep={sweepValue}
                    slotRefs={slotRefs}
                    shake={shake}
                    reduceMotion={reduceMotion}
                    fever={fever}
                  />
                ) : (
                  <Text style={styles.dots} accessibilityLabel="Waiting for the first line">
                    …
                  </Text>
                )}
              </View>
              {nextLi >= 0 && !compact ? (
                <View style={styles.dimNext}>
                  <GapLine round={round} li={nextLi} role="next" furigana={settings.furigana} fontSize={Type.md} sweep={null} shake={null} reduceMotion={reduceMotion} fever={fever} />
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.under}>
              {reveal ? <Choices choices={reveal.choices} reveal={reveal} onPick={pick} /> : null}
              {showChoices && round.active ? <Choices choices={round.active.choices} reveal={null} onPick={pick} /> : null}
              {showCard && card ? <WordCard piece={card.piece} ok={card.ok} retry={card.retry} line={card.line} onDismiss={cardGone} /> : null}
              {hiddenChoices && !showCard ? <Text style={styles.listenHint}>Listen</Text> : null}
              {!hasVideo && round.phase === 'running' ? (
                <View style={styles.textRow}>
                  {hasOpen(round, cur) ? (
                    <SquishPressable onPress={doSkip} accessibilityRole="button" style={styles.action}>
                      <Text style={styles.actionLabel}>Skip line</Text>
                    </SquishPressable>
                  ) : (
                    <SquishPressable onPress={doNext} accessibilityRole="button" style={[styles.action, styles.actionMain]}>
                      <Text style={styles.actionMainLabel}>Next line</Text>
                    </SquishPressable>
                  )}
                </View>
              ) : null}
            </View>
            {hasVideo && round.phase === 'running' && cur >= 0 ? (
              <SquishPressable
                onPress={doReplay}
                disabled={round.replaying}
                accessibilityRole="button"
                accessibilityState={{ disabled: round.replaying }}
                style={[styles.replay, round.replaying && styles.off]}
              >
                <Text style={styles.actionLabel}>Replay line</Text>
              </SquishPressable>
            ) : null}
          </>
        ) : (
          <GapEnd
            round={round}
            songId={song.songId}
            translation={translation}
            knowledge={knowledge}
            refreshKnowledge={refreshKnowledge}
            reduceMotion={reduceMotion}
            spanOf={savedSpan}
            showToast={showToast}
            onStep={commit}
            onAgain={() => void startNew(null, true)}
            onRetry={() => {
              const plan = retryPlan(round);
              if (plan) void startNew(plan, true);
            }}
            onBack={leave}
          />
        )}
        {away && sheet === null ? (
          <View style={styles.paused}>
            <Pressable onPress={() => setAway(false)} accessibilityRole="button" accessibilityLabel="Resume" style={({ pressed }) => [styles.pausedButton, pressed && styles.pressed]}>
              <Text style={styles.pausedLabel}>Paused</Text>
              <Text style={styles.pausedHint}>Tap to go on</Text>
            </Pressable>
          </View>
        ) : null}
        <Text style={styles.sr} accessibilityLiveRegion="polite">
          {announce}
        </Text>
      </View>

      {bursts.map((burst) => (
        <Burst key={burst.id} burst={burst} onDone={dropBurst} />
      ))}

      {sheet === 'settings' ? (
        <GapSettingsSheet
          wait={settings.wait}
          furigana={settings.furigana}
          sound={settings.sound}
          volume={hasVideo ? settings.volume : null}
          onWait={(on) => {
            settings.setWait(on);
            const s = roundRef.current;
            if (s) {
              const next = { ...s, wait: on };
              roundRef.current = next;
              setRound(next);
            }
          }}
          onFurigana={settings.setFurigana}
          onSound={settings.setSound}
          onVolume={(v) => {
            settings.setVolume(v);
            player.current?.setVolume(v);
          }}
          onTiming={hasVideo ? () => setSheet('timing') : null}
          onClose={closeSheet}
          bottomInset={insets.bottom}
          reduceMotion={reduceMotion}
        />
      ) : null}
      {sheet === 'timing' ? (
        <TimingSheet
          songTitle={songTitleOnly(song.artist, song.title)}
          offsetMs={offsetMs}
          hasVideo={hasVideo}
          onNudge={nudge}
          onLineNow={lineNow}
          onClose={closeSheet}
          bottomInset={insets.bottom}
          reduceMotion={reduceMotion}
        />
      ) : null}
      <Toast toast={toast} topInset={insets.top} reduceMotion={reduceMotion} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: R.background,
  },
  topbar: {
    backgroundColor: R.background,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 52,
    paddingHorizontal: Spacing.xs,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  songTitle: {
    flex: 1,
    marginHorizontal: Spacing.xs,
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  feverTag: {
    flex: 1,
    alignItems: 'flex-start',
    marginHorizontal: Spacing.xs,
  },
  feverLabel: {
    paddingHorizontal: Spacing.sm + Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.onAmberFill,
    backgroundColor: R.amberFill,
    fontVariant: ['tabular-nums'],
  },
  scoreBox: {
    alignItems: 'flex-end',
    minWidth: 72, // a combo of 10 or 100 does not push the song title
  },
  combo: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.amberText,
    fontVariant: ['tabular-nums'],
  },
  hidden: {
    opacity: 0,
  },
  video: {
    backgroundColor: '#000', // the video's own black while it loads
    overflow: 'hidden',
  },
  veil: {
    ...(StyleSheet.absoluteFill as object),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Game.veil,
  },
  countdown: {
    fontFamily: Fonts.uiBold,
    fontSize: 96,
    color: R.text,
  },
  videoAway: {
    display: 'none',
  },
  stage: {
    flex: 1,
    marginHorizontal: Spacing.sm,
    marginTop: Spacing.sm,
    padding: Spacing.sm,
    overflow: 'hidden',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Game.stageBorder,
    backgroundColor: Game.stage,
  },
  feverRing: {
    ...(StyleSheet.absoluteFill as object),
    borderWidth: 2,
    borderColor: R.amberFill,
    borderRadius: Radius.lg - 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plainText: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
  },
  mid: {
    flex: 1,
    minHeight: 0,
  },
  midContent: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  popBand: {
    height: 44,
    marginBottom: Spacing.xs,
  },
  tagRow: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  typeTag: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    backgroundColor: Game.soft,
  },
  typeListen: {
    backgroundColor: R.indigoSoft,
  },
  typeMeaning: {
    backgroundColor: R.amberSoft,
  },
  typeLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.text,
  },
  typeListenLabel: {
    color: R.indigoText,
  },
  typeMeaningLabel: {
    color: R.amberText,
  },
  turn: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    backgroundColor: R.indigoFill,
  },
  turnLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.onSolid,
  },
  dimPrev: {
    opacity: 0.6,
    maxHeight: 64,
    overflow: 'hidden',
  },
  dimNext: {
    opacity: 0.5,
    maxHeight: 64,
    overflow: 'hidden',
  },
  cur: {
    minHeight: 96,
    justifyContent: 'center',
    paddingVertical: 2,
  },
  flash: {
    ...(StyleSheet.absoluteFill as object),
    borderRadius: Radius.md,
    backgroundColor: Game.clear,
  },
  dots: {
    textAlign: 'center',
    fontFamily: Fonts.ui,
    fontSize: Type.xxl,
    color: R.textSecondary,
  },
  under: {
    minHeight: 150,
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  listenHint: {
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.indigoText,
  },
  textRow: {
    alignItems: 'center',
  },
  replay: {
    alignSelf: 'center',
    minHeight: 44,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  actionMain: {
    backgroundColor: R.indigoFill,
    borderColor: R.indigoFill,
  },
  actionLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  actionMainLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.onSolid,
  },
  paused: {
    ...(StyleSheet.absoluteFill as object),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Scrim.glass,
  },
  pausedButton: {
    minWidth: 160,
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  pausedLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    color: R.text,
  },
  pausedHint: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
  sr: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  off: {
    opacity: 0.4,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
