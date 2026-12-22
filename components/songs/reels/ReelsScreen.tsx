import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  FlatList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SquishPressable, useReducedMotion } from '@/components/Motion';
import { YouTubePlayer, type PlayerState, type YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { getReelsFurigana, getReelsTranslation, getSongSaveTo, setReelsFurigana, setReelsTranslation, setSongSaveTo } from '@/services/db/deviceState';
import { getCustomList } from '@/services/db/queries';
import { addMyWords, myWordIdsAmong, removeMyWord } from '@/services/db/myWords';
import { getGrammarSettings } from '@/services/db/grammarSettings';
import { loadReelSong, type ReelSong } from '@/services/db/songImport';
import {
  bumpMeet,
  getGroupSeen,
  getMeets,
  getRecentKeys,
  getWordQuiz,
  listSongs,
  markGroupsSeen,
  recordWordQuiz,
  saveSongWord,
  type SaveDestination,
  setRecentKeys,
  setSongOffset,
  undoSongWord,
  type SongWordReceipt,
} from '@/services/db/songs';
import { getSongTranslation, type SongTranslation } from '@/services/db/songTranslations';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import { bumpMeets, knowledgeOf, meetIds, poolWords, type FeedCard, type WordKnowledge } from '@/utils/reelsFeed';
import {
  classifyTap,
  effectiveOffsetMs,
  endTimerDelay,
  IDLE_PLAY,
  lyricSpan,
  nudgeOffsetMs,
  offsetForLineNow,
  pieceChars,
  playStep,
  posterGone,
  reelClip,
  sweepFractionAt,
  sweepNeedsSync,
  timingUnsure,
  UNDO_MS,
  type PlayState,
  type PlayStep,
  type ReelClip,
  type SweepAnchor,
  type TapRecord,
} from '@/utils/reelsPlay';
import { answerQuiz, FRESH_UI, lineCardOf, quizMeets, type CardUi } from '@/utils/reelsQuiz';
import {
  lastKeysOf,
  markReviewed,
  markShown,
  moreCards,
  needsMore,
  recordQuizResult,
  replaceHearing,
  scheduleReturn,
  startSession,
  withCardAt,
  type FeedSession,
} from '@/utils/reelsSession';
import { wordEnding } from '@/utils/songEndings';
import { startLineAt, startLineByIndex, startSessionOn } from '@/utils/reelsStart';
import { coverFrame, lyricFontSize, newWordIds, songTitleOnly, type Rect } from '@/utils/reelsView';
import { wordRows, type WordRow } from '@/utils/reelsWords';
import { speakJapanese, speakableReading, stopSpeaking } from '@/utils/speech';

import { FlyingWord, type Flight } from './FlyingWord';
import { GearMenu } from './GearMenu';
import { type WordTap } from './LyricLine';
import { R } from './palette';
import { Rail, type PressableNode } from './Rail';
import { ReelCard, type CardSong, type TranslationCredit } from './ReelCard';
import { SaveToSheet } from './SaveToSheet';
import { TimingSheet } from './TimingSheet';
import { Toast, type ToastData } from './Toast';
import { WordBubble } from './WordBubble';
import { WordsSheet } from './WordsSheet';

// ---- loading ----

interface Boot {
  songs: ReelSong[];
  knowledge: Map<number, WordKnowledge>;
  meets: Map<number, number>;
  /** Which of the learning words are in My words (the Words sheet lists those). */
  mine: Set<number>;
  furigana: boolean;
  session: FeedSession;
  /** Each song's line translation (by the song's slug); songs without one are left out. */
  translations: ReadonlyMap<string, SongTranslation>;
  /** The rail's EN switch as the learner left it. */
  showTranslation: boolean;
  /** The lesson of the learner's course (Lessons): grammar past it is new. */
  lesson: number | null;
  /** Where Save puts a word, and its name (null for the song's list). */
  saveTo: Destination;
}

interface Destination {
  to: SaveDestination;
  name: string | null;
}

const SONG_LIST: Destination = { to: 'song', name: null };

/** The remembered destination; a list deleted since is the song's list again. */
async function loadDestination(): Promise<Destination> {
  const to = await getSongSaveTo();
  if (to === 'mine') return { to, name: 'My words' };
  if (typeof to !== 'number') return SONG_LIST;
  const list = await getCustomList(to);
  return list ? { to, name: list.name } : SONG_LIST;
}

const SOURCE_LABEL = { lyricstranslate: 'LyricsTranslate', ccl: 'Color Coded Lyrics', paste: 'pasted', machine: 'Apple (machine)' } as const;

/** The credit shown with a translation: "Translation: LyricsTranslate", a link when the page is known. */
const creditOf = (t: SongTranslation): TranslationCredit => ({ label: `Translation: ${SOURCE_LABEL[t.source]}`, url: t.url });

/** The translations of the songs, one query each; a failure to read one only leaves that song without. */
async function loadTranslations(songs: readonly ReelSong[]): Promise<Map<string, SongTranslation>> {
  const found = await Promise.all(songs.map((s) => getSongTranslation(s.songId).catch(() => null)));
  const map = new Map<string, SongTranslation>();
  songs.forEach((s, n) => {
    const t = found[n];
    if (t && Object.keys(t.lines).length > 0) map.set(s.slug, t);
  });
  return map;
}

type Loaded = { status: 'loading' } | { status: 'empty'; hasSongs: boolean } | { status: 'ready'; boot: Boot };

function wordIdsOf(songs: readonly ReelSong[]): number[] {
  const ids = new Set<number>();
  for (const song of songs) {
    for (const line of song.lines) {
      for (const piece of line.pieces) if (piece.wordId != null) ids.add(piece.wordId);
    }
  }
  return [...ids];
}

const learningIds = (knowledge: ReadonlyMap<number, WordKnowledge>): number[] => [...knowledge].filter(([, k]) => k === 'learning').map(([id]) => id);
/** The songs whose clips can play (a video and timed lyrics): only they get hearing quizzes. */
const videoSlugs = (songs: readonly ReelSong[]): string[] => songs.filter((s) => s.videoId && s.synced).map((s) => s.slug);

/** The songs (one, or all of them mixed), what the learner knows of their words, and the first cards. */
async function loadBoot(songId: number | undefined, at?: number, line?: number): Promise<Loaded> {
  let songs: ReelSong[];
  if (songId !== undefined) {
    const one = await loadReelSong(songId);
    songs = one ? [one] : [];
  } else {
    const all = await listSongs();
    songs = (await Promise.all(all.map((s) => loadReelSong(s.id)))).filter((s): s is ReelSong => s !== null);
  }
  if (songs.length === 0) return { status: 'empty', hasSongs: false };
  const [knowledge, furigana, translations, showTranslation, lesson, saveTo] = await Promise.all([
    getWordKnowledge(wordIdsOf(songs)),
    getReelsFurigana(),
    loadTranslations(songs),
    getReelsTranslation().catch(() => true),
    getGrammarSettings().then(
      (s) => s.lesson,
      () => null,
    ),
    loadDestination().catch(() => SONG_LIST),
  ]);
  const [meets, mine] = await Promise.all([getMeets(learningIds(knowledge)), myWordIdsAmong(learningIds(knowledge))]);
  // What the earlier sessions remember (docs/songs.md 13.1); a failure to read it never blocks the reels.
  const [lastKeys, groupSeen, wordQuiz] = await Promise.all([
    getRecentKeys().catch(() => [] as string[]),
    getGroupSeen().catch(() => new Map<string, number>()),
    getWordQuiz().catch(() => new Map<number, { result: 'right' | 'wrong'; at: number }>()),
  ]);
  let session = startSession(songs, { knowledge, video: videoSlugs(songs), savedFrom: {}, lastKeys, groupSeen, wordQuiz }, Date.now());
  // Opened from a saved line (the Lyric of the day): start on that line.
  const only = songId !== undefined && (at !== undefined || line !== undefined) ? songs[0] : undefined;
  // The line number first (the saved time needs an offset that may only be known once the video plays), then the time.
  const start = !only ? null : ((line !== undefined ? startLineByIndex(only.lines, line) : null) ?? (at !== undefined ? startLineAt(only.lines, at, only.videoId ? (only.offsetMs ?? 0) : null) : null));
  if (only && start) session = startSessionOn(session, only.slug, start);
  if (session.cards.length === 0) return { status: 'empty', hasSongs: true };
  return { status: 'ready', boot: { songs, knowledge, meets, mine, furigana, session, translations, showTranslation, lesson, saveTo } };
}

// ---- the screen ----

export interface ReelsScreenProps {
  /** One song's reels; all the songs mixed when omitted. */
  songId?: number;
  /** With `songId`: the time kept with a saved line (`utils/reelsStart.ts`); the reels start on that line. */
  at?: number;
  /** With `songId`: the song line (`SongLine.i`) to start on; tried before `at`. */
  line?: number;
  /** False while another screen is over this one: the video pauses. */
  focused: boolean;
  /** Back to Songs. */
  onBack: () => void;
}

/** Lyric reels (docs/songs.md 11): swipe up for the next line of your songs over their video; tap a word, save it. */
export function ReelsScreen({ songId, at, line, focused, onBack }: ReelsScreenProps) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    loadBoot(songId, at, line)
      .then((result) => {
        if (alive) setLoaded(result);
      })
      .catch(() => {
        if (alive) setLoaded({ status: 'empty', hasSongs: false });
      });
    return () => {
      alive = false;
    };
  }, [songId, at, line]);

  if (loaded.status === 'ready') return <ReelsPlayer boot={loaded.boot} focused={focused} onBack={onBack} />;
  return (
    <View style={styles.center}>
      <StatusBar style="light" />
      {loaded.status === 'loading' ? (
        <ActivityIndicator color={R.textSecondary} accessibilityLabel="Loading" />
      ) : (
        <>
          <Text style={styles.emptyText}>{loaded.hasSongs ? 'No lines to show' : 'No songs yet'}</Text>
          <SquishPressable onPress={onBack} accessibilityRole="button" style={styles.emptyButton}>
            <Text style={styles.emptyButtonLabel}>Back to Songs</Text>
          </SquishPressable>
        </>
      )}
    </View>
  );
}

// ---- the player ----

interface BubbleState {
  index: number;
  pieceIndex: number;
  anchor: Rect;
}

/** What one card remembers while it is in the list (kept by the card itself, so cards put in the list do not shift it). */
interface CardMemory {
  /** Words saved on this very card: this card is not "met again" for them. */
  savedHere: Set<number>;
  /** Words that already got their pip from this card. */
  met: Set<number>;
}

interface PlayerProps {
  boot: Boot;
  focused: boolean;
  onBack: () => void;
}

const ID_NONE = -1;
/** A clip that has not started playing after this long waits for a tap. */
const NEEDS_TAP_MS = 3200;

/** What the screen does, read through a ref so every handler sees the latest state. */
interface Actions {
  clipEnded: () => Promise<void>;
  choose: (index: number) => void;
  onWordPress: (tap: WordTap) => void;
  onBackgroundPress: () => void;
  next: () => void;
  previous: () => void;
  saveAll: () => void;
  toggleExplain: () => void;
  replay: () => void;
}

function ReelsPlayer({ boot, focused, onBack }: PlayerProps) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ width: window.width, height: window.height });
  const { songs } = boot;
  const songBySlug = useMemo(() => new Map(songs.map((s) => [s.slug, s])), [songs]);
  const cardSongs = useMemo(() => {
    const map = new Map<string, CardSong>();
    for (const s of songs) map.set(s.slug, { slug: s.slug, artist: s.artist, title: s.title, videoId: s.videoId });
    return map;
  }, [songs]);
  const initialVideoId = useMemo(() => songs.find((s) => s.videoId)?.videoId ?? null, [songs]);
  const fontSize = lyricFontSize(box.width);

  // What the screen shows
  const [cards, setCards] = useState<FeedCard[]>(boot.session.cards);
  const [index, setIndex] = useState(0);
  const [knowledge, setKnowledge] = useState(boot.knowledge);
  const [meets, setMeets] = useState(boot.meets);
  const [mine, setMine] = useState(boot.mine);
  const [ui, setUi] = useState<ReadonlyMap<FeedCard, CardUi>>(() => new Map());
  const [pulse, setPulse] = useState<ReadonlySet<number>>(() => new Set());
  const [furigana, setFurigana] = useState(boot.furigana);
  const [explain, setExplain] = useState(false);
  const [showEn, setShowEn] = useState(boot.showTranslation);
  const credits = useMemo(() => new Map([...boot.translations].map(([slug, t]) => [slug, creditOf(t)])), [boot.translations]);
  const [muted, setMuted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [bubble, setBubble] = useState<BubbleState | null>(null);
  const [destination, setDestination] = useState<Destination>(() => boot.saveTo);
  const [sheet, setSheet] = useState<'words' | 'timing' | 'saveTo' | null>(null);
  const [gear, setGear] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [wordsBump, setWordsBump] = useState(0);
  const [savedAll, setSavedAll] = useState<ReadonlyMap<FeedCard, SongWordReceipt[]>>(() => new Map());
  const [offsets, setOffsets] = useState<Record<number, number | null>>(() => Object.fromEntries(songs.map((s) => [s.songId, s.offsetMs])));
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [savedFromView, setSavedFromView] = useState<Record<number, string>>({});

  // The same, for code that runs after an await or a timer
  const live = useRef({ cards, index, knowledge, meets, mine, ui, offsets, durations, userPaused, bubble, furigana });
  useEffect(() => {
    live.current = { cards, index, knowledge, meets, mine, ui, offsets, durations, userPaused, bubble, furigana };
  });
  const session = useRef(boot.session);
  const savedFrom = useRef<Record<number, string>>({});
  const memory = useRef(new WeakMap<FeedCard, CardMemory>());
  /** The furthest card reached: the groups up to it are what the next session keeps away from its start. */
  const reached = useRef(0);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingJump = useRef<number | null>(null);
  const player = useRef<YouTubePlayerHandle>(null);
  const loadedVideo = useRef<string | null>(initialVideoId);
  const failedVideos = useRef(new Set<string>());
  const videoNote = useRef(false);
  const play = useRef<PlayState>(IDLE_PLAY);
  const clip = useRef<ReelClip | null>(null);
  const lastVideoMs = useRef(0);
  const lastTap = useRef<TapRecord | null>(null);
  const tapToken = useRef(0);
  const started = useRef(false);
  const playToken = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(new Set<number>());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastId = useRef(0);
  const flightId = useRef(0);
  const sweepAnchor = useRef<SweepAnchor | null>(null);
  const [sweep] = useState(() => new Animated.Value(1));
  const list = useRef<FlatList<FeedCard>>(null);
  const wordsButton = useRef<PressableNode>(null);
  const alive = useRef(true);
  const actions = useRef<Actions | null>(null);

  // ---- small helpers ----

  const memoryOf = (card: FeedCard): CardMemory => {
    let m = memory.current.get(card);
    if (!m) {
      m = { savedHere: new Set(), met: new Set() };
      memory.current.set(card, m);
    }
    return m;
  };
  const songOf = (i: number): ReelSong | null => {
    const card = live.current.cards[i];
    return card ? (songBySlug.get(card.slug) ?? null) : null;
  };
  const offsetOf = (song: ReelSong): number =>
    effectiveOffsetMs(live.current.offsets[song.songId], song.videoId ? live.current.durations[song.videoId] : null, song.durationSec);
  const unsureOf = (song: ReelSong): boolean =>
    timingUnsure(live.current.offsets[song.songId], song.videoId ? live.current.durations[song.videoId] : null, song.durationSec);
  /** The songs new cards may ask by ear. */
  const hearingSlugs = (): string[] => videoSlugs(songs).filter((slug) => !unsureOf(songBySlug.get(slug) as ReelSong));
  const clipOf = (i: number): ReelClip | null => {
    const card = live.current.cards[i];
    const song = songOf(i);
    if (!card || !song || !song.videoId) return null;
    const sec = live.current.durations[song.videoId];
    return reelClip(song.lines, card.line.i, offsetOf(song), pieceChars(card.line.pieces), sec ? sec * 1000 : null);
  };

  const showToast = (text: string, undo?: () => void, tone?: 'amber') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastId.current += 1;
    const id = toastId.current;
    setToast({ id, text, undo, tone });
    toastTimer.current = setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), undo ? UNDO_MS : 3000);
  };

  const stopSweep = (full: boolean) => {
    sweep.stopAnimation();
    sweepAnchor.current = null;
    if (full) sweep.setValue(1);
  };

  const clearEndTimer = () => {
    if (endTimer.current) clearTimeout(endTimer.current);
    endTimer.current = null;
  };

  const apply = (step: PlayStep) => {
    play.current = step.state;
    const gone = posterGone(step.state);
    setRevealed((was) => (was === gone ? was : gone));
    if (step.state.phase !== 'playing') clearEndTimer();
    if (step.pause) player.current?.pause();
    if (step.state.phase === 'ended') stopSweep(true);
    if (step.meet) void actions.current?.clipEnded();
  };

  /**
   * The clip ends right at its end: a timer from the last report to the clip end pauses the video (the player reports
   * only every 250 ms, so waiting for a report ran up to that far past it). The check in `onTime` stays as the backstop.
   */
  const scheduleEnd = (videoMs: number) => {
    clearEndTimer();
    const c = clip.current;
    if (!c || !alive.current || play.current.phase !== 'playing' || live.current.userPaused) return;
    const delay = endTimerDelay(videoMs, c);
    if (delay === null) return;
    const token = playToken.current;
    endTimer.current = setTimeout(() => {
      endTimer.current = null;
      const now = clip.current;
      if (!alive.current || token !== playToken.current || !now) return;
      apply(playStep(play.current, { type: 'time', ms: now.endMs, now: Date.now(), clip: now }));
    }, delay);
  };

  /** Seek to the card's clip and play it (a new video is loaded when the card is from another song). */
  const startPlay = (i: number, fresh: boolean) => {
    const song = songOf(i);
    stopSweep(true);
    clearEndTimer();
    playToken.current += 1;
    clip.current = clipOf(i);
    const handle = player.current;
    if (!song || !handle) {
      apply({ state: IDLE_PLAY, pause: false, meet: false });
      return;
    }
    const c = clip.current;
    if (!song.videoId || !c || failedVideos.current.has(song.videoId)) {
      handle.pause();
      apply({ state: IDLE_PLAY, pause: false, meet: false });
      return;
    }
    apply(playStep(play.current, { type: 'start', now: Date.now(), fresh }));
    if (loadedVideo.current !== song.videoId) {
      handle.load(song.videoId, c.startMs / 1000);
      loadedVideo.current = song.videoId;
    } else {
      handle.seek(c.startMs / 1000);
      handle.play();
    }
    if (!reduced) sweep.setValue(0); // the line waits dim until it is sung
    // The phone may hold the video back until it is touched: the line must not stay dim, and a tap plays it.
    playToken.current += 1;
    const token = playToken.current;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => {
      if (!alive.current || token !== playToken.current || play.current.phase !== 'seeking') return;
      stopSweep(true);
      showToast('Tap the card to play');
    }, NEEDS_TAP_MS);
  };

  const pauseNow = () => {
    playToken.current += 1;
    clearEndTimer();
    player.current?.pause();
    setUserPaused(true);
    sweep.stopAnimation();
    sweepAnchor.current = null;
  };

  const closeBubble = () => {
    tapToken.current += 1;
    if (live.current.bubble) setBubble(null);
  };

  const refreshKnowledge = async (): Promise<Map<number, WordKnowledge>> => {
    const next = await getWordKnowledge(wordIdsOf(songs));
    if (!alive.current) return next;
    live.current.knowledge = next;
    setKnowledge(next);
    const ids = learningIds(next);
    const [m, theirs] = await Promise.all([getMeets(ids), myWordIdsAmong(ids)]);
    if (alive.current) {
      live.current.meets = m;
      setMeets(m);
      live.current.mine = theirs;
      setMine(theirs);
    }
    return next;
  };

  const appendMore = () => {
    const next = moreCards(session.current, { knowledge: live.current.knowledge, video: videoSlugs(songs), hearing: hearingSlugs(), savedFrom: savedFrom.current });
    if (next.cards.length === session.current.cards.length) return;
    session.current = next;
    live.current.cards = next.cards;
    setCards(next.cards);
  };

  /** Hearing questions not answered yet, from card `from` on, of songs whose timing is unsure are asked another way. */
  const dropUnsureHearing = (from: number) => {
    const unsure = new Set(songs.filter(unsureOf).map((s) => s.slug));
    const next = replaceHearing(session.current, from, unsure, (card) => live.current.ui.has(card), Math.random);
    if (next === session.current) return;
    session.current = next;
    live.current.cards = next.cards;
    setCards(next.cards);
  };

  /** A card put into the list (a word's line from the Words sheet): the feed goes on from where it was. */
  const insertCardAt = (at: number, card: FeedCard) => {
    session.current = withCardAt(session.current, at, card);
    live.current.cards = session.current.cards;
    setCards(session.current.cards);
  };

  const setCardUi = (card: FeedCard, next: CardUi) => {
    const map = new Map(live.current.ui);
    map.set(card, next);
    live.current.ui = map;
    setUi(map);
  };

  const pulseWords = (ids: readonly number[]) => {
    setPulse(new Set(ids));
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setPulse(new Set()), 1400);
  };

  /**
   * A pip for each word (the card gives at most one per word: `mem.met`), a pulse when a word's three are full. The
   * counts are kept in the app's own table; what is shown moves at once.
   */
  const award = async (ids: readonly number[], mem: CardMemory) => {
    if (ids.length === 0) return;
    for (const id of ids) mem.met.add(id);
    const { meets: next, bumped, full } = bumpMeets(Object.fromEntries(live.current.meets), ids);
    if (bumped.length > 0) {
      const map = new Map<number, number>(Object.entries(next).map(([id, n]) => [Number(id), n]));
      live.current.meets = map;
      setMeets(map);
    }
    if (full.length > 0 && !reduced) pulseWords(full);
    for (const id of ids) await bumpMeet(id).catch(() => undefined);
  };

  const settle = (i: number) => {
    if (i < 0 || i >= live.current.cards.length) return;
    if (started.current && i === live.current.index) return;
    started.current = true;
    live.current.index = i;
    reached.current = Math.max(reached.current, i);
    const shown = live.current.cards[i];
    const at = Date.now();
    session.current = markShown(session.current, [shown.key], at);
    void markGroupsSeen([shown.key], at).catch(() => undefined);
    setIndex(i);
    closeBubble();
    setUserPaused(false);
    startPlay(i, true);
    if (needsMore(i, live.current.cards.length)) appendMore();
  };

  const measure = (tap: WordTap): Promise<Rect> =>
    new Promise((resolve) => {
      const fallback: Rect = { x: tap.pageX - 24, y: tap.pageY - 24, width: 48, height: 48 };
      const node = tap.node;
      if (!node || typeof node.measureInWindow !== 'function') {
        resolve(fallback);
        return;
      }
      const timer = setTimeout(() => resolve(fallback), 200);
      node.measureInWindow((x, y, width, height) => {
        clearTimeout(timer);
        resolve(width > 0 || height > 0 ? { x, y, width, height } : fallback);
      });
    });

  const measureWordsButton = (): Promise<{ x: number; y: number }> =>
    new Promise((resolve) => {
      const fallback = { x: box.width - 34, y: box.height - insets.bottom - 200 };
      const node = wordsButton.current as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
      if (!node || typeof node.measureInWindow !== 'function') {
        resolve(fallback);
        return;
      }
      const timer = setTimeout(() => resolve(fallback), 200);
      node.measureInWindow((x, y, width, height) => {
        clearTimeout(timer);
        resolve(width > 0 ? { x: x + width / 2, y: y + height / 2 } : fallback);
      });
    });

  // ---- saving ----

  /** The clip's times as they are kept with the word: the video's for a song with a video, else the lyric's. */
  const savedSpan = (i: number): { startMs: number; endMs: number } => {
    const card = live.current.cards[i];
    const song = songOf(i);
    const c = clipOf(i);
    if (c) return { startMs: Math.round(c.startMs), endMs: Math.round(c.endMs) };
    const span = song && card ? lyricSpan(song.lines, card.line.i) : null;
    return span ? { startMs: Math.round(span.startMs), endMs: Math.round(span.endMs) } : { startMs: 0, endMs: 0 };
  };

  const saveOnCard = async (wordIds: readonly number[]): Promise<SongWordReceipt[]> => {
    const i = live.current.index;
    const card = live.current.cards[i];
    const song = songOf(i);
    if (!card || !song) return [];
    const span = savedSpan(i);
    const receipts: SongWordReceipt[] = [];
    for (const wordId of wordIds) {
      if (saving.current.has(wordId)) continue;
      saving.current.add(wordId);
      try {
        receipts.push(await saveSongWord({ songId: song.songId, wordId, lineText: card.line.text, startMs: span.startMs, endMs: span.endMs, to: destination.to }));
        savedFrom.current[wordId] = card.key;
        setSavedFromView({ ...savedFrom.current });
        memoryOf(card).savedHere.add(wordId);
      } catch {
        showToast('Could not save');
      } finally {
        saving.current.delete(wordId);
      }
    }
    if (receipts.length > 0) await refreshKnowledge();
    return receipts;
  };

  const takeBack = async (receipts: readonly SongWordReceipt[]) => {
    for (const receipt of [...receipts].reverse()) await undoSongWord(receipt).catch(() => undefined);
    await refreshKnowledge();
  };

  // ---- what the screen does (read through `actions`, so every handler sees the latest state) ----

  const goTo = (i: number) => {
    if (i < 0) return;
    if (i >= live.current.cards.length) appendMore();
    if (i >= live.current.cards.length) return;
    list.current?.scrollToIndex({ index: i, animated: !reduced });
    settle(i);
  };

  const replay = () => {
    closeBubble();
    const i = live.current.index;
    const card = live.current.cards[i];
    const song = songOf(i);
    if (!card || !song) return;
    if (song.videoId && clipOf(i) && !failedVideos.current.has(song.videoId)) {
      setUserPaused(false);
      startPlay(i, false);
    } else {
      void speakJapanese(speakableReading(card.line.text));
    }
  };

  const hearWord = (pieceIndex: number) => {
    const i = live.current.index;
    const card = live.current.cards[i];
    const song = songOf(i);
    const piece = card?.line.pieces[pieceIndex];
    if (!card || !song || !piece) return;
    if (song.videoId && clipOf(i) && !failedVideos.current.has(song.videoId)) {
      setUserPaused(false);
      startPlay(i, false);
    } else {
      void speakJapanese(speakableReading(piece.reading ?? piece.surface));
    }
  };

  const flyWord = async (text: string, anchor: Rect) => {
    if (reduced) return;
    const to = await measureWordsButton();
    flightId.current += 1;
    const flight: Flight = { id: flightId.current, text, from: { x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height / 2 }, to };
    setFlights((f) => [...f, flight]);
  };

  const saveWithToast = async (wordIds: readonly number[], label: string) => {
    const receipts = await saveOnCard(wordIds);
    if (receipts.length === 0) return;
    void AccessibilityInfo.announceForAccessibility(receipts.length === 1 ? 'Word saved' : `${receipts.length} words saved`);
    showToast(label, () => {
      setToast(null);
      void takeBack(receipts).then(() => showToast('Taken back'));
    });
    return receipts;
  };

  const nextActions: Actions = {
    clipEnded: async () => {
      const card = live.current.cards[live.current.index];
      if (!card) return;
      const mem = memoryOf(card);
      await award(meetIds(card, live.current.knowledge, { kind: 'play', skip: mem.savedHere, done: mem.met }), mem);
    },
    choose: (index) => {
      const i = live.current.index;
      const card = live.current.cards[i];
      if (!card || card.type === 'line') return;
      const result = answerQuiz(card, live.current.ui.get(card) ?? FRESH_UI, index);
      if (!result) return;
      setCardUi(card, result.ui);
      const wordId = card.answerPiece.wordId;
      if (result.first) {
        // The first answer decides (a right second try still counts as a miss): remember it, and bring a miss back soon.
        const at = Date.now();
        if (wordId != null) {
          void recordWordQuiz(wordId, result.right, at).catch(() => undefined);
          session.current = recordQuizResult(session.current, wordId, result.right, at);
          if (card.type === 'remember') session.current = markReviewed(session.current, wordId, at);
        }
        if (!result.right) {
          session.current = scheduleReturn(session.current, i, card, Math.random);
          live.current.cards = session.current.cards;
          setCards(session.current.cards);
          dropUnsureHearing(i + 1); // the copy of a card passed before the video's length was known
        }
      }
      if (result.right) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        void AccessibilityInfo.announceForAccessibility('Right');
        if (result.first) {
          const mem = memoryOf(card);
          void award(quizMeets(card, result.ui, live.current.knowledge, { skip: mem.savedHere, done: mem.met }), mem);
        }
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
        void AccessibilityInfo.announceForAccessibility('Not that one');
        // the clip once more: the right word lights up as it is sung
        if (card.kind === 'hear') replay();
      }
    },
    onWordPress: (tap) => {
      const i = live.current.index;
      const piece = live.current.cards[i]?.line.pieces[tap.index];
      if (!piece || piece.wordId == null) return;
      const wordId = piece.wordId;
      const record: TapRecord = { card: i, piece: tap.index, at: Date.now() };
      const kind = classifyTap(lastTap.current, record);
      lastTap.current = kind === 'double' ? null : record;
      tapToken.current += 1;
      const token = tapToken.current;
      void (async () => {
        const anchor = await measure(tap);
        if (token !== tapToken.current) return; // a later tap took over
        const k = knowledgeOf(live.current.knowledge, wordId);
        if (kind === 'double' && k === 'new') {
          setBubble(null);
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
          void flyWord(piece.surface, anchor);
          await saveWithToast([wordId], 'Saved');
          return;
        }
        const open = live.current.bubble;
        if (open && open.index === i && open.pieceIndex === tap.index) setBubble(null);
        else setBubble({ index: i, pieceIndex: tap.index, anchor });
      })();
    },
    onBackgroundPress: () => {
      if (live.current.bubble) {
        closeBubble();
        return;
      }
      if (gear) {
        setGear(false);
        return;
      }
      const i = live.current.index;
      const song = songOf(i);
      if (!song?.videoId || !clipOf(i) || failedVideos.current.has(song.videoId)) {
        // no video, or one that cannot play: a tap reads the line aloud
        const card = live.current.cards[i];
        if (card && (card.type === 'line' || live.current.ui.get(card)?.open)) void speakJapanese(speakableReading(card.line.text));
        return;
      }
      const phase = play.current.phase;
      if (phase === 'ended' || phase === 'idle' || (phase === 'seeking' && !play.current.playerPlaying)) {
        replay();
      } else if (live.current.userPaused) {
        player.current?.play();
        setUserPaused(false);
      } else if (phase === 'playing' && !play.current.showing) {
        player.current?.play(); // it stopped by itself (the poster is over it): a tap goes on
      } else {
        pauseNow();
      }
    },
    next: () => goTo(live.current.index + 1),
    previous: () => goTo(live.current.index - 1),
    saveAll: () => {
      const i = live.current.index;
      const card = live.current.cards[i];
      if (!card || (card.type !== 'line' && !live.current.ui.get(card)?.open)) return;
      closeBubble();
      const prior = savedAll.get(card);
      if (prior && prior.every((r) => knowledgeOf(live.current.knowledge, r.wordId) === 'learning')) {
        setSavedAll((s) => {
          const map = new Map(s);
          map.delete(card);
          return map;
        });
        void takeBack(prior).then(() => showToast('Taken back'));
        return;
      }
      const ids = newWordIds(card.line, live.current.knowledge);
      if (ids.length === 0) return;
      void (async () => {
        const receipts = await saveWithToast(ids, ids.length === 1 ? 'Saved 1 word' : `Saved ${ids.length} words`);
        if (receipts && receipts.length > 0) setSavedAll((s) => new Map(s).set(card, receipts));
      })();
    },
    toggleExplain: () => {
      closeBubble();
      setExplain((on) => !on);
    },
    replay,
  };
  useEffect(() => {
    actions.current = nextActions;
  });

  // The handlers the cards get never change, so the cards are not drawn again for nothing.
  const [stable] = useState(() => ({
    onWordPress: (tap: WordTap) => actions.current?.onWordPress(tap),
    onBackgroundPress: () => actions.current?.onBackgroundPress(),
    onNext: () => actions.current?.next(),
    onPrevious: () => actions.current?.previous(),
    onSaveAll: () => actions.current?.saveAll(),
    onExplain: () => actions.current?.toggleExplain(),
    onChoose: (index: number) => actions.current?.choose(index),
  }));

  // ---- the player's reports ----

  const onTime = (ms: number) => {
    lastVideoMs.current = ms;
    const c = clip.current;
    apply(playStep(play.current, { type: 'time', ms, now: Date.now(), clip: c }));
    scheduleEnd(ms);
    if (!c || reduced || play.current.phase !== 'playing' || live.current.userPaused) return;
    const fraction = sweepFractionAt(ms, c);
    const now = Date.now();
    if (fraction >= 1) {
      stopSweep(true);
      return;
    }
    if (!sweepNeedsSync(sweepAnchor.current, fraction, now, c.sweepMs)) return;
    sweepAnchor.current = { fraction, at: now };
    sweep.stopAnimation();
    sweep.setValue(fraction);
    Animated.timing(sweep, { toValue: 1, duration: Math.max(1, (1 - fraction) * c.sweepMs), easing: Easing.linear, useNativeDriver: true }).start();
  };
  const onState = (state: PlayerState) => apply(playStep(play.current, { type: 'state', state }));
  const onPlayerError = (code: number) => {
    const id = loadedVideo.current;
    if (id) {
      failedVideos.current.add(id);
      setFailed([...failedVideos.current]);
    }
    clip.current = null;
    apply({ state: IDLE_PLAY, pause: false, meet: false });
    stopSweep(true);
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
    setDurations((d) => (d[id] === sec ? d : { ...d, [id]: sec }));
    live.current.durations = { ...live.current.durations, [id]: sec };
    dropUnsureHearing(live.current.index);
    // The first time a video is known longer than the song by its intro: the lyrics are shifted by that (not stored).
    const song = songs.find((x) => x.videoId === id && live.current.offsets[x.songId] == null);
    if (!song) return;
    const auto = effectiveOffsetMs(null, sec, song.durationSec);
    if (auto === 0) return;
    showToast(`Timing adjusted +${(auto / 1000).toFixed(1)} s. Fix it in Timing`);
    if (songOf(live.current.index)?.slug === song.slug) startPlay(live.current.index, false);
  };

  // ---- timing ----

  const setOffset = async (song: ReelSong, ms: number) => {
    live.current.offsets = { ...live.current.offsets, [song.songId]: ms };
    setOffsets(live.current.offsets);
    await setSongOffset(song.songId, ms).catch(() => undefined);
    startPlay(live.current.index, false);
  };
  const nudge = (deltaMs: number) => {
    const song = songOf(live.current.index);
    if (song) void setOffset(song, nudgeOffsetMs(offsetOf(song), deltaMs));
  };
  /** "Timing is right": the offset in use is stored as it is, so it counts as the learner's. */
  const confirmTiming = () => {
    const song = songOf(live.current.index);
    if (!song) return;
    setSheet(null);
    void setOffset(song, offsetOf(song));
  };
  const lineNow = () => {
    const i = live.current.index;
    const card = live.current.cards[i];
    const song = songOf(i);
    if (!card || !song || card.line.tMs == null) return;
    void setOffset(song, offsetForLineNow(lastVideoMs.current, card.line.tMs));
  };

  // ---- the Words sheet ----

  /** The word's line becomes the next card, and plays. */
  const playRow = (row: WordRow) => {
    setSheet(null);
    const at = live.current.index + 1;
    insertCardAt(at, lineCardOf(row.entry));
    pendingJump.current = at;
  };
  // The list has the new card now: go to it (a scroll before that would point past the end).
  useEffect(() => {
    const at = pendingJump.current;
    if (at === null) return;
    pendingJump.current = null;
    goTo(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  /** Takes the word out of My words; Undo puts it back. */
  const removeRow = async (row: WordRow) => {
    try {
      await removeMyWord(row.wordId);
    } catch {
      showToast('Could not remove');
      return;
    }
    await refreshKnowledge();
    showToast('Removed', () => {
      setToast(null);
      void addMyWords([row.wordId])
        .then(() => refreshKnowledge())
        .then(() => showToast('Taken back'))
        .catch(() => showToast('Could not save'));
    });
  };

  // ---- lifecycle ----

  /** The session's end (leaving, another screen over it, the app in the background): what it showed stays away next time. */
  const saveRecent = () => {
    const { cards: all } = live.current;
    if (all.length === 0 || !started.current) return;
    void setRecentKeys(lastKeysOf(all, reached.current)).catch(() => undefined);
  };

  // The first card starts once the list is on screen.
  useEffect(() => {
    settle(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving the screen, another screen over it, or the app going to the background pauses the video.
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (!focused) setUserPaused(true);
  }
  useEffect(() => {
    if (focused) return;
    saveRecent();
    player.current?.pause();
    if (endTimer.current) clearTimeout(endTimer.current);
    sweep.stopAnimation();
  }, [focused, sweep]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        pauseNow();
        saveRecent();
      }
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    alive.current = true;
    const handle = player;
    return () => {
      alive.current = false;
      saveRecent();
      handle.current?.pause();
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (tapTimer.current) clearTimeout(tapTimer.current);
      if (endTimer.current) clearTimeout(endTimer.current);
      if (pulseTimer.current) clearTimeout(pulseTimer.current);
      sweep.stopAnimation();
      void stopSpeaking();
    };
  }, [sweep]);
  useEffect(() => {
    if (reduced) stopSweep(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  // ---- rendering ----

  const pool = useMemo(() => poolWords(songs, knowledge, savedFromView), [songs, knowledge, savedFromView]);
  const songTitles = useMemo(() => Object.fromEntries(songs.map((s) => [s.slug, songTitleOnly(s.artist, s.title)])), [songs]);
  // The Words sheet and the rail's badge are one list: My words that occur in the songs.
  const rows = useMemo(() => wordRows(pool, mine, songTitles, meets), [pool, mine, songTitles, meets]);
  const current = cards[index];
  const currentSong = current ? songBySlug.get(current.slug) : undefined;
  const currentOpen = !!current && (current.type === 'line' || !!ui.get(current)?.open);
  const currentNew = current && currentOpen ? newWordIds(current.line, knowledge) : [];
  const currentSaved = current ? savedAll.get(current) : undefined;
  const savedAllNow = !!currentSaved && currentSaved.every((r) => knowledgeOf(knowledge, r.wordId) === 'learning');
  const frame = coverFrame(box);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((b) => (b.width === width && b.height === height ? b : { width, height }));
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    settle(Math.round(event.nativeEvent.contentOffset.y / Math.max(1, box.height)));
  };

  const renderItem = ({ item, index: i }: { item: FeedCard; index: number }) => {
    const song = cardSongs.get(item.slug);
    if (!song) return null;
    const here = i === index;
    const answerId = item.type !== 'line' ? item.answerPiece.wordId : null;
    // A question not answered yet never shows its line's translation (it would give the answer away).
    const opened = item.type === 'line' || !!ui.get(item)?.open;
    // A machine translation (✦) is for line cards only, never a quiz or Remember card.
    const own = boot.translations.get(item.slug);
    const machine = own?.source === 'machine';
    const translated = opened && (showEn || explain) && !(machine && item.type !== 'line') ? (own?.lines[item.line.i] ?? null) : null;
    const saved = answerId != null && knowledgeOf(knowledge, answerId) === 'learning';
    return (
      <ReelCard
        card={item}
        song={song}
        width={box.width}
        height={box.height}
        topInset={insets.top}
        bottomInset={insets.bottom}
        current={here}
        // Paused by the learner: the poster comes back over the video, so YouTube's own pause mark never shows beside ours.
        revealed={here && revealed && !userPaused && !(song.videoId && failed.includes(song.videoId))}
        paused={userPaused}
        knowledge={knowledge}
        lesson={boot.lesson}
        furigana={furigana}
        explain={explain}
        fontSize={fontSize}
        sweep={reduced ? null : sweep}
        reduceMotion={reduced}
        onWordPress={stable.onWordPress}
        onBackgroundPress={stable.onBackgroundPress}
        onNext={stable.onNext}
        onPrevious={stable.onPrevious}
        onSaveAll={stable.onSaveAll}
        onExplain={stable.onExplain}
        ui={ui.get(item) ?? FRESH_UI}
        pips={saved && answerId != null ? (meets.get(answerId) ?? 0) : null}
        pulse={answerId != null && pulse.has(answerId)}
        onChoose={stable.onChoose}
        translation={translated}
        machine={machine}
        credit={translated && explain ? (credits.get(item.slug) ?? null) : null}
      />
    );
  };

  const bubblePiece = bubble ? cards[bubble.index]?.line.pieces[bubble.pieceIndex] : undefined;
  const bubbleWordId = bubblePiece?.wordId ?? ID_NONE;

  return (
    <View style={styles.root} onLayout={onLayout}>
      <StatusBar style="light" />
      {initialVideoId ? (
        <View style={styles.playerLayer} pointerEvents="none">
          <YouTubePlayer
            ref={player}
            videoId={initialVideoId}
            style={{ position: 'absolute', left: frame.x, top: frame.y, width: frame.width, height: frame.height }}
            onTime={onTime}
            onState={onState}
            onError={onPlayerError}
            onDuration={onDuration}
          />
        </View>
      ) : null}
      <FlatList
        ref={list}
        data={cards}
        extraData={{ index, knowledge, furigana, explain, showEn, revealed, userPaused, reduced, box, fontSize, failed, ui, meets, pulse, insets }}
        keyExtractor={(_, i) => String(i)}
        renderItem={renderItem}
        pagingEnabled
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        scrollEnabled={sheet === null && !gear}
        getItemLayout={(_, i) => ({ length: box.height, offset: box.height * i, index: i })}
        onMomentumScrollEnd={onScrollEnd}
        onScrollBeginDrag={closeBubble}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        removeClippedSubviews={false}
      />

      <Rail
        mode={currentOpen ? 'line' : 'quiz'}
        bottomInset={insets.bottom}
        explain={explain}
        onExplain={() => actions.current?.toggleExplain()}
        hasTranslation={boot.translations.size > 0}
        translation={showEn}
        onTranslation={() => {
          const next = !showEn;
          setShowEn(next);
          void setReelsTranslation(next).catch(() => undefined);
        }}
        wordsCount={Math.max(0, rows.length - flights.length)}
        wordsBump={wordsBump}
        wordsRef={wordsButton}
        onWords={() => {
          closeBubble();
          setSheet('words');
        }}
        savedAll={savedAllNow}
        saveAllDisabled={currentNew.length === 0 && !savedAllNow}
        onSaveAll={() => actions.current?.saveAll()}
        onReplay={() => actions.current?.replay()}
        onTiming={() => {
          closeBubble();
          setSheet('timing');
        }}
        muted={muted}
        onSound={() => {
          const next = !muted;
          setMuted(next);
          if (next) player.current?.mute();
          else player.current?.unmute();
          showToast(next ? 'Sound off' : 'Sound on');
        }}
        reduceMotion={reduced}
      />

      {bubble && bubblePiece && bubblePiece.wordId != null ? (
        <WordBubble
          key={`${bubble.index}:${bubble.pieceIndex}`}
          piece={bubblePiece}
          ending={wordEnding(cards[bubble.index].line.pieces, bubble.pieceIndex, boot.lesson)}
          knowledge={knowledgeOf(knowledge, bubbleWordId)}
          pips={meets.get(bubbleWordId) ?? 0}
          pulse={pulse.has(bubbleWordId)}
          reduceMotion={reduced}
          anchor={bubble.anchor}
          screen={box}
          topInset={insets.top + 8 + 52}
          bottomInset={insets.bottom + 8}
          saveName={destination.name}
          onChooseList={() => setSheet('saveTo')}
          onSave={() => void saveWithToast([bubbleWordId], destination.name ? `Saved to ${destination.name}` : 'Saved')}
          onHear={() => hearWord(bubble.pieceIndex)}
          onKnow={() => {
            const id = bubbleWordId;
            setBubble(null);
            void setWordKnown(id, true)
              .then(() => refreshKnowledge())
              .then(() =>
                showToast('Marked known', () => {
                  setToast(null);
                  void setWordKnown(id, false).then(() => refreshKnowledge());
                }),
              )
              .catch(() => showToast('Could not save'));
          }}
        />
      ) : null}

      {flights.map((flight) => (
        <FlyingWord
          key={flight.id}
          flight={flight}
          onDone={(id) => {
            setFlights((all) => (all.some((f) => f.id === id) ? all.filter((f) => f.id !== id) : all));
            setWordsBump((n) => n + 1);
          }}
        />
      ))}

      <GearMenu
        open={gear}
        onToggle={() => {
          closeBubble();
          setGear((g) => !g);
        }}
        topInset={insets.top}
        furigana={furigana}
        onFurigana={(on) => {
          setFurigana(on);
          closeBubble();
          void setReelsFurigana(on).catch(() => undefined);
        }}
        onBack={onBack}
      />

      {sheet === 'words' ? (
        <WordsSheet
          rows={rows}
          pulse={pulse}
          onPlay={playRow}
          onRemove={(row) => void removeRow(row)}
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
          reduceMotion={reduced}
        />
      ) : null}
      {sheet === 'timing' && currentSong ? (
        <TimingSheet
          songTitle={songTitleOnly(currentSong.artist, currentSong.title)}
          offsetMs={effectiveOffsetMs(offsets[currentSong.songId], currentSong.videoId ? durations[currentSong.videoId] : null, currentSong.durationSec)}
          hasVideo={!!currentSong.videoId}
          onNudge={nudge}
          onLineNow={lineNow}
          onConfirm={
            timingUnsure(offsets[currentSong.songId], currentSong.videoId ? durations[currentSong.videoId] : null, currentSong.durationSec)
              ? confirmTiming
              : undefined
          }
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
          reduceMotion={reduced}
        />
      ) : null}

      {sheet === 'saveTo' && currentSong ? (
        <SaveToSheet
          selected={destination.to}
          songListId={currentSong.listId}
          onPick={(to, name) => {
            setDestination({ to, name });
            setSheet(null);
            void setSongSaveTo(to).catch(() => undefined);
          }}
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
          reduceMotion={reduced}
        />
      ) : null}

      {/* Last, so its Undo can be pressed over a sheet's scrim (taking a word out of My words has one). */}
      <Toast toast={toast} topInset={insets.top} reduceMotion={reduced} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: R.background,
  },
  playerLayer: {
    ...StyleSheet.absoluteFill as object,
    overflow: 'hidden',
    backgroundColor: R.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    backgroundColor: R.background,
  },
  emptyText: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.text,
    textAlign: 'center',
  },
  emptyButton: {
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: R.sageFill,
  },
  emptyButtonLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.onSolid,
  },
});
