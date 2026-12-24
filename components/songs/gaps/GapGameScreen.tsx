import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReducedMotion } from '@/components/Motion';
import { LoadState, loadListed } from '@/components/songs/LoadState';
import {
  getGapLevel,
  getGapSong,
  getGapSound,
  getGapVolume,
  getGapWait,
  getReelsFurigana,
  setGapLevel,
  setGapSong,
} from '@/services/db/deviceState';
import type { ReelSong } from '@/services/db/songImport';
import { withFittingGlosses } from '@/services/db/songGlosses';
import { getBests, listSongs } from '@/services/db/songs';
import { getSongTranslation } from '@/services/db/songTranslations';
import { correctStarterNames } from '@/services/songStarter';
import { prepareSfx, releaseSfx } from '@/services/sfx';
import { getWordKnowledge } from '@/services/db/wordStates';
import { chooseGaps, type GapLevel } from '@/utils/gapGame';
import { isHumanTranslation } from '@/utils/learningEvidence';
import type { WordKnowledge } from '@/utils/reelsFeed';
import { START_VOLUME } from '@/utils/youtubeBridge';

import { GapPlay } from './GapPlay';
import { GapSettingsSheet } from './GapSettingsSheet';
import { GapStart } from './GapStart';
import { useGapSettings, type GapSettingsValues } from './gapSettings';
import { R } from './palette';

type Knowledge = ReadonlyMap<number, WordKnowledge>;

interface Boot {
  songs: ReelSong[];
  knowledge: Knowledge;
  /** Each song's line translations by song id then line index; songs without one are left out. */
  translations: ReadonlyMap<number, Readonly<Record<number, string>>>;
  bests: ReadonlyMap<number, number>;
  selectedId: number;
  level: GapLevel;
  settings: GapSettingsValues;
}

type Loaded =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'none' }
  | { status: 'noLines' }
  /** The song asked for no longer exists; the others are ready to pick from. */
  | { status: 'gone'; boot: Boot }
  /** `picked`: chosen after the song asked for was gone, so nothing starts by itself. */
  | { status: 'ready'; boot: Boot; picked?: boolean };

function wordIdsOf(songs: readonly ReelSong[]): number[] {
  const ids = new Set<number>();
  for (const song of songs) {
    for (const line of song.lines) {
      for (const piece of line.pieces) if (piece.wordId != null) ids.add(piece.wordId);
    }
  }
  return [...ids];
}

/** The songs, what the learner knows of their words, the bests and the settings left from last time. */
async function loadBoot(songId: number | undefined, pickedLevel: GapLevel | undefined): Promise<Loaded> {
  await correctStarterNames();
  const all = await listSongs();
  const songs = await loadListed(all);
  if (songs.length === 0) return { status: 'none' };
  const asked = songId === undefined || songs.some((s) => s.songId === songId);
  // Still listed, so it is there but would not load.
  if (!asked && all.some((s) => s.id === songId)) throw new Error('The song could not be loaded');
  const [knowledge, bests, storedLevel, last, wait, furigana, sound, volume] = await Promise.all([
    getWordKnowledge(wordIdsOf(songs)),
    getBests(songs.map((s) => s.songId)),
    getGapLevel(),
    getGapSong(),
    getGapWait(),
    getReelsFurigana(),
    getGapSound(),
    getGapVolume(START_VOLUME),
  ]);
  const translations = new Map<number, Readonly<Record<number, string>>>();
  const found = await Promise.all(songs.map((s) => getSongTranslation(s.songId).catch(() => null)));
  songs.forEach((s, n) => {
    const t = found[n];
    // A machine translation (✦) never reaches the game (docs/songs.md 14).
    if (t && isHumanTranslation(t) && Object.keys(t.lines).length > 0) translations.set(s.songId, t.lines);
  });
  const has = (id: number | null | undefined): id is number => id != null && songs.some((s) => s.songId === id);
  // Each word's meaning as its line uses it, before the gaps are asked by meaning.
  const fitted = await withFittingGlosses(songs, (s) => translations.get(s.songId));
  const selectedId = has(songId) ? songId : has(last) ? last : songs[0].songId;
  const level = pickedLevel ?? storedLevel;
  // Level one takes a known word when there is nothing newer, so no gap here means no line can have one.
  if (fitted.every((s) => Object.keys(chooseGaps(s, knowledge, { level: 'one', seed: 1 })).length === 0)) return { status: 'noLines' };
  const boot = { songs: fitted, knowledge, translations, bests, selectedId, level, settings: { wait, furigana, sound, volume } };
  return { status: asked ? 'ready' : 'gone', boot };
}

/** What the Songs tab's Gap game panel is given: it shows the start screen inline and hands Play to the full-screen route. */
export interface GapEmbedded {
  /** Play was pressed: the song and level on the start screen. */
  onPlay: (pick: { songId: number; level: GapLevel }) => void;
  /** The empty state's button (the Library tab). */
  onAddSongs: () => void;
}

export interface GapGameScreenProps {
  /** The song picked on the start screen (the one last played when omitted). */
  songId?: number;
  /** The level to start with (the stored one when omitted). */
  level?: GapLevel;
  /** Start playing at once (the Songs tab's Play opened this screen): leaving the round goes back, not to the start screen. */
  autoPlay?: boolean;
  /** Inside the Songs tab: only the start screen, no header, Play handed on. */
  embedded?: GapEmbedded;
  /** False while another screen is over this one: the video pauses. */
  focused: boolean;
  /** Back to Songs. */
  onBack: () => void;
  /** Full screen: leaves for where songs are added (inside the tab, `embedded` has its own). */
  onAddSongs?: () => void;
}

/** The gap game (docs/songs.md 12): pick a song, play it over its video (or as text), see the end. */
export function GapGameScreen({ songId, level, autoPlay = false, embedded, focused, onBack, onAddSongs }: GapGameScreenProps) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    loadBoot(songId, level)
      .then((result) => {
        if (alive) setLoaded(result);
      })
      .catch(() => {
        if (alive) setLoaded({ status: 'failed' });
      });
    return () => {
      alive = false;
    };
  }, [songId, level, attempt]);

  const inTab = !!embedded;
  useEffect(() => {
    // The sounds are only for playing: the Songs tab's start screen makes none.
    if (inTab) return;
    prepareSfx();
    return () => releaseSfx();
  }, [inTab]);

  if (loaded.status === 'ready') return <GapGame boot={loaded.boot} autoPlay={autoPlay && !loaded.picked} embedded={embedded} focused={focused} onBack={onBack} />;

  const addSongs = embedded?.onAddSongs ?? onAddSongs;
  const add = addSongs && { label: 'Add songs', onPress: addSongs };
  const retry = () => {
    setLoaded({ status: 'loading' });
    setAttempt((n) => n + 1);
  };
  const shown = {
    loading: { message: null, action: undefined },
    failed: { message: 'Could not load your songs', action: { label: 'Try again', onPress: retry } },
    none: { message: 'No songs yet', action: add },
    noLines: { message: 'No lines to study in your songs', action: add },
    gone: {
      message: 'This song is no longer here',
      action: {
        label: 'Choose a song',
        onPress: () => {
          if (loaded.status === 'gone') setLoaded({ status: 'ready', boot: loaded.boot, picked: true });
        },
      },
    },
  }[loaded.status];
  return (
    <>
      {embedded ? null : <StatusBar style="light" />}
      <LoadState message={shown.message} action={shown.action} failed={loaded.status === 'failed'} onBack={embedded || loaded.status === 'loading' ? undefined : onBack} />
    </>
  );
}

function GapGame({ boot, autoPlay, embedded, focused, onBack }: { boot: Boot; autoPlay: boolean; embedded: GapEmbedded | undefined; focused: boolean; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const settings = useGapSettings(boot.settings);
  const [songs, setSongs] = useState(boot.songs);
  const [knowledge, setKnowledge] = useState<Knowledge>(boot.knowledge);
  const [bests, setBests] = useState(boot.bests);
  const [selectedId, setSelectedId] = useState(boot.selectedId);
  const [level, setLevel] = useState(boot.level);
  const [playing, setPlaying] = useState(autoPlay && !embedded);
  const [sheet, setSheet] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // The bests are read again whenever the start screen comes back (a round may have set one), and when the
  // Songs tab is shown again after a round on the full-screen route.
  const firstStart = useRef(true);
  useEffect(() => {
    if (playing || !focused) return;
    if (firstStart.current) {
      firstStart.current = false;
      return;
    }
    getBests(songs.map((s) => s.songId))
      .then((next) => {
        if (alive.current) setBests(next);
      })
      .catch(() => undefined);
  }, [playing, songs, focused]);

  const song = songs.find((s) => s.songId === selectedId) ?? songs[0];
  const gaps = useMemo(() => Object.values(chooseGaps(song, knowledge, { level, seed: 1 })).reduce((n, list) => n + list.length, 0), [song, knowledge, level]);

  const refreshKnowledge = useCallback(async (): Promise<Knowledge> => {
    const next = await getWordKnowledge(wordIdsOf(songs));
    if (alive.current) setKnowledge(next);
    return next;
  }, [songs]);

  const pickSong = (id: number) => {
    setSelectedId(id);
    void setGapSong(id).catch(() => undefined);
  };
  const pickLevel = (next: GapLevel) => {
    setLevel(next);
    void setGapLevel(next).catch(() => undefined);
  };

  const play = () => {
    if (embedded) {
      embedded.onPlay({ songId: song.songId, level });
      return;
    }
    // what the learner knows now (a word kept in Reels since the screen opened) decides the gaps
    void refreshKnowledge()
      .catch(() => knowledge)
      .then(() => {
        if (alive.current) setPlaying(true);
      });
  };

  if (playing) {
    return (
      <GapPlay
        key={song.songId}
        song={song}
        translation={boot.translations.get(song.songId) ?? null}
        knowledge={knowledge}
        refreshKnowledge={refreshKnowledge}
        mode="mix"
        level={level}
        settings={settings}
        focused={focused}
        reduceMotion={reduceMotion}
        onExit={() => (autoPlay ? onBack() : setPlaying(false))}
        onOffset={(id, offsetMs, offsetMarks) => setSongs((list) => list.map((s) => (s.songId === id ? { ...s, offsetMs, offsetMarks } : s)))}
      />
    );
  }

  return (
    <View style={styles.root}>
      {embedded ? null : <StatusBar style="light" />}
      <GapStart
        songs={songs}
        selectedId={song.songId}
        bests={bests}
        gaps={gaps}
        onSelect={pickSong}
        onPlay={play}
        onSettings={() => setSheet(true)}
        onClose={embedded ? undefined : onBack}
        topInset={embedded ? 0 : insets.top}
        bottomInset={embedded ? 0 : insets.bottom}
      />
      <GapSettingsSheet
        themed={{ visible: sheet }}
        wait={settings.wait}
        furigana={settings.furigana}
        sound={settings.sound}
        volume={settings.volume}
        onWait={settings.setWait}
        onFurigana={settings.setFurigana}
        onSound={settings.setSound}
        onVolume={settings.setVolume}
        onTiming={null}
        moreGaps={level === 'all'}
        onMoreGaps={(on) => pickLevel(on ? 'all' : 'one')}
        onClose={() => setSheet(false)}
        bottomInset={insets.bottom}
        reduceMotion={reduceMotion}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: R.background,
  },
});
