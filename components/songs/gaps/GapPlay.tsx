import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PlayerState, YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { copyText } from '@/components/songs/reels/copy';
import { TimingSheet } from '@/components/songs/reels/TimingSheet';
import { Toast } from '@/components/songs/reels/Toast';
import { useAlive } from '@/components/songs/reels/useAlive';
import { useLyricSweep } from '@/components/songs/reels/useLyricSweep';
import { useToast } from '@/components/songs/reels/useToast';
import { BlurredPicture, type CardSong } from '@/components/songs/reels/CardBackdrop';
import { Fonts, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { recordSongAnswer } from '@/services/db/practiceLog';
import type { ReelSong } from '@/services/db/songImport';
import { FEVER_AT, lineEnd, type GapLevel } from '@/utils/gapGame';
import {
  answer,
  begin,
  echoCandidates,
  finish,
  finishWait,
  fireEcho,
  nextLine,
  pickSense,
  placeTile,
  replay,
  replayDone,
  resumePlay,
  retryPlan,
  skipLine,
  startRound,
  tick,
  waitOn,
  type GapMode,
  type RetryPlan,
  type RoundEvent,
  type RoundState,
  type RoundStep,
} from '@/utils/gapRound';
import type { WordKnowledge } from '@/utils/reelsFeed';
import { pieceWindows, songTitleOnly } from '@/utils/reelsView';
import type { OffsetMark } from '@/utils/songTiming';

import { GapEnd } from './GapEnd';
import { Burst, Pop } from './GapFx';
import { GapSettingsSheet } from './GapSettingsSheet';
import type { GapSettings } from './gapSettings';
import { GapStage } from './GapStage';
import { GapTopBar } from './GapTopBar';
import { GapVideo } from './GapVideo';
import { playsWithVideo } from './modes';
import { Game, R, Scrim } from './palette';
import { useCountdown } from './useCountdown';
import { useGapFx } from './useGapFx';
import { useLater } from './useLater';
import { useRoundVideo } from './useRoundVideo';

/** How long the player may take to be ready before the round goes on as text. */
const READY_TIMEOUT_MS = 15_000;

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
  /** The timing the learner stored for the song (kept by the screen so the next round has it). */
  onOffset: (songId: number, offsetMs: number | null, marks: readonly OffsetMark[]) => void;
}

/** What the screen does, read through a ref so timers and the player's reports always see the latest state. */
interface Api {
  /** One step of the round, applied. */
  run: (fn: (state: RoundState) => RoundStep) => void;
  onTime: (ms: number) => void;
  onState: (state: PlayerState) => void;
  onReady: () => void;
  onError: (code: number) => void;
  onDuration: (sec: number) => void;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));

/**
 * One round of the gap game. The rules are the reducer `utils/gapRound.ts`; here its steps are applied: the state is kept,
 * its commands go to the video (`useRoundVideo`) and its events to what is seen and heard (`useGapFx`).
 */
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
      english: translation,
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
  const [away, setAway] = useState(false);
  const [sheet, setSheet] = useState<'settings' | 'timing' | null>(null);
  const [startVolume] = useState(settings.volume);
  const paused = sheet !== null || away;

  // ---- refs for code that runs later ----
  const alive = useAlive();
  const player = useRef<YouTubePlayerHandle>(null);
  const api = useRef<Api | null>(null);
  const live = useRef({ paused, reduceMotion, hasVideo, settings });
  useEffect(() => {
    live.current = { paused, reduceMotion, hasVideo, settings };
  });

  const later = useLater(alive);
  const { toast, showToast } = useToast();
  /** The words of this round whose first answer is kept for the study day. */
  const kept = useRef(new Set<number>());
  const sweep = useLyricSweep();
  const countdown = useCountdown(() => api.current?.run(begin));
  const fx = useGapFx({ song, translation, alive, reduceMotion, later, onGoOn: () => api.current?.run(finishWait) });
  const video = useRoundVideo({ player, roundNow: roundRef, song, hasVideo, paused, later, onRangeEnd: () => api.current?.run(replayDone), onOffset });

  // ---- applying a step of the round ----

  const keep = (state: RoundState) => {
    roundRef.current = state;
    setRound(state);
  };

  /** A word counts once a round, by its first answer; one the song passed by (`late`) was not answered. */
  const keepAnswers = (events: readonly RoundEvent[]) => {
    for (const e of events) {
      if ((e.type !== 'hit' && e.type !== 'miss') || (e.type === 'miss' && e.reason === 'late') || kept.current.has(e.wordId)) continue;
      kept.current.add(e.wordId);
      void recordSongAnswer(e.wordId, e.type === 'hit');
    }
  };

  const commit = (step: RoundStep) => {
    const changed = step.state !== roundRef.current;
    if (changed) keep(step.state);
    for (const command of step.commands) video.execute(command);
    fx.show(step.events);
    keepAnswers(step.events);
    if (!changed) return;
    const next = step.state;
    if (next.waiting && !next.replaying) {
      sweep.stop(true);
      flushEchoes(next);
    }
    if (next.phase === 'review' || next.phase === 'ended') {
      sweep.stop(true);
      video.dropRange();
    }
  };

  const run = (fn: (state: RoundState) => RoundStep) => {
    const s = roundRef.current;
    if (s) commit(fn(s));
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
      keep(state);
      fx.show(events);
    }
  };

  // ---- a new round ----

  const startNew = async (retry: RetryPlan | null, fresh: boolean) => {
    const known = fresh ? await refreshKnowledge() : knowledge;
    if (!alive.current) return;
    countdown.reset();
    video.reset();
    fx.clearAll();
    kept.current.clear();
    sweep.stop(true);
    const step = startRound(song, known, {
      mode,
      level,
      wait: live.current.settings.wait,
      english: translation,
      hasVideo: live.current.hasVideo,
      seed: Date.now() % 1_000_000_000,
      retry,
      reduceMotion: live.current.reduceMotion,
      nowMs: Date.now(),
    });
    keep(step.state);
    for (const command of step.commands) video.execute(command);
    setRoundId((id) => id + 1);
  };

  // The countdown starts once the video is ready (and nothing holds the screen).
  useEffect(() => {
    if (!hasVideo || !ready || paused || round.phase !== 'ready' || countdown.hasBegun() || round.total === 0) return;
    countdown.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasVideo, ready, paused, round.phase, roundId]);

  // ---- the player's reports ----

  /** How far line `s.cur` has been sung (0..1) and how long it lasts; null when it has no times. */
  const sungOf = (s: RoundState, lyric: number): { fraction: number; ms: number } | null => {
    const line = s.cur >= 0 ? s.song.lines[s.cur] : null;
    const end = s.cur >= 0 ? lineEnd(s.song, s.cur) : null;
    if (!line || line.tMs == null || end == null || !(end > line.tMs)) return null;
    const ms = end - line.tMs;
    return { fraction: clamp01((lyric - line.tMs) / ms), ms };
  };

  const nextApi: Api = {
    run,
    onTime: (ms) => {
      const lyric = video.report(ms);
      if (lyric === null || countdown.isOpen() || live.current.paused) return;
      const before = roundRef.current?.cur;
      if (!video.inRange()) run((state) => tick(state, lyric, Date.now()));
      const now = roundRef.current as RoundState;
      if (now.cur !== before) sweep.startOver(!live.current.reduceMotion);
      const sung = now.phase === 'running' ? sungOf(now, lyric) : null;
      if (!sung) return;
      if (!live.current.reduceMotion && (!now.waiting || now.replaying)) sweep.follow(sung.fraction, sung.ms);
      if (!now.replaying) flushEchoes(now, sung.fraction);
    },
    onState: (state) => {
      video.onState(state, countdown.isOpen());
      if (state === 'ended' && !live.current.paused) run(finish); // not when it ran out behind the Timing sheet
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
      const shift = video.learnLength(sec);
      if (shift) showToast(`Timing adjusted ${shift > 0 ? '+' : ''}${(shift / 1000).toFixed(1)} s. Fix it in Settings`);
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
  // The song may be playing for the Timing sheet.
  useEffect(() => {
    if (away) player.current?.pause();
  }, [away]);

  useEffect(() => {
    if (!hasVideo) return;
    if (!paused) {
      video.release();
      return;
    }
    if (!video.hold()) return;
    sweep.stop(false);
    if (countdown.isOpen()) countdown.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, hasVideo]);

  // The video that never gets ready: the song goes on as text.
  useEffect(() => {
    if (!hasVideo || ready) return;
    const timer = setTimeout(() => api.current?.onError(-2), READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [hasVideo, ready]);

  useEffect(() => () => player.current?.pause(), []);

  // ---- the learner's moves ----

  const pick = (n: number) => {
    const s = roundRef.current;
    if (!s) return;
    const step = answer(s, n, video.lyricNow(), Date.now());
    if (step.state !== s) commit(step);
  };

  const doNext = () => {
    fx.clearAnswer();
    run((s) => nextLine(s, Date.now()));
  };

  /** Closing a sheet lets the video go on; a line that waited and no longer should (Wait for me turned off) goes on too. */
  const closeSheet = () => {
    setSheet(null);
    const s = roundRef.current;
    if (s && s.phase === 'running' && s.waiting && !s.replaying && !waitOn(s)) commit(resumePlay(s));
  };

  const openTiming = () => {
    setSheet('timing');
    video.listen();
  };

  const leave = () => {
    player.current?.pause();
    onExit();
  };

  // ---- rendering ----

  const fever = round.run.combo >= FEVER_AT;
  const running = round.phase === 'running' || round.phase === 'ready';
  const noGaps = round.total === 0;
  const asked = Object.values(round.lines);
  const answered = asked.reduce((n, l) => n + l.gaps.filter((g) => g.status !== null).length + (l.task && l.task.status !== null ? 1 : 0), 0);
  const behind: CardSong = { slug: song.slug, artist: song.artist, title: song.title, videoId: song.videoId, coverId: song.videoId, still: true };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <BlurredPicture song={behind} pictureId={song.videoId} width={window.width} height={window.height} />
      <View style={styles.dark} pointerEvents="none" />
      <GapTopBar
        title={songTitleOnly(song.artist, song.title)}
        run={round.run}
        fever={fever}
        topInset={insets.top}
        reduceMotion={reduceMotion}
        onLeave={leave}
        onSettings={() => setSheet('settings')}
      />

      {hasVideo && song.videoId ? (
        <GapVideo
          playerRef={player}
          videoId={song.videoId}
          width={window.width}
          height={Math.round((window.width * 9) / 16)}
          startVolume={startVolume}
          ready={ready}
          playing={video.videoState === 'playing'}
          away={!running}
          countdown={countdown.count}
          pops={fx.pops}
          onPopDone={fx.dropPop}
          reduceMotion={reduceMotion}
          onReady={() => api.current?.onReady()}
          onTime={(ms) => api.current?.onTime(ms)}
          onState={(state) => api.current?.onState(state)}
          onError={(code) => api.current?.onError(code)}
          onDuration={(sec) => api.current?.onDuration(sec)}
        />
      ) : null}

      {running && !noGaps ? (
        // how far the round is, on the video's lower edge
        <View style={styles.track} accessible accessibilityLabel={`${answered} of ${round.total} answered`}>
          <View style={[styles.done, { width: `${Math.round((100 * answered) / Math.max(1, round.total))}%` }]} />
        </View>
      ) : null}
      <View style={[styles.stage, { marginBottom: Spacing.sm + insets.bottom }]}>
        {!hasVideo && running && !noGaps ? (
          // No video to pop over: the judgement has a band of its own above the lyrics.
          <View style={styles.popBand} pointerEvents="none">
            {fx.pops.map((pop) => (
              <Pop key={pop.id} pop={pop} reduceMotion={reduceMotion} onDone={fx.dropPop} band />
            ))}
          </View>
        ) : null}
        {noGaps ? (
          <View style={styles.center}>
            <Text style={styles.plainText}>No gaps in this song</Text>
          </View>
        ) : running ? (
          <GapStage
            round={round}
            hasVideo={hasVideo}
            fever={fever}
            furigana={settings.furigana}
            sweep={hasVideo && !reduceMotion ? sweep.value : null}
            flash={fx.flash}
            shake={fx.shake}
            slotRefs={fx.slotRefs}
            reveal={fx.reveal}
            card={fx.card}
            reduceMotion={reduceMotion}
            onPick={pick}
            wrongTile={fx.wrongTile}
            onTile={(n) => run((s) => placeTile(s, n, Date.now()))}
            onSense={(n) => run((s) => pickSense(s, n, Date.now()))}
            onCardGone={fx.cardGone}
            onCopy={(text) => void copyText(text, showToast)}
            onSkip={() => run(skipLine)}
            onNext={doNext}
            onReplay={() => run((s) => replay(s, video.lyricNow(), Date.now()))}
          />
        ) : (
          <GapEnd
            round={round}
            songId={song.songId}
            translation={translation}
            knowledge={knowledge}
            refreshKnowledge={refreshKnowledge}
            reduceMotion={reduceMotion}
            spanOf={video.savedSpan}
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
          {fx.announce}
        </Text>
      </View>

      {fx.bursts.map((burst) => (
        <Burst key={burst.id} burst={burst} onDone={fx.dropBurst} />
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
            if (s) keep({ ...s, wait: on });
          }}
          onFurigana={settings.setFurigana}
          onSound={settings.setSound}
          onVolume={(v) => {
            settings.setVolume(v);
            player.current?.setVolume(v);
          }}
          onTiming={hasVideo ? openTiming : null}
          onClose={closeSheet}
          bottomInset={insets.bottom}
          reduceMotion={reduceMotion}
        />
      ) : null}
      {sheet === 'timing' ? (
        <TimingSheet
          songTitle={songTitleOnly(song.artist, song.title)}
          hasVideo={hasVideo}
          lines={song.lines}
          startLine={Math.max(0, round.cur)}
          offset={video.offset}
          isSet={video.offsetIsSet}
          videoNow={video.videoNow}
          onChange={video.changeOffset}
          onReset={video.resetOffset}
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
  stage: {
    flex: 1,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  track: {
    height: 3,
    backgroundColor: Game.soft,
  },
  done: {
    height: 3,
    backgroundColor: R.text,
  },
  /** Darker than behind a Reels cover: small grey text stands straight on it. */
  dark: {
    ...(StyleSheet.absoluteFill as object),
    backgroundColor: Game.veil,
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
  popBand: {
    height: 44,
    marginBottom: Spacing.xs,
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
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
