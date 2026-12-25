import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  AppState,
  FlatList,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrammarSheet } from '@/components/GrammarSheet';
import { useReducedMotion } from '@/components/Motion';
import { YouTubePlayer, type YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { setReelsFurigana, setReelsTranslation, setSongSaveTo } from '@/services/db/deviceState';
import { getSongLineKey, removeSongLine, saveSongLine, type SongWordReceipt } from '@/services/db/songs';
import { addMyWords, removalForgetsCard, removeMyWord } from '@/services/db/myWords';
import { markWordKnown, restoreWordMark } from '@/services/db/wordStates';
import { loadStarter } from '@/services/songStarter';
import { knowledgeOf, meetIds, poolWords, type FeedCard } from '@/utils/reelsFeed';
import { isHumanTranslation } from '@/utils/learningEvidence';
import { FANCAMS } from '@/utils/fancams';
import { assignFootage, hasFootage, MAX_FAILED, workingClip, type FootageClip } from '@/utils/footage';
import { plainEnding } from '@/utils/reelsCues';
import { classifyTap, DOUBLE_TAP_MS, formatOffset, type TapRecord } from '@/utils/reelsPlay';
import { FRESH_UI, lineCardOf, quizMeets } from '@/utils/reelsQuiz';
import { coverFrame, lineFontSize, lyricFontSize, asChosen, newWordIds, songTitleOnly, videoBand, type Rect } from '@/utils/reelsView';
import { wordRows, type WordRow } from '@/utils/reelsWords';
import { lineBreakdown } from '@/utils/lineBreakdown';
import { wordEnding } from '@/utils/songEndings';
import { pieceGrammar } from '@/utils/reelsGrammar';
import { phraseTranslation } from '@/utils/reelsPhrases';
import { cardEnglish, type CardEnglish } from '@/utils/songEnglish';
import { songArt } from '@/utils/songStarter';
import { offsetAt, videoAt, type SongOffset, type TimingScope } from '@/utils/songTiming';
import { isSpeaking, speakAutomatically, speakJapanese, speakableReading, stopSpeaking } from '@/utils/speech';

import { BreakdownSheet } from './BreakdownSheet';
import { BlurredPicture } from './CardBackdrop';
import { FancamLayer } from './FancamLayer';
import { FlyingWord, type Flight } from './FlyingWord';
import { type WordTap } from './LyricLine';
import { measureTap, measureWordsButton } from './measure';
import { HEADER_HEIGHT, R } from './palette';
import { Rail, type PressableNode } from './Rail';
import { ReelCard, type CardSong } from './ReelCard';
import { copyText } from './copy';
import { creditOf, type Boot, type Destination } from './reelsBoot';
import { ReelsSettingsSheet } from './ReelsSettingsSheet';
import { SaveToSheet } from './SaveToSheet';
import { TimingSheet } from './TimingSheet';
import { Toast } from './Toast';
import { TopBar } from './TopBar';
import { useAlive } from './useAlive';
import { CLIP_VOLUME, useClipPlayer } from './useClipPlayer';
import { useReelsCues } from './useReelsCues';
import { useReelsFeed } from './useReelsFeed';
import { useReelsWords } from './useReelsWords';
import { useSongEnglish } from './useSongEnglish';
import { useSongTiming } from './useSongTiming';
import { useToast } from './useToast';
import { WordPanel } from './WordPanel';
import { WordsSheet } from './WordsSheet';

/** The word the learner tapped: marked in the line at once, its panel open a moment later (a second tap saves instead). */
interface PickedWord {
  index: number;
  pieceIndex: number;
  open: boolean;
}

interface PlayerProps {
  boot: Boot;
  focused: boolean;
  onBack: () => void;
  onOpenPattern: (id: string) => void;
}

/** The list, telling how far it is scrolled without waiting for JavaScript: the video moves with its card. */
const FeedList = Animated.createAnimatedComponent(FlatList<FeedCard>);

const ID_NONE = -1;
/** After a Timing button the song plays from this long before the line, to hear whether it fits. */
const TIMING_LEAD_MS = 2000;
/** How long the right choice shows before the question opens as a line. */
const ANSWER_MS = 650;
/** The breakdown's credit for the PC's English: a model's, with no page to link. */
const PC_CREDIT = { label: 'Translation: Onigi Reader (AI)', url: null };

/** What the screen does, read through a ref so every handler sees the latest state. */
interface Actions {
  clipEnded: () => Promise<void>;
  choose: (index: number) => void;
  onWordPress: (tap: WordTap) => void;
  copy: (text: string) => void;
  copyWord: (index: number) => void;
  onBackgroundPress: () => void;
  next: () => void;
  previous: () => void;
  saveAll: () => void;
  breakdown: () => void;
  replay: () => void;
}

/**
 * The reels once they are loaded: what a tap, a swipe and the sheets do, and the drawing. The cards are `useReelsFeed`,
 * the video `useClipPlayer`, the words `useReelsWords`, the lyric offsets `useSongTiming`.
 */
export function ReelsPlayer({ boot, focused, onBack, onOpenPattern }: PlayerProps) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ width: window.width, height: window.height });
  const { songs } = boot;
  const cardSongs = useMemo(() => {
    const map = new Map<string, CardSong>();
    for (const s of songs) map.set(s.slug, { slug: s.slug, artist: s.artist, title: s.title, videoId: s.videoId, ...songArt(loadStarter(), s) });
    return map;
  }, [songs]);
  // The player opens on the first card's song.
  const initialVideoId = useMemo(() => {
    const first = songs.find((s) => s.slug === boot.session.cards[0]?.slug);
    return first?.videoId ?? songs.find((s) => s.videoId)?.videoId ?? null;
  }, [songs, boot.session]);
  const fontSize = lyricFontSize(box.width);

  const alive = useAlive();
  const actions = useRef<Actions | null>(null);
  const player = useRef<YouTubePlayerHandle>(null);
  const { toast, showToast } = useToast();
  const [picked, setPicked] = useState<PickedWord | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  /** The word chosen for a piece the line leaves open, by card and piece; kept while the screen is. */
  const [choices, setChoices] = useState<ReadonlyMap<FeedCard, Readonly<Record<number, number>>>>(() => new Map());
  const [sheet, setSheet] = useState<'settings' | 'words' | 'timing' | 'saveTo' | 'breakdown' | null>(null);
  const [grammarId, setGrammarId] = useState<string | null>(null);
  const [scrollY] = useState(() => new Animated.Value(0));
  const timing = useSongTiming(songs);
  const words = useReelsWords({ songs, boot, alive, showToast });
  const cues = useReelsCues(boot.cues);
  const feed = useReelsFeed({ songs, boot, timing, words });
  // A clip goes round while nothing else is asked of the learner; under Reduce Motion it plays once.
  const loop = !reduced && focused && picked === null && sheet === null && grammarId === null;
  const video = useClipPlayer({ player, initialVideoId, feed, timing, alive, reduced, loop, showToast, onClipEnd: () => void actions.current?.clipEnded(), onUnfit: () => readCard(feed.indexNow()) });
  const { knowledge, mine } = words;
  const english = useSongEnglish({ songs, stored: boot.translations, hints: boot.hints, alive });
  const { cards, index, ui } = feed;
  const { userPaused, revealed, failed } = video;

  // The silent clips of songs with nothing but an album cover: which one each card has, the one that is moving, and those that would not play.
  const [footageSeed] = useState(() => Date.now());
  const footage = useMemo(
    () =>
      assignFootage(
        cards.map((card) => {
          const song = cardSongs.get(card.slug);
          return song?.still && hasFootage(song) ? song : null;
        }),
        FANCAMS,
        footageSeed,
      ),
    [cards, cardSongs, footageSeed],
  );
  const [clipShown, setClipShown] = useState<string | null>(null);
  const [clipsFailed, setClipsFailed] = useState<readonly string[]>([]);
  const clipOf = (i: number): FootageClip | null => workingClip(footage[i] ?? null, FANCAMS, clipsFailed);

  // What else the screen shows
  const [furigana, setFurigana] = useState(boot.furigana);
  /** The question just answered right, for the moment its choices still show. */
  const [answering, setAnswering] = useState<FeedCard | null>(null);
  const [showEn, setShowEn] = useState(boot.showTranslation);
  const credits = useMemo(() => new Map([...english].map(([slug, t]) => [slug, creditOf(t)])), [english]);
  const [muted, setMuted] = useState(false);
  const [destination, setDestination] = useState<Destination>(() => boot.saveTo);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [wordsBump, setWordsBump] = useState(0);
  const [savedAll, setSavedAll] = useState<ReadonlyMap<FeedCard, SongWordReceipt[]>>(() => new Map());
  /** Whether the line of the open Breakdown is saved on its own: its key, or null. */
  const [savedLine, setSavedLine] = useState<{ card: FeedCard; key: string | null } | null>(null);
  const savingLine = useRef(false);

  // The same, for code that runs after an await or a timer
  const pickedNow = useRef(picked);
  useEffect(() => {
    pickedNow.current = picked;
  });
  const pendingJump = useRef<number | null>(null);
  const lastTap = useRef<TapRecord | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (answerTimer.current) clearTimeout(answerTimer.current);
      if (openTimer.current) clearTimeout(openTimer.current);
    },
    [],
  );
  const flightId = useRef(0);
  const list = useRef<FlatList<FeedCard>>(null);
  const wordsButton = useRef<PressableNode>(null);

  // ---- small helpers ----

  /** A card with nothing to play has its line read (Settings › Speech), but never a question not answered yet. */
  const readCard = (i: number) => {
    const card = feed.cardAt(i);
    const readable = !!card && (card.type === 'line' || !!feed.uiOf(card)?.open);
    if (readable && !muted && !video.canPlay(i)) speakAutomatically(card.line.text);
    else void stopSpeaking();
  };

  const closeWord = () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (pickedNow.current) setPicked(null);
  };

  const settle = (i: number) => {
    if (!feed.show(i)) return;
    closeWord();
    video.setUserPaused(false);
    video.startPlay(i, true);
    readCard(i);
    const line = feed.cardAt(i)?.line;
    cues.show(feed.cardAt(i), {
      hasWord: !!line?.pieces.some((p) => p.kind === 'word' && p.wordId != null),
      hasNew: !!line && newWordIds(line, words.knownNow()).length > 0,
      ending: () => (line ? plainEnding(lineBreakdown(line.pieces, phraseTranslation(line, english.get(feed.songOf(i)?.slug ?? '')?.lines)), boot.lesson) : null),
    });
    feed.appendIfNeeded(i);
  };

  const saveOnCard = async (wordIds: readonly number[]): Promise<SongWordReceipt[]> => {
    const i = feed.indexNow();
    const card = feed.cardAt(i);
    const song = feed.songOf(i);
    if (!card || !song) return [];
    return words.save(wordIds, { card, song, span: video.savedSpan(i) }, destination.to);
  };

  // ---- what the screen does (read through `actions`, so every handler sees the latest state) ----

  const goTo = (i: number) => {
    if (i < 0) return;
    if (!feed.cardAt(i)) feed.appendMore();
    if (!feed.cardAt(i)) return;
    list.current?.scrollToIndex({ index: i, animated: !reduced });
    if (reduced) scrollY.setValue(i * box.height);
    settle(i);
  };

  /** Plays card `i`'s clip once more; `aloud` is read when there is no video that can play. */
  const playOrSay = (i: number, aloud: string) => {
    if (video.canPlay(i)) {
      video.setUserPaused(false);
      video.startPlay(i, false);
    } else {
      video.setUserPaused(false);
      void speakJapanese(speakableReading(aloud));
    }
  };

  const replay = () => {
    closeWord();
    const i = feed.indexNow();
    const card = feed.cardAt(i);
    if (!card || !feed.songOf(i)) return;
    playOrSay(i, card.line.text);
  };

  const hearWord = (pieceIndex: number) => {
    const i = feed.indexNow();
    const card = feed.cardAt(i);
    const sung = card?.line.pieces[pieceIndex];
    if (!card || !sung || !feed.songOf(i)) return;
    const piece = asChosen(sung, choices.get(card)?.[pieceIndex]);
    playOrSay(i, piece.reading ?? piece.surface);
  };

  const flyWord = async (text: string, anchor: Rect) => {
    if (reduced) return;
    const to = await measureWordsButton(wordsButton.current, { x: box.width - 34, y: box.height - insets.bottom - 200 });
    flightId.current += 1;
    const flight: Flight = { id: flightId.current, text, from: { x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height / 2 }, to };
    setFlights((f) => [...f, flight]);
  };

  const saveWithToast = async (wordIds: readonly number[], label: string) => {
    // Felt the same from a double tap, the word panel and Save all.
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    const receipts = await saveOnCard(wordIds);
    if (receipts.length === 0) return;
    showToast(label, () => void words.takeBack(receipts).then(() => showToast('Taken back')));
    return receipts;
  };

  /** One word, by a double tap or from its panel. */
  const saveOne = async (wordId: number, label: string) => {
    if (await saveWithToast([wordId], label)) cues.done('save');
  };

  const readSavedLine = (card: FeedCard, songId: number) => {
    setSavedLine(null);
    void (async () => getSongLineKey(songId, card.line.text))()
      .catch(() => null)
      .then((key) => {
        if (alive.current) setSavedLine({ card, key });
      });
  };

  const takeBackLine = async (card: FeedCard, key: string) => {
    try {
      await removeSongLine(key);
    } catch {
      showToast('Could not remove');
      return;
    }
    setSavedLine({ card, key: null });
    showToast('Taken back');
  };

  /** Save line in the Breakdown; again takes it back. */
  const toggleSavedLine = async () => {
    const i = feed.indexNow();
    const card = feed.cardAt(i);
    const song = feed.songOf(i);
    if (!card || !song || savedLine?.card !== card || savingLine.current) return;
    savingLine.current = true;
    try {
      if (savedLine.key) {
        void Haptics.selectionAsync().catch(() => undefined);
        await takeBackLine(card, savedLine.key);
        return;
      }
      const { startMs, endMs } = video.savedSpan(i);
      const { key, created } = await saveSongLine({ songId: song.songId, lineText: card.line.text, startMs, endMs });
      setSavedLine({ card, key });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      showToast('Line saved', created ? () => void takeBackLine(card, key) : undefined);
    } catch {
      showToast('Could not save');
    } finally {
      savingLine.current = false;
    }
  };

  const nextActions: Actions = {
    clipEnded: async () => {
      const card = feed.cardAt(feed.indexNow());
      if (!card) return;
      const mem = words.memoryOf(card);
      await words.award(meetIds(card, words.knownNow(), { kind: 'play', skip: mem.savedHere, done: mem.met }), mem);
    },
    choose: (choice) => {
      const result = feed.answer(feed.indexNow(), choice);
      if (!result) return;
      const { card } = result;
      closeWord();
      if (result.right) {
        // The right choice is seen before the card opens as a line.
        setAnswering(card);
        if (answerTimer.current) clearTimeout(answerTimer.current);
        answerTimer.current = setTimeout(() => setAnswering(null), ANSWER_MS);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        void AccessibilityInfo.announceForAccessibility('Right');
        if (result.first) {
          const mem = words.memoryOf(card);
          void words.award(quizMeets(card, result.ui, words.knownNow(), { skip: mem.savedHere, done: mem.met }), mem);
        }
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
        void AccessibilityInfo.announceForAccessibility('Not that one');
        // the clip once more: the right word lights up as it is sung
        if (card.kind === 'hear') replay();
      }
    },
    onWordPress: (tap) => {
      const i = feed.indexNow();
      const piece = feed.cardAt(i)?.line.pieces[tap.index];
      if (!piece) return;
      cues.done('tap');
      const wordId = piece.wordId;
      const record: TapRecord = { card: i, piece: tap.index, at: Date.now() };
      const kind = classifyTap(lastTap.current, record);
      lastTap.current = kind === 'double' ? null : record;
      if (openTimer.current) clearTimeout(openTimer.current);
      // A particle or a sung sound has nothing to save: it opens at once.
      // Which word it is is asked first: a double tap saves nothing.
      const unsettled = !!piece.options;
      const isNew = !unsettled && wordId != null && knowledgeOf(words.knownNow(), wordId) === 'new';
      if (kind === 'double' && unsettled) {
        setPicked({ index: i, pieceIndex: tap.index, open: true });
        return;
      }
      if (kind === 'double' && isNew) {
        setPicked(null);
        void measureTap(tap).then((anchor) => flyWord(piece.surface, anchor));
        void saveOne(wordId, 'Saved');
        return;
      }
      const was = pickedNow.current;
      if (was && was.index === i && was.pieceIndex === tap.index) {
        setPicked(null);
        return;
      }
      const open = () => setPicked({ index: i, pieceIndex: tap.index, open: true });
      // The line moves up as the panel opens: a new word waits out the second tap first, so that tap still hits it.
      if (!isNew || was?.open) open();
      else {
        setPicked({ index: i, pieceIndex: tap.index, open: false });
        openTimer.current = setTimeout(open, DOUBLE_TAP_MS);
      }
    },
    onBackgroundPress: () => {
      if (pickedNow.current) {
        closeWord();
        return;
      }
      const i = feed.indexNow();
      if (!video.canPlay(i)) {
        // no video, or one that cannot play: a tap stops the voice, the next one reads the line again
        const card = feed.cardAt(i);
        if (!card || (card.type !== 'line' && !feed.uiOf(card)?.open)) return;
        void isSpeaking().then((on) => {
          if (feed.indexNow() !== i) return;
          video.setUserPaused(on);
          void (on ? stopSpeaking() : speakJapanese(speakableReading(card.line.text)));
        });
        return;
      }
      video.togglePlay(replay);
    },
    next: () => goTo(feed.indexNow() + 1),
    previous: () => goTo(feed.indexNow() - 1),
    saveAll: () => {
      const card = feed.cardAt(feed.indexNow());
      if (!card || (card.type !== 'line' && !feed.uiOf(card)?.open)) return;
      closeWord();
      const prior = savedAll.get(card);
      if (prior && prior.every((r) => knowledgeOf(words.knownNow(), r.wordId) === 'learning')) {
        setSavedAll((s) => {
          const map = new Map(s);
          map.delete(card);
          return map;
        });
        void words.takeBack(prior).then(() => showToast('Taken back'));
        return;
      }
      const ids = newWordIds(card.line, words.knownNow());
      if (ids.length === 0) return;
      void (async () => {
        const receipts = await saveWithToast(ids, ids.length === 1 ? 'Saved 1 word' : `Saved ${ids.length} words`);
        if (receipts && receipts.length > 0) setSavedAll((s) => new Map(s).set(card, receipts));
      })();
    },
    copy: (text) => void copyText(text, showToast),
    copyWord: (pieceIndex) => {
      const piece = feed.cardAt(feed.indexNow())?.line.pieces[pieceIndex];
      if (piece) void copyText(piece.surface, showToast);
    },
    breakdown: () => {
      closeWord();
      cues.done('breakdown');
      const i = feed.indexNow();
      const card = feed.cardAt(i);
      const song = feed.songOf(i);
      if (card && song) readSavedLine(card, song.songId);
      setSheet('breakdown');
    },
    replay: () => {
      cues.done('replay');
      replay();
    },
  };
  useEffect(() => {
    actions.current = nextActions;
  });

  // The handlers the cards get never change, so the cards are not drawn again for nothing.
  const [stable] = useState(() => ({
    onWordPress: (tap: WordTap) => actions.current?.onWordPress(tap),
    onCopyWord: (pieceIndex: number) => actions.current?.copyWord(pieceIndex),
    onCopy: (text: string) => actions.current?.copy(text),
    onBackgroundPress: () => actions.current?.onBackgroundPress(),
    onNext: () => actions.current?.next(),
    onPrevious: () => actions.current?.previous(),
    onSaveAll: () => actions.current?.saveAll(),
    onBreakdown: () => actions.current?.breakdown(),
    onReplay: () => actions.current?.replay(),
    onChoose: (choice: number) => actions.current?.choose(choice),
  }));

  // ---- timing ----

  const openTiming = () => {
    void stopSpeaking();
    setSheet('timing');
    video.listen(feed.indexNow());
  };
  const changeTiming = (next: SongOffset, scope: TimingScope, fromMs: number, hear: boolean) => {
    const i = feed.indexNow();
    const song = feed.songOf(i);
    if (!song) return;
    void timing.storeOffset(song, next, scope === 'here');
    if (hear) video.listen(i, videoAt(next, fromMs) - TIMING_LEAD_MS);
  };
  /** The card's clip again, with the timing as it is now. */
  const closeTiming = () => {
    setSheet(null);
    video.startPlay(feed.indexNow(), false);
    readCard(feed.indexNow());
  };
  const resetTiming = () => {
    const song = feed.songOf(feed.indexNow());
    if (song) void timing.reset(song);
  };
  /** "Timing is right": the timing in use is stored as it is, so it counts as the learner's. */
  const confirmTiming = () => {
    const song = feed.songOf(feed.indexNow());
    if (song) void timing.storeOffset(song, timing.offsetOf(song));
    closeTiming();
  };

  /** Settings › Questions. A line that takes the card's place is read like any line when nothing can play it. */
  const setQuestions = (on: boolean) => {
    const i = feed.indexNow();
    const card = feed.cardAt(i);
    feed.setQuestions(on);
    if (feed.cardAt(i) !== card) readCard(i);
  };

  // ---- the Words sheet ----

  /** The word's line becomes the next card, and plays. */
  const playRow = (row: WordRow) => {
    setSheet(null);
    const at = feed.indexNow() + 1;
    feed.insertCardAt(at, lineCardOf(row.entry));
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

  /**
   * Takes the word out of My words; Undo puts it back. A word whose flashcard would be forgotten is asked about first
   * (as on the word page) and has no Undo, which could not bring the card back.
   */
  const removeRow = async (row: WordRow) => {
    const remove = async (undoable: boolean) => {
      try {
        await removeMyWord(row.wordId);
      } catch {
        showToast('Could not remove');
        return;
      }
      await words.refreshKnowledge();
      const undo = () => {
        void addMyWords([row.wordId])
          .then(() => words.refreshKnowledge())
          .then(() => showToast('Taken back'))
          .catch(() => showToast('Could not save'));
      };
      showToast('Removed', undoable ? undo : undefined);
    };
    let forgets: boolean;
    try {
      forgets = await removalForgetsCard(row.wordId);
    } catch {
      showToast('Could not remove');
      return;
    }
    if (!forgets) {
      await remove(true);
      return;
    }
    Alert.alert('Remove from My words?', 'Its flashcard and the progress on it are forgotten.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void remove(false) },
    ]);
  };

  const markKnown = (wordId: number) => {
    setPicked(null);
    void markWordKnown(wordId)
      .then((before) => {
        // Undo puts back what was there, no mark included, so the word's flashcard decides again.
        const undo = () =>
          void restoreWordMark(wordId, before)
            .then(() => words.refreshKnowledge())
            .catch(() => showToast('Could not save'));
        return words.refreshKnowledge().then(() => showToast('Marked known', undo));
      })
      .catch(() => showToast('Could not save'));
  };

  // ---- lifecycle ----

  // The first card starts once the list is on screen.
  useEffect(() => {
    settle(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving the screen, another screen over it, or the app going to the background pauses the video.
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (!focused) video.setUserPaused(true);
  }
  useEffect(() => {
    if (focused) return;
    feed.saveRecent();
    video.holdStill();
    void stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        video.pauseNow();
        void stopSpeaking();
        feed.saveRecent();
      }
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      feed.saveRecent();
      player.current?.pause();
      void stopSpeaking();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    if (reduced) video.sweep.stop(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  useEffect(() => {
    if (loop) video.goOn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loop]);

  // ---- rendering ----

  // what this session saved wins over what earlier ones left
  const pool = useMemo(() => poolWords(boot.phrases, knowledge, { ...boot.savedLineKeys, ...words.savedFromView }), [boot.phrases, boot.savedLineKeys, knowledge, words.savedFromView]);
  const songTitles = useMemo(() => Object.fromEntries(songs.map((s) => [s.slug, songTitleOnly(s.artist, s.title)])), [songs]);
  // The Words sheet and the rail's badge are one list: My words that occur in the songs.
  const rows = useMemo(() => wordRows(pool, mine, songTitles), [pool, mine, songTitles]);
  const current = cards[index];
  const currentSong = current ? feed.songBySlug.get(current.slug) : undefined;
  const currentOpen = !!current && (current.type === 'line' || (!!ui.get(current)?.open && answering !== current));
  const currentNew = current && currentOpen ? newWordIds(current.line, knowledge) : [];
  const currentSaved = current ? savedAll.get(current) : undefined;
  const savedAllNow = !!currentSaved && currentSaved.every((r) => knowledgeOf(knowledge, r.wordId) === 'learning');
  const currentTiming = currentSong ? timing.shown(currentSong) : null;
  /** What a card may show of its line in English: nothing on a question not answered yet, and no ✦ on a quiz or Remember card. */
  const englishOf = (card: FeedCard): CardEnglish | null => {
    const found = cardEnglish(card.line, english.get(card.slug), boot.hints.get(card.slug));
    return card.type === 'line' || (!!ui.get(card)?.open && found?.by === 'human') ? found : null;
  };
  /** The stored translation's text, which may choose what a particle means in the breakdown; the PC's never does. */
  const storedEnglishOf = (card: FeedCard): string | null => {
    const own = english.get(card.slug);
    if (card.type !== 'line' && (!ui.get(card)?.open || (own && !isHumanTranslation(own)))) return null;
    return phraseTranslation(card.line, own?.lines);
  };
  const currentEnglish = current ? englishOf(current) : null;
  // The player keeps the size it always had (a large one is given a sharper video, and its own bars stay small) and is
  // drawn smaller, in the band where the card's poster stands.
  const band = videoBand(box, insets.top + HEADER_HEIGHT, currentOpen ? 'line' : 'question');
  const frame = coverFrame(box);
  const scale = coverFrame(band).width / frame.width;
  const currentCard = current ? cardSongs.get(current.slug) : undefined;

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((b) => (b.width === width && b.height === height ? b : { width, height }));
  };

  const [onScroll] = useState(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }));
  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    // At rest the video is exactly on its card, whichever scroll event came last.
    const i = Math.round(event.nativeEvent.contentOffset.y / Math.max(1, box.height));
    scrollY.setValue(i * box.height);
    settle(i);
  };

  const renderItem = ({ item, index: i }: { item: FeedCard; index: number }) => {
    const song = cardSongs.get(item.slug);
    if (!song) return null;
    const here = i === index;
    // A question not answered yet never shows its line's translation (it would give the answer away).
    const opened = item.type === 'line' || (!!ui.get(item)?.open && answering !== item);
    const clip = clipOf(i);
    const reel = feed.songBySlug.get(item.slug);
    /** No clip that surely holds the line: the still stays, and the line is read aloud. */
    const quiet = !song.videoId || failed.includes(song.videoId) || (!!reel && timing.shown(reel).unsure);
    const found = englishOf(item);
    const machine = !!found && found.by !== 'human';
    const translated = showEn && opened ? (found?.text ?? null) : null;
    return (
      <ReelCard
        card={item}
        song={song}
        clip={clip}
        width={box.width}
        height={box.height}
        topInset={insets.top}
        bottomInset={insets.bottom}
        current={here}
        // Paused by the learner: the poster comes back over the video, so YouTube's own pause mark never shows beside ours.
        revealed={here && !userPaused && (clip ? clipShown === clip.id : revealed && !quiet)}
        paused={userPaused}
        voice={quiet || item.line.tMs == null}
        picked={picked?.index === i ? picked.pieceIndex : null}
        panelHeight={picked?.index === i && picked.open ? panelHeight : 0}
        knowledge={knowledge}
        furigana={furigana}
        fontSize={item.type === 'line' || opened ? lineFontSize(box.width, Array.from(item.line.text).length) : fontSize}
        sweep={reduced ? null : video.sweep.value}
        reduceMotion={reduced}
        onWordPress={stable.onWordPress}
        onCopyWord={stable.onCopyWord}
        onCopy={stable.onCopy}
        onBackgroundPress={stable.onBackgroundPress}
        onNext={stable.onNext}
        onPrevious={stable.onPrevious}
        onSaveAll={stable.onSaveAll}
        onBreakdown={stable.onBreakdown}
        onReplay={stable.onReplay}
        cue={here && cues.shown?.card === item ? cues.shown.cue : null}
        ui={ui.get(item) ?? FRESH_UI}
        opened={opened}
        onChoose={stable.onChoose}
        translation={translated}
        machine={machine}
      />
    );
  };

  const pickedPiece = picked?.open ? cards[picked.index]?.line.pieces[picked.pieceIndex] : undefined;
  const pickedChoice = picked ? choices.get(cards[picked.index])?.[picked.pieceIndex] : undefined;
  const panelPiece = pickedPiece ? asChosen(pickedPiece, pickedChoice) : undefined;
  const pickedId = panelPiece?.wordId ?? ID_NONE;
  const choose = (wordId: number) => {
    if (!picked) return;
    const card = cards[picked.index];
    setChoices((all) => new Map(all).set(card, { ...all.get(card), [picked.pieceIndex]: wordId }));
  };

  const currentClip = clipOf(index);
  // One page plays every clip: it stays between them, hidden, and has the next card's clip ready.
  const layerClip = currentClip ?? clipOf(index + 1);
  const [lastClip, setLastClip] = useState<FootageClip | null>(null);
  if (layerClip && layerClip !== lastClip) setLastClip(layerClip);
  const keptClip = layerClip ?? lastClip;

  const toastBar = <Toast toast={toast} topInset={insets.top} reduceMotion={reduced} />;

  return (
    <View style={styles.root} onLayout={onLayout}>
      <StatusBar style="light" />
      {initialVideoId || keptClip ? (
        <Animated.View
          style={[styles.playerLayer, { transform: [{ translateY: Animated.subtract(index * box.height, scrollY) }] }]}
          pointerEvents="none"
        >
          {currentCard && !currentClip ? <BlurredPicture song={currentCard} pictureId={currentCard.videoId} width={box.width} height={box.height} /> : null}
          {initialVideoId ? (
            <View style={[styles.band, { left: band.x, top: band.y, width: band.width, height: band.height }]}>
              <YouTubePlayer
                ref={player}
                videoId={initialVideoId}
                startVolume={CLIP_VOLUME}
                style={{
                  position: 'absolute',
                  left: (band.width - frame.width) / 2,
                  top: (band.height - frame.height) / 2,
                  width: frame.width,
                  height: frame.height,
                  transform: [{ scale }],
                }}
                onTime={video.onTime}
                onState={video.onState}
                onError={video.onError}
                onDuration={video.onDuration}
              />
            </View>
          ) : null}
          {keptClip && clipsFailed.length < MAX_FAILED ? (
            <FancamLayer
              clipId={keptClip.id}
              visible={currentClip !== null}
              playing={currentClip !== null && focused && !userPaused}
              loop={!reduced}
              width={box.width}
              height={box.height}
              onShown={setClipShown}
              onFailed={(id, everything) => setClipsFailed((ids) => (everything ? [...ids, ...Array<string>(MAX_FAILED).fill(id)] : ids.includes(id) ? ids : [...ids, id]))}
            />
          ) : null}
        </Animated.View>
      ) : null}
      <FeedList
        ref={list}
        onScroll={onScroll}
        scrollEventThrottle={1}
        data={cards}
        extraData={{ index, footage, clipShown, clipsFailed, knowledge, furigana, answering, showEn, revealed, userPaused, reduced, box, fontSize, failed, ui, english, insets, picked, panelHeight, cue: cues.shown }}
        keyExtractor={(_, i) => String(i)}
        renderItem={renderItem}
        pagingEnabled
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        scrollEnabled={sheet === null}
        getItemLayout={(_, i) => ({ length: box.height, offset: box.height * i, index: i })}
        onMomentumScrollEnd={onScrollEnd}
        onScrollBeginDrag={closeWord}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        removeClippedSubviews={false}
      />

      <Rail
        mode={currentOpen ? 'line' : 'quiz'}
        hidden={!!picked?.open}
        bottomInset={insets.bottom}
        onBreakdown={() => actions.current?.breakdown()}
        hasTranslation={english.size > 0 || boot.hints.size > 0}
        translation={showEn}
        translationHere={currentEnglish !== null}
        onTranslation={() => {
          const next = !showEn;
          setShowEn(next);
          void setReelsTranslation(next).catch(() => undefined);
        }}
        wordsCount={Math.max(0, rows.length - flights.length)}
        wordsBump={wordsBump}
        wordsRef={wordsButton}
        onWords={() => {
          closeWord();
          setSheet('words');
        }}
        savedAll={savedAllNow}
        saveAllDisabled={currentNew.length === 0 && !savedAllNow}
        onSaveAll={() => actions.current?.saveAll()}
        onReplay={() => actions.current?.replay()}
        reduceMotion={reduced}
      />

      <TopBar
        topInset={insets.top}
        onBack={onBack}
        onSettings={() => {
          closeWord();
          setSheet('settings');
        }}
      />

      {picked && pickedPiece ? (
        <WordPanel
          piece={panelPiece ?? pickedPiece}
          chosen={pickedChoice}
          onChoose={choose}
          knowledgeOf={(id) => knowledgeOf(knowledge, id)}
          ending={wordEnding(cards[picked.index].line.pieces, picked.pieceIndex, boot.lesson)}
          grammar={pieceGrammar(panelPiece ?? pickedPiece, boot.lesson)}
          onGrammar={setGrammarId}
          knowledge={knowledgeOf(knowledge, pickedId)}
          reduceMotion={reduced}
          bottomInset={insets.bottom}
          onHeight={setPanelHeight}
          saveName={destination.name}
          onChooseList={() => setSheet('saveTo')}
          onSave={() => void saveOne(pickedId, destination.name ? `Saved to ${destination.name}` : 'Saved')}
          onHear={() => hearWord(picked.pieceIndex)}
          onCopy={() => void copyText(pickedPiece.surface, showToast)}
          onKnow={() => markKnown(pickedId)}
          onClose={closeWord}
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

      {sheet === 'settings' ? (
        <ReelsSettingsSheet
          sound={!muted}
          onSound={(on) => {
            setMuted(!on);
            if (on) player.current?.unmute();
            else {
              player.current?.mute();
              void stopSpeaking();
            }
          }}
          furigana={furigana}
          onFurigana={(on) => {
            setFurigana(on);
            void setReelsFurigana(on).catch(() => undefined);
          }}
          questions={feed.questions}
          onQuestions={setQuestions}
          timing={formatOffset(currentTiming && current ? offsetAt(currentTiming.offset, current.line.tMs ?? 0) : 0)}
          onTiming={openTiming}
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
          reduceMotion={reduced}
        />
      ) : null}
      {sheet === 'words' ? (
        <WordsSheet
          overlay={toastBar}
          rows={rows}
          onPlay={playRow}
          onRemove={(row) => void removeRow(row)}
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
          reduceMotion={reduced}
        />
      ) : null}
      {sheet === 'timing' && currentSong && currentTiming ? (
        <TimingSheet
          songTitle={songTitleOnly(currentSong.artist, currentSong.title)}
          hasVideo={!!currentSong.videoId}
          lines={currentSong.lines}
          startLine={current?.line.i ?? 0}
          offset={currentTiming.offset}
          isSet={currentTiming.isSet}
          videoNow={video.videoNow}
          onChange={changeTiming}
          onReset={resetTiming}
          onConfirm={currentTiming.unsure ? confirmTiming : undefined}
          onClose={closeTiming}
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

      {sheet === 'breakdown' && current ? (
        <BreakdownSheet
          pieces={current.line.pieces}
          text={current.line.text}
          translation={currentEnglish?.text ?? null}
          glossFrom={storedEnglishOf(current)}
          machine={!!currentEnglish && currentEnglish.by !== 'human'}
          credit={currentEnglish?.by === 'pc' ? PC_CREDIT : (credits.get(current.slug) ?? null)}
          onGrammar={setGrammarId}
          onCopy={(text) => void copyText(text, showToast)}
          onClose={() => setSheet(null)}
          bottomInset={insets.bottom}
          reduceMotion={reduced}
          // Only a human translation goes to the AI with the line.
          explainEnglish={currentEnglish?.by === 'human' ? currentEnglish.text : null}
          songName={currentSong ? [currentSong.artist, songTitleOnly(currentSong.artist, currentSong.title)].filter(Boolean).join(' · ') : null}
          saved={savedLine?.card === current ? savedLine.key !== null : null}
          onToggleSaved={() => void toggleSavedLine()}
          overlay={toastBar}
        />
      ) : null}
      <GrammarSheet patternId={grammarId} onClose={() => setGrammarId(null)} onFullPage={onOpenPattern} />

      {/* Last, so it lies over a sheet's scrim. The Words and Breakdown sheets are modal to VoiceOver, so they hold the toast themselves: its Undo stays reachable. */}
      {sheet === 'words' || sheet === 'breakdown' ? null : toastBar}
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
  band: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
});
