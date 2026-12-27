import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrammarSheet } from '@/components/GrammarSheet';
import { useLineKeep } from '@/components/songs/useLineKeep';
import { useLineLike } from '@/components/songs/useLineLike';
import { useSongReviewEntries } from '@/components/songs/useSongReviewEntries';
import type { PlayerState, YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { BreakdownSheet } from '@/components/songs/reels/BreakdownSheet';
import { copyText } from '@/components/songs/reels/copy';
import { TimingSheet } from '@/components/songs/reels/TimingSheet';
import { Toast } from '@/components/songs/reels/Toast';
import { useAlive } from '@/components/songs/reels/useAlive';
import { useLyricSweep } from '@/components/songs/reels/useLyricSweep';
import { useToast } from '@/components/songs/reels/useToast';
import { FilledButton } from '@/components/FilledButton';
import { EmptyView } from '@/components/StateView';
import { Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { AlwaysDark } from '@/hooks/useTheme';
import { recordSongAnswer } from '@/services/db/practiceLog';
import type { ReelSong } from '@/services/db/songImport';
import { recordWordQuiz, songListName } from '@/services/db/songs';
import { explainerEnglish, teacherContext } from '@/services/songReviews';
import { lineEnd, type GapLevel } from '@/utils/gapGame';
import {
  answer,
  begin,
  finish,
  finishWait,
  goToLine,
  hasOpen,
  nextLine,
  pastLines,
  pickSense,
  placeTile,
  replay,
  replayDone,
  resumePlay,
  retryPlan,
  skipLine,
  startRound,
  stepTarget,
  tick,
  waitOn,
  type RetryPlan,
  type RoundEvent,
  type RoundState,
  type RoundStep,
} from '@/utils/gapRound';
import { lineBreakdown } from '@/utils/lineBreakdown';
import type { WordKnowledge } from '@/utils/reelsFeed';
import { phraseTranslation, songPhrases } from '@/utils/reelsPhrases';
import { songTitleOnly } from '@/utils/reelsView';
import type { OffsetMark } from '@/utils/songTiming';

import { GapEnd } from './GapEnd';
import { Pop } from './GapFx';
import { GapSettingsSheet } from './GapSettingsSheet';
import type { GapSettings } from './gapSettings';
import { GapStage } from './GapStage';
import { GapTopBar } from './GapTopBar';
import { GapVideo } from './GapVideo';
import { playsWithVideo } from './modes';
import { R, Scrim } from './palette';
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
export function GapPlay({ song, translation = null, knowledge, refreshKnowledge, level, settings, focused, reduceMotion, onExit, onOffset }: PlayProps) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const router = useRouter();
  const routes = useStackRoutes();
  const videoCapable = playsWithVideo(song);

  // The learner's wording shows here as in Reels. It belongs to a phrase: a single line takes it only when the line is the
  // whole phrase, or already carried the phrase's English. The round itself is built from the source.
  const phrases = useMemo(() => songPhrases(song.lines, translation ?? undefined), [song.lines, translation]);
  const reviewAt = useSongReviewEntries(song.songId, translation);
  const phraseOf = (i: number) => phrases.find((p) => p.i <= i && i <= (p.until ?? p.i));
  const worded: Record<number, string> = {};
  for (const phrase of phrases) {
    const choice = reviewAt(phrase.i, phrase.text)?.decision;
    if (!choice?.text || choice.kind === 'reset') continue;
    const held = song.lines.filter((l) => l.i >= phrase.i && l.i <= (phrase.until ?? phrase.i));
    if (held.every((l) => translation?.[l.i] === translation?.[phrase.i])) for (const l of held) worded[l.i] = choice.text;
  }
  const displayed: Readonly<Record<number, string>> | null = Object.keys(worded).length ? { ...translation, ...worded } : translation;

  // ---- the round ----
  const [textFallback, setTextFallback] = useState(false);
  const hasVideo = videoCapable && !textFallback;
  const [first] = useState(() =>
    startRound(song, knowledge, {
      level,
      wait: settings.wait,
      english: translation,
      hasVideo: videoCapable,
      seed: Date.now() % 1_000_000_000,
      reduceMotion,
    }),
  );
  const roundRef = useRef<RoundState | null>(first.state);
  const [round, setRound] = useState<RoundState>(first.state);
  const [roundId, setRoundId] = useState(0);

  // ---- what the screen shows besides the round ----
  const [ready, setReady] = useState(false);
  /** The learner paused, or the app was away: it stands still until Play. */
  const [stopped, setStopped] = useState(false);
  const [sheet, setSheet] = useState<'settings' | 'timing' | 'past' | null>(null);
  /** The line the Breakdown sheet shows. */
  const [pastAt, setPastAt] = useState(-1);
  const [grammarId, setGrammarId] = useState<string | null>(null);
  const [startVolume] = useState(settings.volume);
  const paused = sheet !== null || stopped;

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
  /** The word card was done while the screen was held: the round goes on when the hold ends. */
  const goOnAfterHold = useRef(false);
  const goOn = () => {
    if (live.current.paused) goOnAfterHold.current = true;
    else api.current?.run(finishWait);
  };
  const fx = useGapFx({ song, translation: displayed, reduceMotion, later, onGoOn: goOn });
  const video = useRoundVideo({ player, roundNow: roundRef, song, hasVideo, paused, later, onRangeEnd: () => api.current?.run(replayDone), onOffset });

  // ---- applying a step of the round ----

  const keep = (state: RoundState) => {
    roundRef.current = state;
    setRound(state);
  };

  /**
   * A word counts once a round, by its first answer; one the song passed by (`late`) was not answered. A miss also goes
   * to the reels' memory, so the next Reels session opens with it (docs/songs.md 12). A hit does not: there "right" means
   * the word was asked for its meaning, which picking it by ear from four doesn't show.
   */
  const keepAnswers = (events: readonly RoundEvent[]) => {
    for (const e of events) {
      if ((e.type !== 'hit' && e.type !== 'miss') || (e.type === 'miss' && e.reason === 'late') || kept.current.has(e.wordId)) continue;
      kept.current.add(e.wordId);
      void recordSongAnswer(e.wordId, e.type === 'hit');
      if (e.type === 'miss') void recordWordQuiz(e.wordId, false, Date.now()).catch(() => undefined);
    }
  };

  const commit = (step: RoundStep) => {
    const before = roundRef.current;
    const changed = step.state !== before;
    if (changed) keep(step.state);
    for (const command of step.commands) video.execute(command);
    fx.show(step.events);
    keepAnswers(step.events);
    if (!changed) return;
    const next = step.state;
    if (next.waiting && !next.replaying) sweep.stop(true);
    // a line sought back to is sung again: its sweep starts over
    if (next.hearing && !next.hearing.landed && next.hearing !== before?.hearing) {
      if (live.current.paused) sweep.stop(true); // standing still, it is there to be read
      else sweep.startOver(!live.current.reduceMotion);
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

  // ---- a new round ----

  const startNew = async (retry: RetryPlan | null, fresh: boolean) => {
    const known = fresh ? await refreshKnowledge() : knowledge;
    if (!alive.current) return;
    countdown.reset();
    video.reset();
    fx.clearAll();
    goOnAfterHold.current = false;
    setStopped(false);
    // the video can fail behind the Breakdown sheet: the new round has no line to show there
    setSheet((open) => (open === 'past' ? null : open));
    kept.current.clear();
    sweep.stop(true);
    const step = startRound(song, known, {
      level,
      wait: live.current.settings.wait,
      english: translation,
      hasVideo: live.current.hasVideo,
      seed: Date.now() % 1_000_000_000,
      retry,
      reduceMotion: live.current.reduceMotion,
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
      // until the video reports from the line's start again, a position is from before the seek
      const sung = now.phase === 'running' && !(now.hearing && !now.hearing.landed) ? sungOf(now, lyric) : null;
      if (!sung) return;
      if (!live.current.reduceMotion && (!now.waiting || now.replaying)) sweep.follow(sung.fraction, sung.ms);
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

  // ---- holding the screen: settings, timing, another screen, the app in the background ----

  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (!focused && hasVideo) setStopped(true);
  }
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && live.current.hasVideo) setStopped(true);
    });
    return () => subscription.remove();
  }, []);
  // The song may be playing for the Timing sheet.
  useEffect(() => {
    if (stopped) player.current?.pause();
  }, [stopped]);

  useEffect(() => {
    if (!hasVideo) return;
    if (!paused) {
      video.release();
      if (goOnAfterHold.current) {
        goOnAfterHold.current = false;
        api.current?.run(finishWait);
      }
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
    const step = answer(s, n, Date.now());
    if (step.state !== s) commit(step);
  };

  const doNext = () => {
    fx.clearAnswer();
    run(nextLine);
  };

  /** Closing a sheet lets the video go on; a line that waited and no longer should (Wait for me turned off) goes on too. */
  const closeSheet = () => {
    setSheet(null);
    const s = roundRef.current;
    if (s && s.phase === 'running' && s.waiting && !s.replaying && !waitOn(s)) commit(resumePlay(s));
  };

  // ---- Pause, Play, and the line before and after ----

  /** While the song waits for an answer, Play sings the line once more. */
  const play = () => {
    setStopped(false);
    const s = roundRef.current;
    if (s && s.waiting && !s.replaying && hasOpen(s, s.cur)) run(replay);
  };
  const replayLine = () => {
    setStopped(false);
    run(replay);
  };
  /** Paused it stays so: the other line only stands there, until Play. */
  const stepLine = (dir: -1 | 1) => {
    fx.clearAnswer();
    goOnAfterHold.current = false;
    run((s) => goToLine(s, dir, Date.now()));
  };

  // ---- the breakdown of an answered line, with the others answered beside it ----

  const past = pastLines(round);
  const openPast = () => {
    setPastAt(round.cur);
    setSheet('past');
  };
  const shownAt = past.includes(pastAt) ? past.indexOf(pastAt) : past.length - 1;
  const shown = sheet === 'past' && shownAt >= 0 ? past[shownAt] : -1;
  const shownLine = shown >= 0 ? song.lines[shown] : null;
  const english = shownLine ? (translation?.[shownLine.i] ?? null) : null;
  const shownEnglish = shownLine ? (displayed?.[shownLine.i] ?? null) : null;
  const phrase = shownLine ? phraseOf(shownLine.i) : undefined;
  const entry = phrase ? reviewAt(phrase.i, phrase.text) : undefined;
  const single = !!phrase && phrase.until === undefined;
  /** A line of a longer phrase: what is kept and asked about is the phrase, with its own English. */
  const within = phrase && !single ? (() => {
    const said = phraseTranslation(phrase, translation ?? undefined);
    const choice = entry?.decision && entry.decision.kind !== 'reset' ? entry.decision.text : null;
    return { text: phrase.text, english: said, ...teacherContext(entry), blocks: lineBreakdown(phrase.pieces, said), shown: choice ?? said };
  })() : undefined;
  const likeTarget = (li: number) => ({ songId: song.songId, text: song.lines[li].text, span: () => video.savedSpan(li) });
  // One heart for the foot and the sheet: the line the sheet shows, else the one being sung.
  const liking = shown >= 0 ? shown : round.cur;
  const target = liking >= 0 ? likeTarget(liking) : null;
  const like = useLineLike(target, showToast);
  const keepLine = useLineKeep(target, showToast);

  const openTiming = () => {
    setSheet('timing');
    video.listen();
  };

  const leave = () => {
    player.current?.pause();
    onExit();
  };

  // ---- rendering ----

  const running = round.phase === 'running' || round.phase === 'ready';
  const noGaps = round.total === 0;
  const asked = Object.values(round.lines);
  const answered = asked.reduce((n, l) => n + l.gaps.filter((g) => g.status !== null).length + (l.task && l.task.status !== null ? 1 : 0), 0);

  // Dark whatever the phone's appearance, its shared buttons, rows and stamp included.
  return (
    <AlwaysDark value>
    <View style={styles.root}>
      <StatusBar style="light" />
      <GapTopBar
        title={songTitleOnly(song.artist, song.title)}
        right={round.run.right}
        topInset={insets.top}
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
          // No video to pop over: Miss has a band of its own above the lyrics.
          <View style={styles.popBand} pointerEvents="none">
            {fx.pops.map((pop) => (
              <Pop key={pop.id} pop={pop} reduceMotion={reduceMotion} onDone={fx.dropPop} band />
            ))}
          </View>
        ) : null}
        {noGaps ? (
          <EmptyView text="No gaps in this song" />
        ) : running ? (
          <GapStage
            round={round}
            hasVideo={hasVideo}
            furigana={settings.furigana}
            sweep={hasVideo && !reduceMotion ? sweep.value : null}
            flash={fx.flash}
            shake={fx.shake}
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
            onReplay={replayLine}
            liked={like.liked}
            onLike={like.toggle}
            stopped={stopped}
            onPause={() => setStopped(true)}
            onPlay={play}
            onPrev={stepTarget(round, -1) === null ? null : () => stepLine(-1)}
            onForward={stepTarget(round, 1) === null ? null : () => stepLine(1)}
            onBreakdown={(stopped || !hasVideo) && past.includes(round.cur) ? openPast : null}
          />
        ) : (
          <GapEnd
            round={round}
            songId={song.songId}
            translation={displayed}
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
        {stopped && sheet === null && round.phase === 'ready' ? (
          <View style={styles.paused}>
            <Text style={styles.pausedLabel} accessibilityRole="header">
              Paused
            </Text>
            <FilledButton label="Resume" onPress={() => setStopped(false)} style={styles.resume} />
          </View>
        ) : null}
        <Text style={styles.sr} accessibilityLiveRegion="polite">
          {fx.announce}
        </Text>
      </View>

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
      {shownLine ? (
        <BreakdownSheet
          nav={{
            label: `${shownAt + 1} of ${past.length}`,
            onPrev: shownAt > 0 ? () => setPastAt(past[shownAt - 1]) : null,
            onNext: shownAt < past.length - 1 ? () => setPastAt(past[shownAt + 1]) : null,
          }}
          pieces={shownLine.pieces}
          text={shownLine.text}
          entry={single ? entry : undefined}
          translation={shownEnglish}
          glossFrom={english}
          machine={false}
          credit={null}
          explainEnglish={explainerEnglish(entry, english)}
          within={within}
          songName={songListName(song)}
          liked={like.liked}
          onLike={like.toggle}
          onExplained={keepLine}
          onGrammar={setGrammarId}
          onCopy={(text) => void copyText(text, showToast)}
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
          reduceMotion={reduceMotion}
          // inside the sheet, which is all VoiceOver reads while it is up: the toast's Undo stays in reach
          overlay={<Toast toast={toast} topInset={insets.top} reduceMotion={reduceMotion} />}
        />
      ) : (
        <Toast toast={toast} topInset={insets.top} reduceMotion={reduceMotion} />
      )}
      <GrammarSheet patternId={grammarId} onClose={() => setGrammarId(null)} onFullPage={(id) => router.push(routes.pattern(id))} />
    </View>
    </AlwaysDark>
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
    backgroundColor: R.border,
  },
  done: {
    height: 3,
    backgroundColor: R.indigo,
  },
  popBand: {
    height: 44,
    marginBottom: Spacing.xs,
  },
  paused: {
    ...(StyleSheet.absoluteFill as object),
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    backgroundColor: Scrim.glass,
  },
  pausedLabel: {
    ...TextStyles.title,
    color: R.text,
  },
  resume: {
    minWidth: 160,
  },
  sr: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
