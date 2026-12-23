import * as Haptics from 'expo-haptics';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useMemo, useState, type ReactElement } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { SearchField } from '@/components/SearchField';
import { AlbumCover } from '@/components/songs/AlbumCover';
import { LEAD_WIDTH } from '@/components/songs/SongLead';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { loadStarter } from '@/services/songStarter';
import { groupSongs, type GroupableSong, type GroupedSong, type SongGroup } from '@/utils/songGroups';

/** Up to here every album stands open and there is no search: the list is short enough to look through. */
const SHORT_LIST = 12;

/** Which albums the learner opened or closed, for all lists of the Songs tab, while the app runs. */
const toggled = new Map<string, boolean>();
/** For tests. */
export const forgetToggledAlbums = (): void => toggled.clear();

/** How a row stands in its group. */
export interface RowPlace {
  /** The number on the album; null: not on a known album. */
  n: number | null;
  /** A header above the row already names the artist. */
  underHeader: boolean;
}

interface SongSectionsProps<T extends GroupableSong> {
  songs: readonly T[];
  idOf: (song: T) => number;
  renderSong: (song: T, place: RowPlace) => ReactElement;
  /** Above the search box. */
  header?: ReactElement;
  /** In place of the list when there are no songs at all. */
  empty?: ReactElement;
  /** An always-dark screen gives its own. */
  colors?: ThemeColors;
  /** This song's album opens by itself (the song picked for the gap game). */
  openAt?: number;
  /** One list in the order the songs come in, with no albums (the search still finds by album). */
  flat?: boolean;
}

const plural = (n: number): string => `${n} ${n === 1 ? 'song' : 'songs'}`;

/** The learner's songs by album (docs/songs.md 15): a search box, and albums that open and close; the open one's title stays on top. */
export function SongSections<T extends GroupableSong>({ songs, idOf, renderSong, header, empty, colors: own, openAt, flat }: SongSectionsProps<T>) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  const [query, setQuery] = useState('');
  const [, redraw] = useState(0);
  const starter = useMemo(() => {
    try {
      return loadStarter();
    } catch {
      return { version: 1, albums: [] };
    }
  }, []);
  const groups = useMemo(() => groupSongs(songs, starter, query), [songs, starter, query]);
  const searching = query.trim() !== '';
  const short = songs.length <= SHORT_LIST;
  const single = !searching && groups.length === 1;
  const isOpen = (group: SongGroup<T>): boolean =>
    searching || single || (toggled.get(group.key) ?? (short || (openAt !== undefined && group.songs.some(({ song }) => idOf(song) === openAt))));
  let sections = groups.map((group) => ({ group, open: isOpen(group), data: isOpen(group) ? group.songs : [] }));
  if (flat) {
    const found = new Set(groups.flatMap((group) => group.songs.map(({ song }) => song)));
    // No album number: it would say nothing out of the album's order, so each row shows its video's picture.
    const data = songs.filter((song) => found.has(song)).map((song) => ({ song, n: null }));
    const all: SongGroup<T> = { key: 'all', title: '', artist: null, year: null, coverId: null, songs: data };
    sections = data.length > 0 ? [{ group: all, open: true, data }] : [];
  }

  const toggle = (group: SongGroup<T>, open: boolean) => {
    void Haptics.selectionAsync();
    toggled.set(group.key, !open);
    redraw((n) => n + 1);
  };

  return (
    <SectionList<GroupedSong<T>, (typeof sections)[number]>
      sections={sections}
      keyExtractor={({ song }) => String(idOf(song))}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      stickySectionHeadersEnabled
      initialNumToRender={16}
      ListHeaderComponent={
        <View style={styles.top}>
          {header}
          {short ? null : <SearchField value={query} onChangeText={setQuery} placeholder="Song, artist or album" label="Search songs" colors={own} />}
        </View>
      }
      ListEmptyComponent={songs.length === 0 ? empty : <Text style={[styles.none, { color: colors.textSecondary }]}>No songs found</Text>}
      renderSectionHeader={({ section: { group, open } }) => {
        if (single || flat) return null;
        const facts = [group.artist, group.year, plural(group.songs.length)].filter((fact) => fact !== null).join(' · ');
        const Chevron = open ? ChevronDown : ChevronRight;
        return (
          <Pressable
            onPress={() => toggle(group, open)}
            disabled={searching}
            accessibilityRole="button"
            accessibilityLabel={`${group.title}, ${facts.replaceAll(' · ', ', ')}`}
            accessibilityState={{ expanded: open }}
            style={({ pressed }) => [styles.album, { backgroundColor: colors.background, borderBottomColor: colors.border }, pressed && styles.pressed]}
          >
            <AlbumCover videoId={group.coverId} side={LEAD_WIDTH} colors={colors} />
            <View style={styles.albumText}>
              <Text style={[styles.albumTitle, { color: colors.text }]} numberOfLines={1}>
                {group.title}
              </Text>
              <Text style={[styles.albumFacts, { color: colors.textSecondary }]} numberOfLines={1}>
                {facts}
              </Text>
            </View>
            {searching ? null : <Chevron color={colors.textSecondary} size={IconSize.md} />}
          </Pressable>
        );
      }}
      renderItem={({ item }) => renderSong(item.song, { n: item.n, underHeader: !single && !flat })}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  top: {
    gap: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  none: {
    paddingVertical: Spacing.lg,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  album: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 64,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  albumText: {
    flex: 1,
    gap: 2,
  },
  albumTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: 25,
  },
  albumFacts: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
});
