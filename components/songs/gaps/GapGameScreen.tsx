import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SquishPressable, useReducedMotion } from '@/components/Motion';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import {
  getGapLevel,
  getGapMode,
  getGapSong,
  getGapSound,
  getGapVolume,
  getGapWait,
  getReelsFurigana,
  setGapLevel,
  setGapMode,
  setGapSong,
} from '@/services/db/deviceState';
import { loadReelSong, type ReelSong } from '@/services/db/songImport';
import { getBests, listSongs } from '@/services/db/songs';
import { getSongTranslation } from '@/services/db/songTranslations';
import { correctStarterNames } from '@/services/songStarter';
import { prepareSfx, releaseSfx } from '@/services/sfx';
import { getWordKnowledge } from '@/services/db/wordStates';
import { chooseGaps, type GapLevel } from '@/utils/gapGame';
import type { GapMode } from '@/utils/gapRound';
import type { WordKnowledge } from '@/utils/reelsFeed';
import { START_VOLUME } from '@/utils/youtubeBridge';

import { GapPlay } from './GapPlay';
import { GapSettingsSheet } from './GapSettingsSheet';
import { GapStart } from './GapStart';
import { useGapSettings, type GapSettingsValues } from './gapSettings';
import { playsWithVideo } from './modes';
import { R } from './palette';

type Knowledge = ReadonlyMap<number, WordKnowledge>;

interface Boot {
  songs: ReelSong[];
  knowledge: Knowledge;
  /** Each song's line translations by song id then line index; songs without one are left out. */
  translations: ReadonlyMap<number, Readonly<Record<number, string>>>;
  bests: ReadonlyMap<number, number>;
  selectedId: number;
  mode: GapMode;
  level: GapLevel;
  settings: GapSettingsValues;
}

type Loaded = { status: 'loading' } | { status: 'empty' } | { status: 'ready'; boot: Boot };

function wordIdsOf(songs: readonly ReelSong[]): number[] {
  const ids = new Set<number>();
  for (const song of songs) {
    for (const line of song.lines) {
      for (const piece of line.pieces) if (piece.wordId != null) ids.add(piece.wordId);
    }
  }
  return [...ids];
}

/** The songs, what the learner knows of their words, the best scores and the settings left from last time. */
async function loadBoot(songId: number | undefined, picked: { mode?: GapMode; level?: GapLevel }): Promise<Loaded> {
  await correctStarterNames();
  const all = await listSongs();
  const songs = (await Promise.all(all.map((s) => loadReelSong(s.id)))).filter((s): s is ReelSong => s !== null);
  if (songs.length === 0) return { status: 'empty' };
  const [knowledge, bests, storedMode, storedLevel, last, wait, furigana, sound, volume] = await Promise.all([
    getWordKnowledge(wordIdsOf(songs)),
    getBests(songs.map((s) => s.songId)),
    getGapMode(),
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
    if (t && t.source !== 'machine' && Object.keys(t.lines).length > 0) translations.set(s.songId, t.lines);
  });
  const has = (id: number | null | undefined): id is number => id != null && songs.some((s) => s.songId === id);
  const selectedId = has(songId) ? songId : has(last) ? last : songs[0].songId;
  const mode = picked.mode ?? storedMode;
  const level = picked.level ?? storedLevel;
  return { status: 'ready', boot: { songs, knowledge, translations, bests, selectedId, mode, level, settings: { wait, furigana, sound, volume } } };
}

/** What the Songs tab's Gap game panel is given: it shows the start screen inline and hands Play to the full-screen route. */
export interface GapEmbedded {
  /** Play was pressed: the song, mode and level on the start screen. */
  onPlay: (pick: { songId: number; mode: GapMode; level: GapLevel }) => void;
  /** The empty state's button (the Library tab). */
  onAddSongs: () => void;
}

export interface GapGameScreenProps {
  /** The song picked on the start screen (the one last played when omitted). */
  songId?: number;
  /** The mode and level to start with (the stored ones when omitted). */
  mode?: GapMode;
  level?: GapLevel;
  /** Start playing at once (the Songs tab's Play opened this screen): leaving the round goes back, not to the start screen. */
  autoPlay?: boolean;
  /** Inside the Songs tab: only the start screen, no header, Play handed on. */
  embedded?: GapEmbedded;
  /** False while another screen is over this one: the video pauses. */
  focused: boolean;
  /** Back to Songs. */
  onBack: () => void;
}

/** The gap game (docs/songs.md 12): pick a song, a mode and a level, play it over its video (or as text), see the end. */
export function GapGameScreen({ songId, mode, level, autoPlay = false, embedded, focused, onBack }: GapGameScreenProps) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    loadBoot(songId, { mode, level })
      .then((result) => {
        if (alive) setLoaded(result);
      })
      .catch(() => {
        if (alive) setLoaded({ status: 'empty' });
      });
    return () => {
      alive = false;
    };
  }, [songId, mode, level]);

  const inTab = !!embedded;
  useEffect(() => {
    // The sounds are only for playing: the Songs tab's start screen makes none.
    if (inTab) return;
    prepareSfx();
    return () => releaseSfx();
  }, [inTab]);

  if (loaded.status === 'ready') return <GapGame boot={loaded.boot} autoPlay={autoPlay} embedded={embedded} focused={focused} onBack={onBack} />;
  return (
    <View style={styles.center}>
      {embedded ? null : <StatusBar style="light" />}
      {loaded.status === 'loading' ? (
        <ActivityIndicator color={R.textSecondary} accessibilityLabel="Loading" />
      ) : (
        <>
          <Text style={styles.emptyText}>No songs yet</Text>
          <SquishPressable onPress={embedded ? embedded.onAddSongs : onBack} accessibilityRole="button" style={styles.emptyButton}>
            <Text style={styles.emptyButtonLabel}>{embedded ? 'Add songs' : 'Back to Songs'}</Text>
          </SquishPressable>
        </>
      )}
    </View>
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
  const [mode, setMode] = useState(boot.mode);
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

  // The best scores are read again whenever the start screen comes back (a round may have set one), and when the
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
  const video = playsWithVideo(song);
  // Listen needs a video: for a song without one the mode shown (and played) is Read; the stored choice stays.
  const shownMode: GapMode = mode === 'listen' && !video ? 'read' : mode;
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
  const pickMode = (next: GapMode) => {
    setMode(next);
    void setGapMode(next).catch(() => undefined);
  };
  const pickLevel = (next: GapLevel) => {
    setLevel(next);
    void setGapLevel(next).catch(() => undefined);
  };

  const play = () => {
    if (embedded) {
      embedded.onPlay({ songId: song.songId, mode: shownMode, level });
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
        mode={shownMode}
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
        mode={shownMode}
        level={level}
        gaps={gaps}
        onSelect={pickSong}
        onMode={pickMode}
        onLevel={pickLevel}
        onPlay={play}
        onSettings={() => setSheet(true)}
        onClose={embedded ? undefined : onBack}
        topInset={embedded ? 0 : insets.top}
        bottomInset={embedded ? 0 : insets.bottom}
      />
      {sheet ? (
        <GapSettingsSheet
          wait={settings.wait}
          furigana={settings.furigana}
          sound={settings.sound}
          volume={settings.volume}
          onWait={settings.setWait}
          onFurigana={settings.setFurigana}
          onSound={settings.setSound}
          onVolume={settings.setVolume}
          onTiming={null}
          onClose={() => setSheet(false)}
          bottomInset={insets.bottom}
          reduceMotion={reduceMotion}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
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
