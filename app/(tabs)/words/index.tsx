import { useFocusEffect, useRouter } from 'expo-router';
import {
  BookText,
  ChevronRight,
  Clapperboard,
  ListFilter,
  ScanText,
  Search,
  SquareCheck,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilterSheet } from '@/components/FilterSheet';
import type { Option } from '@/components/OptionSheet';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import { accentFill, Fonts, IconSize, jlptColor, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { browseWords, countSavedLines, getCustomLists, getGrammarSettings, searchWordsInGroup } from '@/services/db';
import { useWordBrowserStore } from '@/store/wordBrowserStore';
import { JLPT_LEVELS, type CustomList, type JlptFilter, type Word } from '@/types/kanji';
import type { WordFilters, WordGroupFilter, WordKanjiFilter, WordKnownFilter } from '@/types/words';
import { lessonPatterns } from '@/utils/grammarPatterns';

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
  // The learner's Minna no Nihongo lesson, for the Grammar row ("第8課 · 3 patterns").
  const [lesson, setLesson] = useState<number | null>(null);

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
      getGrammarSettings()
        .then((settings) => {
          if (active) setLesson(settings.lesson);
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

  const lessonCount = lesson !== null ? lessonPatterns(lesson).length : 0;
  const grammarDetail =
    lesson !== null
      ? `第${lesson}課 · ${lessonCount === 1 ? '1 pattern' : `${lessonCount} patterns`} · reference`
      : 'N5 → N3 · reference pages';

  // Active chips and the breakdown button take the indigo fill and its paired ink.
  const indigo = accentFill(colors, 'indigo');
  const header = (
    <View style={styles.header}>
      {!isSearching ? (
        <View>
          <NavRow
            icon={BookText}
            tint={colors.amber}
            soft={colors.amberSoft}
            label="Grammar"
            detail={grammarDetail}
            onPress={() => router.push('/words/grammar')}
          />
          <NavRow
            icon={Star}
            tint={colors.sage}
            soft={colors.sageSoft}
            label="My words"
            detail="Your flashcards · import a list"
            onPress={() => router.push('/words/my-words')}
            divider
          />
          {savedLines > 0 ? (
            <NavRow
              icon={Clapperboard}
              tint={colors.indigo}
              soft={colors.indigoSoft}
              label="Saved lines"
              detail={`${savedLines} from your videos`}
              onPress={() => router.push('/words/saved-lines')}
              divider
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.dictionaryHead}>
        <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>{isSearching ? 'Results' : 'Dictionary'}</Text>
        <View style={styles.headButtons}>
          <Pressable
            onPress={() => setFiltersOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={activeCount > 0 ? `Filter, ${activeCount} active` : 'Filter'}
            hitSlop={6}
            style={({ pressed }) => [
              styles.headButton,
              activeCount > 0 && { backgroundColor: indigo.fill },
              { opacity: pressed ? 0.6 : 1 },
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
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <SquareCheck color={selection ? indigo.foreground : colors.indigoText} size={IconSize.sm} />
            <Text style={[styles.headButtonLabel, { color: selection ? indigo.foreground : colors.indigoText }]}>
              {selection ? 'Done' : 'Select'}
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickGroups}
        style={styles.quickScroll}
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
                  backgroundColor: selected ? indigo.fill : 'transparent',
                  borderColor: selected ? indigo.fill : colors.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.quickLabel, { color: selected ? indigo.foreground : colors.text }]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {listName ? (
        <Pressable
          onPress={() => setFilter('list', 'all')}
          accessibilityRole="button"
          accessibilityLabel={`Showing list ${listName}. Tap to show all words`}
          style={[styles.listFilter, { borderColor: colors.indigo }]}
        >
          <Text style={[styles.listFilterLabel, { color: colors.indigoText }]} numberOfLines={1}>
            List: {listName}
          </Text>
          <X color={colors.indigoText} size={IconSize.sm} />
        </Pressable>
      ) : null}

      {error ? <Text style={[styles.message, { color: colors.vermilionText }]}>{error}</Text> : null}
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
            accessibilityLabel="Break down a sentence: paste or scan Japanese"
            style={({ pressed }) => [styles.breakdownButton, { backgroundColor: indigo.fill, opacity: pressed ? 0.7 : 1 }]}
          >
            <ScanText color={indigo.foreground} size={IconSize.md} />
          </Pressable>
        </View>
        {!isSearching ? (
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Search any word, or{' '}
            <Text style={{ color: colors.indigoText }} onPress={() => router.push('/words/breakdown')} accessibilityRole="link">
              break down a sentence
            </Text>{' '}
            (paste or scan).
          </Text>
        ) : null}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        ListHeaderComponent={header}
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

/** A row leading to another part of the Words tab: a tinted icon, the name and a line on what is there. */
function NavRow({
  icon: Icon,
  tint,
  soft,
  label,
  detail,
  onPress,
  divider,
}: {
  icon: LucideIcon;
  tint: string;
  soft: string;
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
        { opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <View style={[styles.navIcon, { backgroundColor: soft }]}>
        <Icon color={tint} size={IconSize.md} />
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
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  header: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md - 2,
    paddingVertical: Spacing.sm + 4,
  },
  navIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm + 2,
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
  quickScroll: {
    marginHorizontal: -Spacing.md,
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
    fontSize: Type.sm,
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
