import { useFocusEffect, useRouter, type Href } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ellipsis, Gamepad2, Languages, Link, Plus, Trash } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { ListRow } from '@/components/ListRow';
import { LoadingView } from '@/components/StateView';
import { FindTranslations, TextAction, useFindTranslations } from '@/components/songs/FindTranslations';
import { NoSongs } from '@/components/songs/NoSongs';
import { SongLead } from '@/components/songs/SongLead';
import { SongSections, type RowPlace } from '@/components/songs/SongSections';
import { StarterPanel } from '@/components/songs/StarterPanel';
import { TranslationPanel } from '@/components/songs/TranslationPanel';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { loadReelSong } from '@/services/db/songImport';
import { deleteSong, listSongs, type Song } from '@/services/db/songs';
import { getWordKnowledge } from '@/services/db/wordStates';
import { loadSongRequests, useSongRequests, type SongRequestView } from '@/services/songRequests';
import { correctStarterNames, loadStarter } from '@/services/songStarter';
import { newTrackCount } from '@/utils/songStarter';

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

type SheetMode = 'menu' | 'translation';

/** What a row says while the PC is asked for the song's English (docs/songs.md 18). */
function pcFact({ state, done, total }: SongRequestView): string {
  if (state === 'failed') return 'PC: not done';
  return state === 'running' && total > 0 ? `PC: ${done} / ${total}` : 'PC: waiting';
}

/**
 * The Library tab of the Songs tab (docs/songs.md 15): search, add a song or albums, find translations, the songs by
 * album, and each song's menu (gap game, video link, translation, remove).
 */
export function SongsLibrary() {
  const router = useRouter();
  const { colors } = useTheme();
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [newWords, setNewWords] = useState<ReadonlyMap<number, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [menuSong, setMenuSong] = useState<Song | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mode, setMode] = useState<SheetMode>('menu');
  const finder = useFindTranslations();
  const { translated, refresh: refreshTranslated } = finder;
  const requests = useSongRequests((s) => s.songs);
  // The PC's English came in: the row gets its EN by itself.
  const arrivals = useSongRequests((s) => s.version);
  useEffect(() => {
    if (arrivals > 0) void refreshTranslated();
  }, [arrivals, refreshTranslated]);
  const [starterOpen, setStarterOpen] = useState(false);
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
        void refreshTranslated();
        void loadSongRequests().catch(() => undefined);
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
  }, [refreshTranslated]);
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
    deleteSong(song.id)
      .then(() => {
        // The PC hears that it is not wanted any more.
        void loadSongRequests().catch(() => undefined);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setSongs((prev) => (prev ? prev.filter((s) => s.id !== song.id) : prev));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(closeSheet);
  };

  const askRemove = (song: Song) => {
    Alert.alert(`Remove “${song.title}”?`, 'Its list and saved lines stay.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove(song) },
    ]);
  };

  const none = songs !== null && songs.length === 0;
  const addedIds = useMemo(() => new Set((songs ?? []).map((s) => s.lrclibId)), [songs]);
  const toAdd = newTrackCount(starter, addedIds);
  // A song with only a machine translation is looked up again for a human one, one with missing lines for the rest.
  const toLookUp = (songs ?? []).filter((s) => !translated.all.has(s.id) || translated.machine.has(s.id) || translated.gaps.has(s.id));

  const header = (
    <View>
      <ListRow title="Add a song" icon={Plus} onPress={() => router.push('/songs/add')} />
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
        <LoadingView />
      ) : none && !error ? (
        <NoSongs onAddAlbums={toAdd > 0 ? () => setStarterOpen(true) : undefined} onAddSong={() => router.push('/songs/add')} />
      ) : (
        <SongSections
          songs={songs ?? []}
          idOf={(song) => song.id}
          header={header}
          searchFirst
          action={toAdd > 0 ? { label: 'Add albums', accessibilityLabel: `Add albums, ${toAdd} not added`, onPress: () => setStarterOpen(true) } : undefined}
          tools={
            <>
              <FindTranslations songs={toLookUp} finder={finder} />
              <TextAction label="Prepare songs" fact="Offline" onPress={() => router.push('/ai-songs' as Href)} />
            </>
          }
          renderSong={(song, place) => (
            <SongRow
              song={song}
              place={place}
              newWords={newWords.get(song.id)}
              request={requests.get(song.id)}
              translated={translated.all.has(song.id) || translated.hints.has(song.id)}
              machine={translated.machine.has(song.id) || (translated.hints.has(song.id) && !translated.all.has(song.id))}
              onPlay={() => router.push({ pathname: '/reels', params: { songId: String(song.id) } })}
              onMenu={() => openMenu(song)}
            />
          )}
        />
      )}

      <BottomSheet
        visible={sheetOpen}
        title={mode === 'translation' ? 'Translation' : 'Song'}
        onClose={closeSheet}
        onDismiss={() => {
          const next = afterClose.current;
          afterClose.current = null;
          next?.();
        }}
      >
        {menuSong && mode === 'menu' ? (
          <View style={styles.sheetBody}>
            <SongName song={menuSong} />
            <View>
              <ListRow title="Gap game" icon={Gamepad2} onPress={() => playGaps(menuSong)} />
              <ListRow title="Video link" icon={Link} onPress={() => editVideo(menuSong)} />
              <ListRow title="Translation" icon={Languages} onPress={() => setMode('translation')} />
              <ListRow title="Remove song" icon={Trash} onPress={() => askRemove(menuSong)} chevron={false} last />
            </View>
          </View>
        ) : null}
        {menuSong && mode === 'translation' ? (
          <TranslationPanel
            key={menuSong.id}
            songId={menuSong.id}
            onChanged={() => void refreshTranslated()}
          />
        ) : null}
      </BottomSheet>

      <BottomSheet visible={starterOpen} title="Add albums" onClose={() => setStarterOpen(false)}>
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
  place,
  newWords,
  request,
  translated,
  machine,
  onPlay,
  onMenu,
}: {
  song: Song;
  place: RowPlace;
  newWords: number | undefined;
  request: SongRequestView | undefined;
  translated: boolean;
  /** The English is a machine's (Apple's or the PC's) with no human one: EN carries the amber ✦. */
  machine: boolean;
  onPlay: () => void;
  onMenu: () => void;
}) {
  const { colors } = useTheme();
  const facts = [
    newWords === undefined ? null : `${newWords} new ${newWords === 1 ? 'word' : 'words'}`,
    song.videoId ? null : 'No video',
    request ? pcFact(request) : null,
    // Last: the ✦ follows the line.
    translated ? 'EN' : null,
  ].filter((fact): fact is string => fact !== null);
  const label = [song.title, song.artist, ...facts.map((f) => (f === 'EN' ? (machine ? 'English machine translation' : 'English translation') : f))].filter(Boolean).join(', ');
  return (
    <ListRow
      title={song.title}
      titleNode={
        <>
          <Text style={[styles.title, { color: colors.text }]}>{song.title}</Text>
          {song.artist && !place.underHeader ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{song.artist}</Text> : null}
        </>
      }
      detail={facts.join(' · ')}
      detailSuffix={translated && machine ? <Text style={{ color: colors.amberText }}> ✦</Text> : null}
      leading={<SongLead n={place.n} videoId={song.videoId} colors={colors} />}
      onPress={onPlay}
      onLongPress={onMenu}
      chevron={false}
      accessibilityLabel={label}
      accessibilityHint="Plays this song’s reels"
      accessory={
        <Pressable
          onPress={onMenu}
          accessibilityRole="button"
          accessibilityLabel={`${song.title} menu`}
          style={({ pressed }) => [styles.menuButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Ellipsis color={colors.textSecondary} size={IconSize.md} />
        </Pressable>
      }
    />
  );
}

/** Which song a sheet is about, in full. */
function SongName({ song }: { song: Song }) {
  const { colors } = useTheme();
  return (
    <View>
      <Text style={[styles.title, { color: colors.text }]}>{song.title}</Text>
      {song.artist ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{song.artist}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  note: {
    ...TextStyles.rowDetail,
    paddingVertical: Spacing.sm,
  },
  title: {
    ...TextStyles.rowTitle,
  },
  detail: {
    ...TextStyles.rowDetail,
  },
  menuButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
});
