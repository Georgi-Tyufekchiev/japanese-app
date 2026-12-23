import { useFocusEffect, useRouter } from 'expo-router';
import { Play, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { SquishPressable } from '@/components/Motion';
import { SegmentedControl } from '@/components/SegmentedControl';
import { FindTranslations, useFindTranslations } from '@/components/songs/FindTranslations';
import { SongLead } from '@/components/songs/SongLead';
import { SongSections } from '@/components/songs/SongSections';
import { StarterPanel } from '@/components/songs/StarterPanel';
import { Gradient } from '@/components/songs/reels/Gradient';
import { R } from '@/components/songs/reels/palette';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getReelsSongOrder, setReelsSongOrder, type ReelsSongOrder } from '@/services/db/deviceState';
import { myWordIdsAmong } from '@/services/db/myWords';
import { loadReelSong } from '@/services/db/songImport';
import { listSongs, type Song } from '@/services/db/songs';
import { getWordKnowledge } from '@/services/db/wordStates';
import { correctStarterNames, loadStarter } from '@/services/songStarter';
import { songTitleOnly } from '@/utils/reelsView';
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

/** The Reels part of the Songs tab (docs/songs.md 15): Play reels (all songs mixed), then each song's own reels. */
export function ReelsHome() {
  const router = useRouter();
  const { colors } = useTheme();
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [words, setWords] = useState<ReadonlyMap<number, SongWords> | null>(null);
  // null: not read yet
  const [order, setOrder] = useState<ReelsSongOrder | null>(null);
  const reading = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [albumsOpen, setAlbumsOpen] = useState(false);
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
          .catch(() => undefined);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, [refreshTranslated]);
  useFocusEffect(load);

  if (songs === null) {
    return (
      <View style={styles.center}>
        {error ? (
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
            {error}
          </Text>
        ) : (
          <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" />
        )}
      </View>
    );
  }

  // Over both: the first songs arrive while it is still open, and it says how that went.
  const albums = (
    <BottomSheet visible={albumsOpen} title="Add albums" onClose={() => setAlbumsOpen(false)}>
      {albumsOpen ? <StarterPanel list={starter} addedLrclibIds={addedIds} onChanged={() => load()} onClose={() => setAlbumsOpen(false)} /> : null}
    </BottomSheet>
  );

  if (songs.length === 0) {
    const hasAlbums = starter.albums.length > 0;
    return (
      <>
        <View style={styles.center}>
          <Text style={[styles.empty, { color: colors.textSecondary }]}>No songs yet</Text>
          {hasAlbums ? <FilledButton label="Add albums" onPress={() => setAlbumsOpen(true)} /> : null}
          <FilledButton label="Add a song" icon={Plus} variant={hasAlbums ? 'outline' : undefined} onPress={() => router.push('/songs/add')} />
        </View>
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

  const header = (
    <>
      <SquishPressable
        onPress={() => router.push('/reels')}
        accessibilityRole="button"
        accessibilityLabel={`Play reels, ${facts.join(', ')}`}
        style={styles.hero}
      >
        <Gradient
          id="reelsHero"
          from={[0, 0]}
          to={[1, 1]}
          stops={[
            { offset: 0, color: R.indigoSoft },
            { offset: 1, color: R.background },
          ]}
        />
        {/* The card's padding lives in a plain row inside it, so the pressable only clips the gradient to the corners. */}
        <View style={styles.heroRow}>
          <View style={styles.heroPlay}>
            <Play color={R.onSolid} size={IconSize.lg} fill={R.onSolid} />
          </View>
          <View style={styles.heroText}>
            <Text style={styles.heroTitle}>Play reels</Text>
            <Text style={styles.heroFacts}>
              {facts.join(' · ')}
            </Text>
          </View>
        </View>
      </SquishPressable>
      {offered ? (
        <View style={styles.order}>
          <SegmentedControl segments={ORDERS} selected={order} onSelect={choose} accessibilityLabel="Song order" style={styles.orderControl} />
          <InfoButton title="Easier first" text={ABOUT_ORDER} accessibilityLabel="About this order" />
        </View>
      ) : null}
      <FindTranslations songs={bare} finder={finder} />
    </>
  );

  return (
    <>
      <SongSections
        songs={listed}
        flat={easier}
        idOf={(song) => song.id}
        header={header}
        renderSong={(song, { n, underHeader }) => {
          const title = songTitleOnly(song.artist, song.title);
          const count = easier ? counted.get(song.id) : undefined;
          const percent = count ? percentKnown(count) : null;
          const known = count ? (percent === null ? 'Not enough data' : `${percent}% known`) : null;
          const facts = [underHeader ? null : song.artist || null, known, song.videoId ? null : 'No video'].filter((fact) => fact !== null);
          return (
            <Pressable
              onPress={() => router.push({ pathname: '/reels', params: { songId: String(song.id) } })}
              accessibilityRole="button"
              accessibilityLabel={[title, song.artist, known?.replace('%', ' percent'), song.videoId ? null : 'No video'].filter(Boolean).join(', ')}
              accessibilityHint="Plays this song’s reels"
              style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <SongLead n={n} videoId={song.videoId} colors={colors} />
              <View style={styles.rowText}>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
                  {title}
                </Text>
                {facts.length > 0 ? (
                  <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>
                    {facts.join(' · ')}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
      {albums}
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  order: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  orderControl: {
    flex: 1,
  },
  hero: {
    overflow: 'hidden',
    borderRadius: Radius.lg,
    backgroundColor: R.background,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 112,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  heroPlay: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: R.indigoFill,
  },
  heroText: {
    flex: 1,
    gap: Spacing.xs,
  },
  heroTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    lineHeight: 36, // Hiragino's own line is taller than the box a single line gets: say it
    color: R.text,
  },
  heroFacts: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
    color: R.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
    fontVariant: ['tabular-nums'],
  },
});
