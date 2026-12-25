import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Bookmark, Heart, Play, Shuffle } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ErrorView, LoadingView } from '@/components/StateView';
import { AlbumCover } from '@/components/songs/AlbumCover';
import { FindTranslations, useFindTranslations } from '@/components/songs/FindTranslations';
import { NoSongs } from '@/components/songs/NoSongs';
import { SongLead } from '@/components/songs/SongLead';
import { SongSections } from '@/components/songs/SongSections';
import { StarterPanel } from '@/components/songs/StarterPanel';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getReelsSongOrder, setReelsSongOrder, type ReelsSongOrder } from '@/services/db/deviceState';
import { countLikedLines } from '@/services/db/likedLines';
import { myWordIdsAmong } from '@/services/db/myWords';
import { getSavedLines } from '@/services/db/savedLines';
import { loadReelSong } from '@/services/db/songImport';
import { listSongs, type Song } from '@/services/db/songs';
import { getWordKnowledge } from '@/services/db/wordStates';
import { correctStarterNames, loadStarter } from '@/services/songStarter';
import { songTitleOnly } from '@/utils/reelsView';
import { newTrackCount, songArt } from '@/utils/songStarter';
import { groupSavedLines } from '@/utils/savedLines';
import { countSongWords, easierFirst, percentKnown, type SongWords } from '@/utils/songReach';

/**
 * One read of every song's lines, for both: how many of their words are in My words ("saved"), and how many of each
 * song's the learner knows. null: could not be read.
 */
async function readWords(songs: readonly Song[]): Promise<{ saved: number | null; words: Map<number, SongWords> | null }> {
  const reels = await Promise.all(songs.map((s) => loadReelSong(s.id)));
  const ids = new Set<number>();
  for (const reel of reels) {
    if (!reel) continue;
    for (const line of reel.lines) for (const piece of line.pieces) if (piece.wordId !== null) ids.add(piece.wordId);
  }
  const [saved, knowledge] = await Promise.all([
    myWordIdsAmong([...ids])
      .then((mine) => mine.size)
      .catch(() => null),
    getWordKnowledge([...ids]).catch(() => null),
  ]);
  const words = knowledge && new Map(songs.map((s, i) => [s.id, countSongWords(reels[i]?.lines ?? [], knowledge)]));
  return { saved, words };
}

const ORDERS = [
  { key: 'album', label: 'By album' },
  { key: 'easier', label: 'Easier first' },
] as const;

const ABOUT_ORDER = 'Counts how many of a song’s words you know. A repeated chorus counts once. Grammar and speed are not counted.';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The Reels part of the Songs tab (docs/songs.md 15): one song up front ("Play this song"), Mix all songs, then the songs
 * by album, each with its own reels. With one song there is nothing to mix: only Play this song, as the button.
 */
export function ReelsHome() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [words, setWords] = useState<ReadonlyMap<number, SongWords> | null>(null);
  // the words were looked at (read or not): the song up front waits for that, so it does not change once shown
  const [wordsRead, setWordsRead] = useState(false);
  // null: not read yet
  const [order, setOrder] = useState<ReelsSongOrder | null>(null);
  const reading = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [albumsOpen, setAlbumsOpen] = useState(false);
  const [savedLines, setSavedLines] = useState(0);
  const [likedLines, setLikedLines] = useState(0);
  const starter = useMemo(() => {
    try {
      return loadStarter();
    } catch {
      return { version: 1, albums: [] };
    }
  }, []);
  const addedIds = useMemo(() => new Set((songs ?? []).map((s) => s.lrclibId)), [songs]);
  const finder = useFindTranslations();
  const refreshTranslated = finder.refresh;

  useEffect(() => {
    getReelsSongOrder()
      .catch((): ReelsSongOrder => 'album')
      .then(setOrder);
  }, []);

  const load = useCallback(() => {
    let active = true;
    correctStarterNames()
      .then(() => listSongs())
      .then((rows) => {
        if (!active) return;
        setSongs(rows);
        setError(null);
        const read = ++reading.current;
        // The translations first: they settle ties, and the list must not move again once it is shown.
        refreshTranslated()
          .then(() => readWords(rows))
          .then((found) => {
            // a newer read (songs being added) wins
            if (!active || read !== reading.current) return;
            setSaved(found.saved);
            setWords(found.words);
          })
          .catch(() => undefined)
          .finally(() => {
            if (active) setWordsRead(true);
          });
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, [refreshTranslated]);
  useFocusEffect(load);
  // Read on each return: a line liked or saved in Reels or the gap game counts at once.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      countLikedLines()
        .then((count) => {
          if (active) setLikedLines(count);
        })
        .catch(() => undefined);
      getSavedLines()
        .then((lines) => {
          if (active) setSavedLines(groupSavedLines(lines).length);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  if (songs === null) {
    return error ? <ErrorView text={error} onRetry={() => void load()} /> : <LoadingView />;
  }

  // Over both: the first songs arrive while it is still open, and it says how that went.
  const albums = (
    <BottomSheet visible={albumsOpen} title="Add albums" onClose={() => setAlbumsOpen(false)}>
      {albumsOpen ? <StarterPanel list={starter} addedLrclibIds={addedIds} onChanged={() => load()} onClose={() => setAlbumsOpen(false)} /> : null}
    </BottomSheet>
  );

  if (songs.length === 0) {
    return (
      <>
        <NoSongs onAddAlbums={starter.albums.length > 0 ? () => setAlbumsOpen(true) : undefined} onAddSong={() => router.push('/songs/add')} />
        {albums}
      </>
    );
  }

  const facts = [plural(songs.length, 'song', 'songs'), saved ? plural(saved, 'saved word', 'saved words') : null].filter(
    (fact): fact is string => fact !== null,
  );

  // Songs with no English at all; the Library looks for the lines that are missing in others.
  const bare = finder.known ? songs.filter((song) => !finder.translated.all.has(song.id)) : [];

  // Offered once every song's words are read and at least one is known: until then, and without, the list is by album.
  const counted = words && songs.every((s) => words.has(s.id)) ? words : null;
  const offered = order !== null && counted !== null && songs.some((s) => (counted.get(s.id)?.known ?? 0) > 0);
  const easier = offered && order === 'easier';
  const listed = easier ? easierFirst(songs, (s) => counted.get(s.id), (s) => finder.translated.all.has(s.id)) : songs;

  const choose = (next: ReelsSongOrder) => {
    setOrder(next);
    setReelsSongOrder(next).catch(() => undefined);
  };

  // Up front: the song whose words the learner knows best, else the one added last.
  const next = offered
    ? easierFirst(songs, (song) => counted.get(song.id), (song) => finder.translated.all.has(song.id))[0]
    : songs.reduce((last, song) => (song.addedAt > last.addedAt ? song : last));
  const caption = offered ? 'Easiest now' : 'Newest';
  const nextTitle = songTitleOnly(next.artist, next.title);
  const play = (song: Song) => router.push({ pathname: '/reels', params: { songId: String(song.id) } });

  // One song: nothing to mix, so the one action is the button and the song up front only names it.
  const single = songs.length === 1;
  const lead = (
    <>
      <AlbumCover videoId={songArt(starter, next).coverId ?? next.videoId} side={COVER} colors={colors} />
      <View style={styles.nextText}>
        <Text style={[styles.caption, { color: colors.amberText }]}>{caption}</Text>
        <Text style={[styles.nextTitle, { color: colors.text }]}>{nextTitle}</Text>
        {next.artist ? <Text style={[styles.artist, { color: colors.textSecondary }]}>{next.artist}</Text> : null}
        {single ? null : (
          <View style={styles.playThis}>
            <Play color={colors.indigoText} size={IconSize.sm} />
            <Text style={[styles.playThisLabel, { color: colors.indigoText }]}>{PLAY_THIS}</Text>
          </View>
        )}
      </View>
    </>
  );
  const leadLabel = [`${caption}: ${nextTitle}`, next.artist].filter(Boolean).join(', ');

  const header = (
    <View style={styles.header}>
      {!wordsRead ? (
        <View style={styles.next} />
      ) : single ? (
        <View style={styles.next} accessible accessibilityLabel={leadLabel}>
          {lead}
        </View>
      ) : (
        <Pressable
          onPress={() => play(next)}
          accessibilityRole="button"
          accessibilityLabel={`${leadLabel}, ${PLAY_THIS}`}
          style={({ pressed }) => [styles.next, pressed && styles.pressed]}
        >
          {lead}
        </Pressable>
      )}
      <FilledButton
        label={single ? PLAY_THIS : 'Mix all songs'}
        icon={single ? Play : Shuffle}
        accessibilityLabel={`${single ? PLAY_THIS : 'Mix all songs'}, ${facts.join(', ')}`}
        onPress={() => (single ? play(next) : router.push('/reels'))}
      />
      <Text style={[styles.facts, { color: colors.textSecondary }]}>{facts.join(' · ')}</Text>
      {likedLines > 0 || savedLines > 0 ? (
        <View>
          {likedLines > 0 ? <ListRow icon={Heart} title="Liked" value={likedLines} onPress={() => router.push('/songs/liked' as Href)} last={savedLines === 0} /> : null}
          {savedLines > 0 ? <ListRow icon={Bookmark} title="Saved lines" value={savedLines} onPress={() => router.push(routes.savedLines())} last /> : null}
        </View>
      ) : null}
    </View>
  );

  const tools = (
    <>
      {offered ? (
        <View style={styles.order}>
          <SegmentedControl segments={ORDERS} selected={order} onSelect={choose} accessibilityLabel="Song order" style={styles.orderControl} />
          <InfoButton title="Easier first" text={ABOUT_ORDER} accessibilityLabel="About this order" />
        </View>
      ) : null}
      <FindTranslations songs={bare} finder={finder} />
    </>
  );
  const toAdd = newTrackCount(starter, addedIds);

  return (
    <>
      <SongSections
        songs={listed}
        flat={easier}
        idOf={(song) => song.id}
        header={header}
        tools={tools}
        action={toAdd > 0 ? { label: 'Add albums', accessibilityLabel: `Add albums, ${toAdd} not added`, onPress: () => setAlbumsOpen(true) } : undefined}
        renderSong={(song, { n, underHeader }) => {
          const title = songTitleOnly(song.artist, song.title);
          const count = easier ? counted.get(song.id) : undefined;
          const percent = count ? percentKnown(count) : null;
          const known = count ? (percent === null ? 'Not enough data' : `${percent}% known`) : null;
          const facts = [underHeader ? null : song.artist || null, known, song.videoId ? null : 'No video'].filter((fact) => fact !== null);
          return (
            <ListRow
              title={title}
              detail={facts.join(' · ')}
              leading={<SongLead n={n} videoId={song.videoId} colors={colors} />}
              onPress={() => play(song)}
              accessibilityLabel={[title, song.artist, known?.replace('%', ' percent'), song.videoId ? null : 'No video'].filter(Boolean).join(', ')}
              accessibilityHint="Plays this song’s reels"
            />
          );
        }}
      />
      {albums}
    </>
  );
}

// Also the height of the song up front, held while the words are read: its four lines fit in it.
const COVER = 96;
const PLAY_THIS = 'Play this song';

const styles = StyleSheet.create({
  header: {
    gap: Spacing.md,
    paddingTop: Spacing.sm,
  },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: COVER,
    marginBottom: Spacing.sm,
  },
  nextText: {
    flex: 1,
    gap: 2,
  },
  caption: {
    ...TextStyles.rowDetail,
  },
  nextTitle: {
    ...TextStyles.title,
  },
  artist: {
    ...TextStyles.rowDetail,
  },
  playThis: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  playThisLabel: {
    ...TextStyles.rowDetail,
    fontWeight: '600',
  },
  facts: {
    ...TextStyles.meta,
    marginTop: -Spacing.sm,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  order: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  orderControl: {
    flex: 1,
    justifyContent: 'flex-start',
    gap: Spacing.lg,
    borderBottomWidth: 0,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
