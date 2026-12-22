import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { EighthNote, Ellipsis, Gamepad2, Languages, Link, Plus, Trash, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { StarterPanel } from '@/components/songs/StarterPanel';
import { TranslationPanel } from '@/components/songs/TranslationPanel';
import { Fonts, IconSize, imageOutline, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { loadReelSong } from '@/services/db/songImport';
import { deleteSong, listSongs, type Song } from '@/services/db/songs';
import { songsWithGaps, songsWithMachineTranslation, songsWithTranslation } from '@/services/db/songTranslations';
import { getWordKnowledge } from '@/services/db/wordStates';
import { BUSY_MESSAGE, findTranslations, MACHINE_DOWNLOAD_MESSAGE } from '@/services/songBatch';
import { correctStarterNames, loadStarter } from '@/services/songStarter';
import { newTrackCount } from '@/utils/songStarter';

const THUMB_WIDTH = 96;
const THUMB_HEIGHT = 54;

const thumbnailUrl = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

/** How many different words of the song's lines the learner has not met yet (knowledge 'new'). */
async function countNewWords(songId: number): Promise<number | null> {
  const song = await loadReelSong(songId);
  if (!song) return null;
  const ids = new Set<number>();
  for (const line of song.lines) for (const piece of line.pieces) if (piece.wordId !== null) ids.add(piece.wordId);
  const knowledge = await getWordKnowledge([...ids]);
  let count = 0;
  for (const id of ids) if (knowledge.get(id) === 'new') count += 1;
  return count;
}

type SheetMode = 'menu' | 'remove' | 'translation';

/** The songs that have a translation, which of those have only a machine one, and which miss lines a new look may find. */
interface Translated {
  all: Set<number>;
  machine: Set<number>;
  gaps: Set<number>;
}

async function readTranslated(): Promise<Translated> {
  const all = await songsWithTranslation();
  const machine = await songsWithMachineTranslation().catch(() => new Set<number>());
  const gaps = await songsWithGaps().catch(() => new Set<number>());
  return { all, machine, gaps };
}

/** The Library tab of the Songs tab (docs/songs.md 15): add a song or albums, find translations, change a song's video, remove one. */
export function SongsLibrary() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [newWords, setNewWords] = useState<ReadonlyMap<number, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [menuSong, setMenuSong] = useState<Song | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mode, setMode] = useState<SheetMode>('menu');
  const [removing, setRemoving] = useState(false);
  const [translated, setTranslated] = useState<ReadonlySet<number>>(new Set());
  const [machineOnly, setMachineOnly] = useState<ReadonlySet<number>>(new Set());
  const [withGaps, setWithGaps] = useState<ReadonlySet<number>>(new Set());
  const setTranslations = (found: Translated) => {
    setTranslated(found.all);
    setMachineOnly(found.machine);
    setWithGaps(found.gaps);
  };
  const [starterOpen, setStarterOpen] = useState(false);
  // "Find translations" for every song that needs one: where it is ("3 / 12"), and how it ended.
  const [finding, setFinding] = useState<{ index: number; total: number } | null>(null);
  const [findNote, setFindNote] = useState<string | null>(null);
  const stopFinding = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopFinding.current = true;
    };
  }, []);
  const starter = useMemo(() => {
    try {
      return loadStarter();
    } catch {
      return { version: 1, albums: [] };
    }
  }, []);
  // What the menu asked for, done once the sheet has closed (a screen is never pushed under an open sheet).
  const afterClose = useRef<(() => void) | null>(null);

  const load = useCallback(() => {
    let active = true;
    correctStarterNames()
      .then(() => listSongs())
      .then((rows) => {
        if (!active) return;
        setSongs(rows);
        setError(null);
        readTranslated()
          .then((found) => {
            if (active) setTranslations(found);
          })
          .catch(() => undefined);
        // The counts follow the rows: the first load may redo a song's breakdown after a dictionary change.
        for (const song of rows) {
          countNewWords(song.id)
            .then((count) => {
              if (active && count !== null) setNewWords((prev) => new Map(prev).set(song.id, count));
            })
            .catch(() => undefined);
        }
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, []);
  useFocusEffect(load);

  const openMenu = (song: Song) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMenuSong(song);
    setMode('menu');
    setSheetOpen(true);
  };
  const closeSheet = () => setSheetOpen(false);

  const editVideo = (song: Song) => {
    afterClose.current = () => router.push({ pathname: '/songs/add', params: { songId: String(song.id) } });
    closeSheet();
  };

  const playGaps = (song: Song) => {
    afterClose.current = () => router.push({ pathname: '/gaps', params: { songId: String(song.id) } });
    closeSheet();
  };

  const remove = (song: Song) => {
    setRemoving(true);
    deleteSong(song.id)
      .then(() => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setSongs((prev) => (prev ? prev.filter((s) => s.id !== song.id) : prev));
        closeSheet();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setRemoving(false));
  };

  const none = songs !== null && songs.length === 0;
  const addedIds = useMemo(() => new Set((songs ?? []).map((s) => s.lrclibId)), [songs]);
  const toAdd = newTrackCount(starter, addedIds);
  // A song with only a machine translation is looked up again for a human one, one with missing lines for the rest.
  const toLookUp = (songs ?? []).filter((s) => !translated.has(s.id) || machineOnly.has(s.id) || withGaps.has(s.id));

  const findAll = () => {
    if (finding) {
      stopFinding.current = true;
      return;
    }
    const ids = toLookUp.map((s) => s.id);
    if (ids.length === 0) return;
    stopFinding.current = false;
    setFindNote(null);
    setFinding({ index: 0, total: ids.length });
    findTranslations(ids, {
      isCancelled: () => stopFinding.current,
      onProgress: (p) => {
        if (alive.current) setFinding(p);
      },
    })
      .then((report) => {
        if (!alive.current) return;
        setFinding(null);
        setFindNote(
          report.busy
            ? BUSY_MESSAGE
            : report.offline
              ? 'No connection. Try again when you’re online.'
              : report.machineNotDownloaded
                ? MACHINE_DOWNLOAD_MESSAGE
                : report.found < report.done
                  ? `${report.found} of ${report.done} had a translation`
                  : null,
        );
        return readTranslated().then((found) => {
          if (alive.current) setTranslations(found);
        });
      })
      .catch(() => {
        if (alive.current) setFinding(null);
      });
  };

  const header = (
    <View style={styles.header}>
      <FilledButton label="Add a song" icon={Plus} onPress={() => router.push('/songs/add')} />
      {toAdd > 0 ? (
        <TextAction
          label="Add TWICE albums"
          fact={`${toAdd} not added`}
          onPress={() => setStarterOpen(true)}
        />
      ) : null}
      {toLookUp.length > 0 ? (
        <TextAction
          label={finding ? 'Stop' : 'Find translations'}
          fact={finding ? `${finding.index} / ${finding.total}` : `${toLookUp.length} ${toLookUp.length === 1 ? 'song' : 'songs'}`}
          onPress={findAll}
        />
      ) : null}
      {findNote ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
          {findNote}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {songs === null && !error ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" />
        </View>
      ) : (
        <FlatList
          data={songs ?? []}
          keyExtractor={(song) => String(song.id)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          ListEmptyComponent={
            none ? <Text style={[styles.empty, { color: colors.textSecondary }]}>No songs yet</Text> : undefined
          }
          renderItem={({ item }) => (
            <SongRow
              song={item}
              newWords={newWords.get(item.id)}
              translated={translated.has(item.id)}
              machine={machineOnly.has(item.id)}
              isDark={isDark}
              onPlay={() => router.push({ pathname: '/reels', params: { songId: String(item.id) } })}
              onMenu={() => openMenu(item)}
            />
          )}
        />
      )}

      <BottomSheet
        visible={sheetOpen}
        title={mode === 'remove' ? 'Remove song' : mode === 'translation' ? 'Translation' : (menuSong?.title ?? 'Song')}
        onClose={closeSheet}
        onDismiss={() => {
          const next = afterClose.current;
          afterClose.current = null;
          next?.();
        }}
      >
        {menuSong && mode === 'menu' ? (
          <View style={styles.sheetBody}>
            <SheetRow icon={Gamepad2} label="Gap game" onPress={() => playGaps(menuSong)} />
            <SheetRow icon={Link} label="Video link" onPress={() => editVideo(menuSong)} />
            <SheetRow icon={Languages} label="Translation" onPress={() => setMode('translation')} />
            <SheetRow icon={Trash} label="Remove song" onPress={() => setMode('remove')} />
          </View>
        ) : null}
        {menuSong && mode === 'translation' ? (
          <TranslationPanel
            key={menuSong.id}
            songId={menuSong.id}
            onChanged={() =>
              readTranslated()
                .then(setTranslations)
                .catch(() => undefined)
            }
          />
        ) : null}
        {menuSong && mode === 'remove' ? (
          <View style={styles.sheetBody}>
            <Text style={[styles.sheetNote, { color: colors.text }]}>Its list and saved lines stay.</Text>
            <View style={styles.sheetButtons}>
              <FilledButton label="Cancel" variant="outline" onPress={closeSheet} style={styles.sheetButton} />
              <FilledButton
                label="Remove"
                disabled={removing}
                onPress={() => remove(menuSong)}
                style={styles.sheetButton}
              />
            </View>
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet visible={starterOpen} title="Add TWICE albums" onClose={() => setStarterOpen(false)}>
        {starterOpen ? (
          <StarterPanel
            list={starter}
            addedLrclibIds={addedIds}
            onChanged={() => load()}
            onClose={() => setStarterOpen(false)}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

function SongRow({
  song,
  newWords,
  translated,
  machine,
  isDark,
  onPlay,
  onMenu,
}: {
  song: Song;
  newWords: number | undefined;
  translated: boolean;
  /** The translation is a machine one: EN carries the amber ✦. */
  machine: boolean;
  isDark: boolean;
  onPlay: () => void;
  onMenu: () => void;
}) {
  const { colors } = useTheme();
  const facts = [
    newWords === undefined ? null : `${newWords} new ${newWords === 1 ? 'word' : 'words'}`,
    song.videoId ? null : 'No video',
    translated ? 'EN' : null,
  ].filter((fact): fact is string => fact !== null);
  const label = [song.title, song.artist, ...facts.map((f) => (f === 'EN' ? (machine ? 'English machine translation' : 'English translation') : f))].filter(Boolean).join(', ');
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Pressable
        onPress={onPlay}
        onLongPress={onMenu}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Plays this song’s reels"
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        {song.videoId ? (
          <Image
            source={{ uri: thumbnailUrl(song.videoId) }}
            accessible={false}
            style={[styles.thumb, { backgroundColor: colors.surface }, imageOutline(isDark)]}
          />
        ) : (
          <View style={[styles.thumb, styles.thumbPlaceholder, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <EighthNote color={colors.textSecondary} size={IconSize.lg} />
          </View>
        )}
        <View style={styles.rowText}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {song.title}
          </Text>
          {song.artist ? (
            <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>
              {song.artist}
            </Text>
          ) : null}
          {facts.length > 0 ? (
            <Text style={[styles.detail, styles.numbers, { color: colors.textSecondary }]}>
              {facts.join(' · ')}
              {translated && machine ? <Text style={{ color: colors.amberText }}> ✦</Text> : null}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        onPress={onMenu}
        accessibilityRole="button"
        accessibilityLabel={`${song.title} menu`}
        style={({ pressed }) => [styles.menuButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Ellipsis color={colors.textSecondary} size={IconSize.md} />
      </Pressable>
    </View>
  );
}

/** A quiet text action under the header buttons: "Find translations · 5 songs". */
function TextAction({ label, fact, onPress }: { label: string; fact: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${fact}`}
      style={({ pressed }) => [styles.textAction, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.textActionLabel, { color: colors.indigoText }]}>{label}</Text>
      <Text style={[styles.textActionFact, { color: colors.textSecondary }]}>{fact}</Text>
    </Pressable>
  );
}

function SheetRow({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.sheetRow, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Icon color={colors.textSecondary} size={IconSize.md} />
      <Text style={[styles.sheetRowLabel, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  header: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  textAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    minHeight: 44,
  },
  textActionLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  textActionFact: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    paddingVertical: Spacing.lg,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    // two targets side by side: 8 apart
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  thumb: {
    width: THUMB_WIDTH,
    height: THUMB_HEIGHT,
    borderRadius: Radius.sm,
  },
  thumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
  menuButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
  },
  sheetRowLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
  },
  sheetNote: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  sheetButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sheetButton: {
    flex: 1,
  },
});
