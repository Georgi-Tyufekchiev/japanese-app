import * as Haptics from 'expo-haptics';
import { useMemo, useState, useSyncExternalStore, type ReactElement } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { SearchField } from '@/components/SearchField';
import { SectionTitle } from '@/components/SectionTitle';
import { AlbumCover } from '@/components/songs/AlbumCover';
import { LEAD_WIDTH } from '@/components/songs/SongLead';
import { PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { loadStarter } from '@/services/songStarter';
import { groupSongs, type GroupableSong, type GroupedSong, type SongGroup } from '@/utils/songGroups';

/** Up to here every album stands open and there is no search: the list is short enough to look through. */
const SHORT_LIST = 12;

/** Which albums the learner opened or closed, for all lists of the Songs tab, while the app runs. */
let toggled: ReadonlyMap<string, boolean> = new Map();
const watchers = new Set<() => void>();
/** Always a new map: the React Compiler draws again only for a value that is another one. */
function setToggled(next: ReadonlyMap<string, boolean>): void {
  toggled = next;
  for (const changed of watchers) changed();
}
const watchToggled = (changed: () => void) => {
  watchers.add(changed);
  return () => void watchers.delete(changed);
};
const getToggled = () => toggled;
/** For tests. */
export const forgetToggledAlbums = (): void => setToggled(new Map());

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
  /** At the right of the list's heading ("Add albums"). */
  action?: { label: string; accessibilityLabel?: string; onPress: () => void };
  /** Under the list's heading: how it is ordered, what can be done to all of it. */
  tools?: ReactElement | null;
  /** The search box stands at the top, however short the list (the Library). */
  searchFirst?: boolean;
  /** This song's album opens by itself (the song picked for the gap game). */
  openAt?: number;
  /** One list in the order the songs come in, with no albums (the search still finds by album). */
  flat?: boolean;
}

const plural = (n: number): string => `${n} ${n === 1 ? 'song' : 'songs'}`;

/**
 * The learner's songs by album (docs/songs.md 15), under a heading: a search box for a long list, and album rows (cover,
 * name, artist · year · songs) that open and close; the open one's row stays on top.
 */
export function SongSections<T extends GroupableSong>({ songs, idOf, renderSong, header, action, tools, searchFirst = false, openAt, flat }: SongSectionsProps<T>) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const openedOrClosed = useSyncExternalStore(watchToggled, getToggled);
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
    searching || single || (openedOrClosed.get(group.key) ?? (short || (openAt !== undefined && group.songs.some(({ song }) => idOf(song) === openAt))));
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
    setToggled(new Map(toggled).set(group.key, !open));
  };

  const search =
    songs.length > 0 && (searchFirst || !short) ? (
      <SearchField value={query} onChangeText={setQuery} placeholder="Song, artist or album" label="Search songs" />
    ) : null;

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
          {searchFirst ? search : null}
          {header}
          {searchFirst ? null : search}
          {songs.length > 0 ? (
            <View style={styles.heading}>
              <SectionTitle style={styles.headingTitle}>{single || flat ? 'Songs' : 'Albums'}</SectionTitle>
              {action ? (
                <Pressable
                  onPress={action.onPress}
                  accessibilityRole="button"
                  accessibilityLabel={action.accessibilityLabel ?? action.label}
                  style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                >
                  <Text style={[styles.actionLabel, { color: colors.indigoText }]}>{action.label}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {tools}
        </View>
      }
      ListEmptyComponent={songs.length === 0 ? undefined : <Text style={[styles.none, { color: colors.textSecondary }]}>No songs found</Text>}
      renderSectionHeader={({ section: { group, open } }) => {
        if (single || flat) return null;
        const facts = [group.artist, group.year, plural(group.songs.length)].filter((fact) => fact !== null).join(' · ');
        return (
          <ListRow
            title={group.title}
            detail={facts}
            leading={<AlbumCover videoId={group.coverId} side={LEAD_WIDTH} colors={colors} />}
            expanded={open}
            // a search holds them all open
            onPress={searching ? undefined : () => toggle(group, open)}
            accessibilityLabel={`${group.title}, ${facts.replaceAll(' · ', ', ')}`}
            style={{ backgroundColor: colors.background }}
          />
        );
      }}
      renderItem={({ item }) => renderSong(item.song, { n: item.n, underHeader: !single && !flat })}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  top: {
    gap: Spacing.md,
    paddingTop: Spacing.md,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
    // its rows follow closely
    marginBottom: -Spacing.ms,
  },
  headingTitle: {
    flex: 1,
  },
  action: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  actionLabel: {
    ...TextStyles.rowDetail,
  },
  none: {
    ...TextStyles.body,
    paddingVertical: Spacing.lg,
    textAlign: 'center',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
