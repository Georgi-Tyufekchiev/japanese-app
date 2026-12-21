import { useFocusEffect, useRouter } from 'expo-router';
import {
  ChevronRight,
  Clapperboard,
  EighthNote,
  ListFilter,
  ScanText,
  Search,
  ListChecks,
  SquareCheck,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilterSheet } from '@/components/FilterSheet';
import type { Option } from '@/components/OptionSheet';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import {
  accentFill,
  Fonts,
  IconSize,
  jlptColor,
  PRESSED_OPACITY,
  Radius,
  SECTION_TITLE_STYLE,
  Spacing,
  Type,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { countSavedLines, getCustomLists, searchWordsInGroup } from '@/services/db';
import { listSongs } from '@/services/db/songs';
import { useWordBrowserStore } from '@/store/wordBrowserStore';
import { JLPT_LEVELS, type CustomList, type JlptFilter, type Word } from '@/types/kanji';
import { wordKindOf, type WordFilters, type WordKanjiFilter, type WordKind, type WordKnownFilter } from '@/types/words';

const SEARCH_LIMIT = 120;
const SEARCH_DEBOUNCE_MS = 120;

const KIND_OPTIONS: readonly Option<WordKind>[] = [
  { value: 'all', label: 'Any' },
  { value: 'verb', label: 'Verbs' },
  { value: 'adjective', label: 'Adjectives' },
  { value: 'noun', label: 'Nouns' },
  { value: 'adverb', label: 'Adverbs' },
];
/** The word's own level (Waller's lists), not estimated from its kanji. */
const LEVEL_OPTIONS: readonly Option<JlptFilter>[] = [
  { value: 'all', label: 'Any level' },
  ...JLPT_LEVELS.map((n) => ({ value: n, label: `N${n}` })),
  { value: 'none', label: 'No level' },
];
const KANJI_OPTIONS: readonly Option<WordKanjiFilter>[] = [
  { value: 'all', label: 'Any' },
  { value: 'started', label: 'Only kanji I’ve started' },
];

const KNOWN_OPTIONS: readonly Option<WordKnownFilter>[] = [
  { value: 'all', label: 'Any' },
  { value: 'known', label: 'Known' },
  { value: 'not-known', label: 'Not known yet' },
];

type FilterKey = keyof WordFilters;

export default function WordsBrowserScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { search, filters, setSearch, setFilter, resetFilters } = useWordBrowserStore();
  const [items, setItems] = useState<Word[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Select mode: mark many words known, add them to My words or a list (WordSelectionBar).
  const { selection, toggle, start, clear, begin } = useWordSelection();
  // Bumped after a Select-mode action, so the list shows the change.
  const [revision, setRevision] = useState(0);
  // Ignores responses from superseded requests (fast typing, filter changes).
  const requestId = useRef(0);

  const isSearching = search.trim().length > 0;
  // A stored finer group (u-verb, i-adjective...) is shown and searched as its nearest kind.
  const kind = wordKindOf(filters.group);
  const activeCount =
    (kind === 'all' ? 0 : 1) +
    (filters.jlpt === 'all' ? 0 : 1) +
    (filters.kanji === 'all' ? 0 : 1) +
    (filters.list === 'all' ? 0 : 1) +
    (filters.known === 'all' ? 0 : 1);
  const [lists, setLists] = useState<CustomList[]>([]);
  // Lines saved from videos in Onigi Reader (merged in from the PC); the button shows once there are some.
  const [savedLines, setSavedLines] = useState(0);
  // Songs added for lyric reels (device-local, docs/songs.md 11).
  const [songCount, setSongCount] = useState(0);

  // Lists can be created or deleted elsewhere (word pages, the Kanji tab).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getCustomLists()
        .then((rows) => {
          if (!active) return;
          setLists(rows);
          if (typeof filters.list === 'number' && !rows.some((l) => l.id === filters.list)) setFilter('list', 'all');
        })
        .catch(() => undefined);
      countSavedLines()
        .then((count) => {
          if (active) setSavedLines(count);
        })
        .catch(() => undefined);
      listSongs()
        .then((rows) => {
          if (active) setSongCount(rows.length);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [filters.list, setFilter]),
  );

  useEffect(() => {
    const id = ++requestId.current;
    // Idle: nothing to fetch; the bumped id drops any request still in flight, and the render ignores stale state.
    if (!isSearching) return;
    const timer = setTimeout(() => {
      setError(null);
      setLoading(true);
      searchWordsInGroup(search, { ...filters, group: kind }, SEARCH_LIMIT)
        .then((rows) => {
          if (id === requestId.current) setItems(rows);
        })
        .catch((e: unknown) => {
          if (id === requestId.current) setError(e instanceof Error ? e.message : String(e));
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, filters, kind, isSearching, revision]);

  const openWord = useCallback(
    (word: Word) => router.push({ pathname: '/words/[id]', params: { id: String(word.id) } }),
    [router],
  );

  const renderItem = useCallback(
    ({ item }: { item: Word }) => (
      <WordListRow
        flat
        word={item}
        onPress={selection ? toggle : openWord}
        onLongPress={selection ? undefined : start}
        selected={selection ? selection.has(item.id) : undefined}
      />
    ),
    [openWord, selection, toggle, start],
  );
  const listName = typeof filters.list === 'number' ? lists.find((l) => l.id === filters.list)?.name : undefined;

  // Active chips and the breakdown button take the indigo fill and its paired ink.
  const indigo = accentFill(colors, 'indigo');
  const header = (
    <View style={styles.header}>
      {!isSearching ? (
        <View style={styles.yours}>
          <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>Yours</Text>
          <NavRow
            icon={Star}
            label="My words"
            detail="Your flashcards"
            onPress={() => router.push('/words/my-words')}
          />
          <NavRow
            icon={ListChecks}
            label="Lists"
            detail="Course and your own"
            onPress={() => router.push('/words/lists')}
            divider
          />
          <NavRow
            icon={EighthNote}
            label="Songs"
            detail={songCount === 0 ? 'None yet' : `${songCount} ${songCount === 1 ? 'song' : 'songs'}`}
            onPress={() => router.push('/words/songs')}
            divider
          />
          {savedLines > 0 ? (
            <NavRow
              icon={Clapperboard}
              label="Saved lines"
              detail={`${savedLines} ${savedLines === 1 ? 'line' : 'lines'}`}
              onPress={() => router.push('/words/saved-lines')}
              divider
            />
          ) : null}
        </View>
      ) : null}

      {isSearching ? (
        <View style={styles.dictionaryHead}>
          <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>Results</Text>
          <View style={styles.headButtons}>
            <Pressable
              onPress={() => setFiltersOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={activeCount > 0 ? `Filter, ${activeCount} active` : 'Filter'}
              hitSlop={6}
              style={({ pressed }) => [
                styles.headButton,
                activeCount > 0 && { backgroundColor: indigo.fill },
                { opacity: pressed ? PRESSED_OPACITY : 1 },
              ]}
            >
              <ListFilter color={activeCount > 0 ? indigo.foreground : colors.indigoText} size={IconSize.sm} />
              <Text style={[styles.headButtonLabel, { color: activeCount > 0 ? indigo.foreground : colors.indigoText }]}>
                {activeCount > 0 ? `Filter · ${activeCount}` : 'Filter'}
              </Text>
            </Pressable>
            <Pressable
              onPress={selection ? clear : begin}
              accessibilityRole="button"
              accessibilityLabel={selection ? 'Stop selecting' : 'Select words'}
              hitSlop={6}
              style={({ pressed }) => [
                styles.headButton,
                selection && { backgroundColor: indigo.fill },
                { opacity: pressed ? PRESSED_OPACITY : 1 },
              ]}
            >
              <SquareCheck color={selection ? indigo.foreground : colors.indigoText} size={IconSize.sm} />
              <Text style={[styles.headButtonLabel, { color: selection ? indigo.foreground : colors.indigoText }]}>
                {selection ? 'Done' : 'Select'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {listName ? (
        <Pressable
          onPress={() => setFilter('list', 'all')}
          accessibilityRole="button"
          accessibilityLabel={`Clear list filter, ${listName}`}
          style={[styles.listFilter, { borderColor: colors.indigo }]}
        >
          <Text style={[styles.listFilterLabel, { color: colors.indigoText }]} numberOfLines={1}>
            List: {listName}
          </Text>
          <X color={colors.indigoText} size={IconSize.sm} />
        </Pressable>
      ) : null}

      {isSearching && error ? <Text style={[styles.message, { color: colors.vermilionText }]}>{error}</Text> : null}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <View style={styles.searchRow}>
          <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Search color={colors.textSecondary} size={IconSize.md} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search: 食べる, taberu, eat"
              placeholderTextColor={colors.textSecondary}
              style={[styles.searchInput, { color: colors.text }]}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="search"
              accessibilityLabel="Search words"
            />
          </View>
          <Pressable
            onPress={() => router.push('/words/breakdown')}
            accessibilityRole="button"
            accessibilityLabel="Break down a sentence"
            style={({ pressed }) => [styles.breakdownButton, { backgroundColor: indigo.fill, opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <ScanText color={indigo.foreground} size={IconSize.md} />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={isSearching ? items : []}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        ListHeaderComponent={header}
        contentContainerStyle={[styles.list, selection && styles.listSelecting]}
        extraData={selection}
        initialNumToRender={16}
        maxToRenderPerBatch={24}
        windowSize={9}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          isSearching && !loading && !error ? (
            <Text style={[styles.message, { color: colors.textSecondary }]}>No matches</Text>
          ) : undefined
        }
        ListFooterComponent={isSearching && loading ? <ActivityIndicator style={styles.footer} color={colors.indigo} /> : undefined}
      />

      {selection ? (
        <WordSelectionBar
          ids={[...selection]}
          context={{ kind: 'words' }}
          onChanged={() => setRevision((r) => r + 1)}
          onClear={clear}
        />
      ) : null}

      <FilterSheet<FilterKey>
        visible={filtersOpen}
        title="Filter words"
        sections={[
          { key: 'group', title: 'Kind', options: KIND_OPTIONS, selected: kind },
          {
            key: 'jlpt',
            title: 'Word level',
            options: LEVEL_OPTIONS,
            selected: filters.jlpt,
            colorFor: (value) => (typeof value === 'number' ? jlptColor(value as 1 | 2 | 3 | 4 | 5, isDark) : undefined),
          },
          { key: 'kanji', title: 'Kanji', options: KANJI_OPTIONS, selected: filters.kanji },
          { key: 'known', title: 'Known words', options: KNOWN_OPTIONS, selected: filters.known },
          {
            key: 'list',
            title: 'List',
            options: [{ value: 'all', label: 'Any list' }, ...lists.map((l) => ({ value: l.id, label: l.name }))],
            selected: filters.list,
          },
        ]}
        onSelect={(key, value) => setFilter(key, value as WordFilters[FilterKey])}
        onClearAll={resetFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

/** A row leading to another part of the Words tab: a line icon, the name and a line on what is there. */
function NavRow({
  icon: Icon,
  label,
  detail,
  onPress,
  divider,
}: {
  icon: LucideIcon;
  label: string;
  detail: string;
  onPress: () => void;
  divider?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${detail}`}
      style={({ pressed }) => [
        styles.navRow,
        divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
        { opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <View style={styles.navIcon}>
        <Icon color={colors.textSecondary} size={IconSize.md} />
      </View>
      <View style={styles.navText}>
        <Text style={[styles.navLabel, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.navDetail, { color: colors.textSecondary }]} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <ChevronRight color={colors.textSecondary} size={IconSize.md} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  top: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    gap: Spacing.xs + 2,
  },
  searchRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md - 2,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    paddingVertical: Spacing.sm + 4,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  breakdownButton: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  header: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  yours: {
    marginTop: Spacing.md,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md - 2,
    paddingVertical: Spacing.sm + 4,
  },
  navIcon: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: {
    flex: 1,
    gap: 1,
  },
  navLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  navDetail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  dictionaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
  },
  headButtons: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  headButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 36,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: Radius.pill,
  },
  headButtonLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  listSelecting: {
    paddingBottom: 140,
  },
  list: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  listFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  listFilterLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  message: {
    padding: Spacing.lg,
    textAlign: 'center',
    fontFamily: Fonts.latin,
  },
  footer: {
    paddingVertical: Spacing.lg,
  },
});
