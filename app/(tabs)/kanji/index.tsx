import { Stack, useRouter } from 'expo-router';
import { ChevronDown, ListChecks, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { KANJI_GRID_COLUMNS, KanjiGridCard } from '@/components/KanjiGridCard';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { browseKanji, searchKanji } from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import {
  JLPT_LEVELS,
  KANJI_GRADES,
  LEITNER_BOXES,
  gradeLabel,
  leitnerName,
  type BoxFilter,
  type GradeFilter,
  type JlptFilter,
  type KanjiFilters,
  type KanjiSummary,
} from '@/types/kanji';

const PAGE_SIZE = 90;
const SEARCH_LIMIT = 300;
const SEARCH_DEBOUNCE_MS = 120;

const JLPT_OPTIONS: readonly Option<JlptFilter>[] = [
  { value: 'all', label: 'All levels' },
  ...JLPT_LEVELS.map((n) => ({ value: n, label: `N${n}` })),
  { value: 'none', label: 'Not on JLPT lists' },
];
const GRADE_OPTIONS: readonly Option<GradeFilter>[] = [
  { value: 'all', label: 'All grades' },
  ...KANJI_GRADES.map((g) => ({ value: g, label: gradeLabel(g) ?? String(g) })),
];
const BOX_OPTIONS: readonly Option<BoxFilter>[] = [
  { value: 'all', label: 'Any progress' },
  { value: 'new', label: 'New (never practised)' },
  ...LEITNER_BOXES.map((b) => ({ value: b, label: `Box ${b} · ${leitnerName(b)}` })),
];

type FilterKey = keyof KanjiFilters;

const FILTER_SHEETS = {
  jlpt: {
    title: 'JLPT level',
    options: JLPT_OPTIONS,
    short: (v: JlptFilter) => (v === 'all' ? 'JLPT' : v === 'none' ? 'No JLPT' : `N${v}`),
  },
  grade: {
    title: 'Grade',
    options: GRADE_OPTIONS,
    short: (v: GradeFilter) => (v === 'all' ? 'Grade' : (gradeLabel(v) ?? '')),
  },
  box: {
    title: 'Writing progress',
    options: BOX_OPTIONS,
    short: (v: BoxFilter) => (v === 'all' ? 'Progress' : v === 'new' ? 'New' : `Box ${v}`),
  },
} as const;

export default function KanjiBrowserScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { search, filters, progressRevision, setSearch, setFilter, resetFilters } = useBrowserStore();
  const [items, setItems] = useState<KanjiSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSheet, setOpenSheet] = useState<FilterKey | null>(null);
  // Ignores responses from superseded requests (fast typing, filter changes).
  const requestId = useRef(0);

  const isSearching = search.trim().length > 0;
  const hasFilters = filters.jlpt !== 'all' || filters.grade !== 'all' || filters.box !== 'all';

  useEffect(() => {
    const id = ++requestId.current;
    const timer = setTimeout(
      () => {
        setError(null);
        setLoading(true);
        const request = isSearching ? searchKanji(search, SEARCH_LIMIT, filters) : browseKanji(filters, PAGE_SIZE, 0);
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
  }, [search, filters, isSearching, progressRevision]);

  const loadMore = useCallback(() => {
    if (isSearching || loading || !hasMore) return;
    const id = ++requestId.current;
    setLoading(true);
    browseKanji(filters, PAGE_SIZE, items.length)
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

  const openKanji = useCallback(
    (kanji: KanjiSummary) => router.push({ pathname: '/kanji/[literal]', params: { literal: kanji.literal } }),
    [router],
  );

  const renderItem = useCallback(
    ({ item }: { item: KanjiSummary }) => <KanjiGridCard kanji={item} onPress={openKanji} />,
    [openKanji],
  );

  const sheet = openSheet ? FILTER_SHEETS[openSheet] : null;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/kanji/lists')}
              hitSlop={10}
              style={styles.headerButton}
              accessibilityRole="button"
              accessibilityLabel="My lists"
            >
              <ListChecks color={colors.indigo} size={20} />
              <Text style={[styles.headerButtonLabel, { color: colors.indigo }]}>Lists</Text>
            </Pressable>
          ),
        }}
      />
      <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Search color={colors.textSecondary} size={18} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="漢字, reading, romaji or meaning"
          placeholderTextColor={colors.textSecondary}
          style={[styles.searchInput, { color: colors.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Search kanji"
        />
      </View>

      <View style={styles.filters}>
        {(Object.keys(FILTER_SHEETS) as FilterKey[]).map((key) => {
          const active = filters[key] !== 'all';
          // Each sheet's `short` accepts its own filter type; the key ties them together.
          const label = (FILTER_SHEETS[key].short as (v: KanjiFilters[FilterKey]) => string)(filters[key]);
          return (
            <Pressable
              key={key}
              onPress={() => setOpenSheet(key)}
              accessibilityRole="button"
              accessibilityLabel={`${FILTER_SHEETS[key].title}: ${label}`}
              style={[
                styles.filterPill,
                { borderColor: active ? colors.indigo : colors.border },
                active && { backgroundColor: colors.indigo },
              ]}
            >
              <Text style={[styles.filterLabel, { color: active ? '#FFFFFF' : colors.text }]} numberOfLines={1}>
                {label}
              </Text>
              <ChevronDown color={active ? '#FFFFFF' : colors.textSecondary} size={14} />
            </Pressable>
          );
        })}
        {hasFilters ? (
          <Pressable onPress={resetFilters} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear filters">
            <X color={colors.textSecondary} size={18} />
          </Pressable>
        ) : null}
      </View>

      {error ? <Text style={[styles.message, { color: colors.vermilion }]}>{error}</Text> : null}

      <FlatList
        data={items}
        numColumns={KANJI_GRID_COLUMNS}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.grid}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={24}
        maxToRenderPerBatch={30}
        windowSize={7}
        removeClippedSubviews
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={[styles.message, { color: colors.textSecondary }]}>
              {isSearching ? 'No kanji match this search and these filters.' : 'No kanji match these filters.'}
            </Text>
          )
        }
        ListFooterComponent={loading ? <ActivityIndicator style={styles.footer} color={colors.indigo} /> : undefined}
      />

      {sheet && openSheet ? (
        <OptionSheet<string | number>
          visible
          title={sheet.title}
          options={sheet.options}
          selected={filters[openSheet]}
          onSelect={(value) => setFilter(openSheet, value as KanjiFilters[FilterKey])}
          onClose={() => setOpenSheet(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  headerButtonLabel: {
    fontFamily: Fonts.latin,
    fontSize: 17,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    fontFamily: Fonts.ui,
    fontSize: 16,
  },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  filterPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterLabel: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  grid: {
    paddingHorizontal: Spacing.md - Spacing.xs,
    paddingBottom: Spacing.xl,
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
