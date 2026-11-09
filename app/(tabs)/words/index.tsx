import { useFocusEffect, useRouter } from 'expo-router';
import { BookText, Clapperboard, Hash, ListFilter, Search, Signpost, SquareCheck, Star, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { BreakdownShortcut } from '@/components/BreakdownShortcut';
import { FilterSheet } from '@/components/FilterSheet';
import type { Option } from '@/components/OptionSheet';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import { Fonts, jlptColor, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { browseWords, countSavedLines, getCustomLists, searchWordsInGroup } from '@/services/db';
import { useWordBrowserStore } from '@/store/wordBrowserStore';
import { JLPT_LEVELS, type CustomList, type JlptFilter, type Word } from '@/types/kanji';
import type { WordFilters, WordGroupFilter, WordKanjiFilter, WordKnownFilter } from '@/types/words';

const PAGE_SIZE = 60;
const SEARCH_LIMIT = 120;
const SEARCH_DEBOUNCE_MS = 120;

/** The quick choices above the list; the filter sheet has the finer groups. */
const QUICK_GROUPS: readonly Option<WordGroupFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'verb', label: 'Verbs' },
  { value: 'i-adjective', label: 'い-adjectives' },
  { value: 'na-adjective', label: 'な-adjectives' },
  { value: 'adverb', label: 'Adverbs' },
];

const GROUP_OPTIONS: readonly Option<WordGroupFilter>[] = [
  { value: 'all', label: 'Verbs, adjectives & adverbs' },
  { value: 'verb', label: 'All verbs' },
  { value: 'u-verb', label: 'u-verbs (godan)' },
  { value: 'ru-verb', label: 'ru-verbs (ichidan)' },
  { value: 'irregular', label: '来る' },
  { value: 'suru-verb', label: 'する verbs' },
  { value: 'adjective', label: 'All adjectives' },
  { value: 'i-adjective', label: 'い-adjectives' },
  { value: 'na-adjective', label: 'な-adjectives' },
  { value: 'adverb', label: 'Adverbs' },
  { value: 'suru-noun', label: 'Nouns + する (勉強する)' },
];
const JLPT_OPTIONS: readonly Option<JlptFilter>[] = [
  { value: 'all', label: 'All levels' },
  ...JLPT_LEVELS.map((n) => ({ value: n, label: `≈ N${n}` })),
  { value: 'none', label: 'No estimate' },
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
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Select mode: mark many words known, add them to My words or a list (WordSelectionBar).
  const { selection, toggle, start, clear, begin } = useWordSelection();
  // Bumped after a Select-mode action, so the list shows the change.
  const [revision, setRevision] = useState(0);
  // Ignores responses from superseded requests (fast typing, filter changes).
  const requestId = useRef(0);

  const isSearching = search.trim().length > 0;
  const activeCount =
    (QUICK_GROUPS.some((g) => g.value === filters.group) ? 0 : 1) +
    (filters.jlpt === 'all' ? 0 : 1) +
    (filters.kanji === 'all' ? 0 : 1) +
    (filters.list === 'all' ? 0 : 1) +
    (filters.known === 'all' ? 0 : 1);
  const [lists, setLists] = useState<CustomList[]>([]);
  // Lines saved from videos in Onigi Reader (merged in from the PC); the button shows once there are some.
  const [savedLines, setSavedLines] = useState(0);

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
      return () => {
        active = false;
      };
    }, [filters.list, setFilter]),
  );

  useEffect(() => {
    const id = ++requestId.current;
    const timer = setTimeout(
      () => {
        setError(null);
        setLoading(true);
        const request = isSearching
          ? searchWordsInGroup(search, filters, SEARCH_LIMIT)
          : browseWords(filters, PAGE_SIZE, 0);
        request
          .then((rows) => {
            if (id !== requestId.current) return;
            setItems(rows);
            setHasMore(!isSearching && rows.length === PAGE_SIZE);
          })
          .catch((e: unknown) => {
            if (id === requestId.current) setError(e instanceof Error ? e.message : String(e));
          })
          .finally(() => {
            if (id === requestId.current) setLoading(false);
          });
      },
      isSearching ? SEARCH_DEBOUNCE_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [search, filters, isSearching, revision]);

  const loadMore = useCallback(() => {
    if (isSearching || loading || !hasMore) return;
    const id = ++requestId.current;
    setLoading(true);
    browseWords(filters, PAGE_SIZE, items.length)
      .then((rows) => {
        if (id !== requestId.current) return;
        setItems((current) => [...current, ...rows]);
        setHasMore(rows.length === PAGE_SIZE);
      })
      .catch((e: unknown) => {
        if (id === requestId.current) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [isSearching, loading, hasMore, filters, items.length]);

  const openWord = useCallback(
    (word: Word) => router.push({ pathname: '/words/[id]', params: { id: String(word.id) } }),
    [router],
  );

  const renderItem = useCallback(
    ({ item }: { item: Word }) => (
      <WordListRow
        word={item}
        onPress={selection ? toggle : openWord}
        onLongPress={selection ? undefined : start}
        selected={selection ? selection.has(item.id) : undefined}
      />
    ),
    [openWord, selection, toggle, start],
  );
  const listName = typeof filters.list === 'number' ? lists.find((l) => l.id === filters.list)?.name : undefined;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.shortcut}>
        <BreakdownShortcut />
        <View style={styles.sections}>
          <SectionButton
            icon={<BookText color={colors.amber} size={18} />}
            label="Grammar"
            detail="Patterns N5 → N3"
            onPress={() => router.push('/words/grammar')}
          />
          <SectionButton
            icon={<Signpost color={colors.sage} size={18} />}
            label="こそあど"
            detail="これ・それ・あれ, pronouns"
            onPress={() => router.push('/words/kosoado')}
          />
          <SectionButton
            icon={<Hash color={colors.indigo} size={18} />}
            label="Counters & numbers"
            detail="3本, 4時, 8日, 800円"
            onPress={() => router.push('/words/numbers')}
          />
          <SectionButton
            icon={<Star color={colors.amber} size={18} />}
            label="My words"
            detail="Your flashcards · import"
            onPress={() => router.push('/words/my-words')}
          />
          {savedLines > 0 ? (
            <SectionButton
              icon={<Clapperboard color={colors.indigo} size={18} />}
              label="Saved lines"
              detail={`${savedLines} from your videos`}
              onPress={() => router.push('/words/saved-lines')}
            />
          ) : null}
        </View>
      </View>
      <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Search color={colors.textSecondary} size={18} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search any word: 食べる, taberu, eat"
          placeholderTextColor={colors.textSecondary}
          style={[styles.searchInput, { color: colors.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Search words"
        />
      </View>

      <View style={styles.toolbar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickGroups}
          keyboardShouldPersistTaps="handled"
          accessibilityRole="radiogroup"
        >
          {QUICK_GROUPS.map((option) => {
            const selected = filters.group === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setFilter('group', option.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.quickChip,
                  {
                    backgroundColor: selected ? colors.indigo : colors.surface,
                    borderColor: selected ? colors.indigo : colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text style={[styles.quickLabel, { color: selected ? colors.onSolid : colors.text }]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable
          onPress={() => setFiltersOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={activeCount > 0 ? `Filter, ${activeCount} active` : 'Filter'}
          style={({ pressed }) => [
            styles.filterButton,
            {
              backgroundColor: activeCount > 0 ? colors.indigo : colors.indigoSoft,
              borderColor: colors.indigo,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <ListFilter color={activeCount > 0 ? colors.onSolid : colors.indigo} size={16} />
          {activeCount > 0 ? <Text style={[styles.filterCount, { color: colors.onSolid }]}>{activeCount}</Text> : null}
        </Pressable>
        <Pressable
          onPress={selection ? clear : begin}
          accessibilityRole="button"
          accessibilityLabel={selection ? 'Stop selecting' : 'Select words'}
          style={({ pressed }) => [
            styles.filterButton,
            {
              backgroundColor: selection ? colors.indigo : colors.indigoSoft,
              borderColor: colors.indigo,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <SquareCheck color={selection ? colors.onSolid : colors.indigo} size={16} />
        </Pressable>
      </View>

      {listName ? (
        <Pressable
          onPress={() => setFilter('list', 'all')}
          accessibilityRole="button"
          accessibilityLabel={`Showing list ${listName}. Tap to show all words`}
          style={[styles.listFilter, { borderColor: colors.indigo }]}
        >
          <Text style={[styles.listFilterLabel, { color: colors.indigo }]} numberOfLines={1}>
            List: {listName}
          </Text>
          <X color={colors.indigo} size={14} />
        </Pressable>
      ) : null}

      {error ? <Text style={[styles.message, { color: colors.vermilion }]}>{error}</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, selection && styles.listSelecting]}
        extraData={selection}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={16}
        maxToRenderPerBatch={24}
        windowSize={9}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={[styles.message, { color: colors.textSecondary }]}>
              {isSearching
                ? 'No word matches this search and these filters.'
                : 'No words match these filters.'}
            </Text>
          )
        }
        ListFooterComponent={loading ? <ActivityIndicator style={styles.footer} color={colors.indigo} /> : undefined}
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
          { key: 'group', title: 'Kind', options: GROUP_OPTIONS, selected: filters.group },
          {
            key: 'jlpt',
            title: 'JLPT (estimated from the kanji)',
            options: JLPT_OPTIONS,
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

/** A tile linking to another part of the Words tab (Grammar, こそあど, counters). */
function SectionButton({
  icon,
  label,
  detail,
  onPress,
}: {
  icon: ReactNode;
  label: string;
  detail: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${detail}`}
      style={({ pressed }) => [
        styles.sectionButton,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {icon}
      <View style={styles.sectionText}>
        <Text style={[styles.sectionLabel, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.sectionDetail, { color: colors.textSecondary }]} numberOfLines={1}>
          {detail}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  shortcut: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  sections: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  sectionButton: {
    flexGrow: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionText: {
    flex: 1,
  },
  sectionLabel: {
    fontFamily: Fonts.ui,
    fontSize: 15,
  },
  sectionDetail: {
    fontFamily: Fonts.latin,
    fontSize: 11,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    fontFamily: Fonts.ui,
    fontSize: 16,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Spacing.sm + 2,
    paddingBottom: Spacing.xs,
    paddingRight: Spacing.md,
  },
  quickGroups: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  quickChip: {
    paddingHorizontal: Spacing.md - 4,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickLabel: {
    fontFamily: Fonts.ui,
    fontSize: 14,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterCount: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  listSelecting: {
    paddingBottom: 140,
  },
  list: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  listFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  listFilterLabel: {
    fontFamily: Fonts.latin,
    fontSize: 13,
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
