import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown, ListChecks, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { KANJI_GRID_COLUMNS, KanjiGridCard } from '@/components/KanjiGridCard';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { Fonts, jlptColor, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { addKanjiToList, browseKanji, createCustomList, getCustomLists, searchKanji } from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import {
  JLPT_LEVELS,
  KANJI_GRADES,
  LEITNER_BOXES,
  gradeLabel,
  leitnerName,
  type BoxFilter,
  type CustomList,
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

interface FilterSheet {
  title: string;
  options: readonly Option<string | number>[];
  /** Pill label for the current value. */
  short: string;
}

/** The three fixed filters plus one for the learner's lists. */
function filterSheets(filters: KanjiFilters, lists: CustomList[]): Record<FilterKey, FilterSheet> {
  const list = typeof filters.list === 'number' ? lists.find((l) => l.id === filters.list) : undefined;
  return {
    jlpt: { ...FILTER_SHEETS.jlpt, short: FILTER_SHEETS.jlpt.short(filters.jlpt) },
    grade: { ...FILTER_SHEETS.grade, short: FILTER_SHEETS.grade.short(filters.grade) },
    box: { ...FILTER_SHEETS.box, short: FILTER_SHEETS.box.short(filters.box) },
    list: {
      title: 'List',
      options: [{ value: 'all', label: 'Any list' }, ...lists.map((l) => ({ value: l.id, label: l.name }))],
      short: list?.name ?? 'List',
    },
  };
}

const FILTER_ORDER: readonly FilterKey[] = ['jlpt', 'grade', 'box', 'list'];
/** Option value for "create a new list" in the add-to-list sheet. */
const NEW_LIST = -1;

export default function KanjiBrowserScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { search, filters, progressRevision, setSearch, setFilter, resetFilters } = useBrowserStore();
  const [items, setItems] = useState<KanjiSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSheet, setOpenSheet] = useState<FilterKey | null>(null);
  const [lists, setLists] = useState<CustomList[]>([]);
  // Multi-select mode: the selected kanji ids, or null when not selecting.
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const [pickingList, setPickingList] = useState(false);
  // Bumped after adding to a list so a list-filtered grid refetches.
  const [listRevision, setListRevision] = useState(0);
  // Ignores responses from superseded requests (fast typing, filter changes).
  const requestId = useRef(0);

  const isSearching = search.trim().length > 0;
  const hasFilters =
    filters.jlpt !== 'all' || filters.grade !== 'all' || filters.box !== 'all' || filters.list !== 'all';

  // Lists can be created, renamed or deleted on other screens.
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
  }, [search, filters, isSearching, progressRevision, listRevision]);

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

  const toggleSelected = useCallback((kanji: KanjiSummary) => {
    void Haptics.selectionAsync();
    setSelection((current) => {
      const next = new Set(current);
      if (next.has(kanji.id)) next.delete(kanji.id);
      else next.add(kanji.id);
      return next;
    });
  }, []);

  const startSelecting = useCallback((kanji: KanjiSummary) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelection(new Set([kanji.id]));
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: KanjiSummary }) => (
      <KanjiGridCard
        kanji={item}
        onPress={selection ? toggleSelected : openKanji}
        onLongPress={selection ? undefined : startSelecting}
        selected={selection ? selection.has(item.id) : undefined}
      />
    ),
    [selection, toggleSelected, openKanji, startSelecting],
  );

  const addSelectionTo = async (listId: number, name: string) => {
    if (!selection) return;
    try {
      const added = await addKanjiToList(listId, [...selection]);
      const skipped = selection.size - added;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        `Added to “${name}”`,
        `${added} kanji added.${skipped > 0 ? ` ${skipped} already in the list.` : ''}`,
      );
      setSelection(null);
      setListRevision((r) => r + 1);
      setLists(await getCustomLists());
    } catch (e) {
      Alert.alert('Could not add to list', e instanceof Error ? e.message : String(e));
    }
  };

  const chooseList = (value: string | number) => {
    setPickingList(false);
    if (value !== NEW_LIST) {
      const list = lists.find((l) => l.id === value);
      if (list) void addSelectionTo(list.id, list.name);
      return;
    }
    Alert.prompt(
      'New list',
      'The selected kanji will be added to it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Create',
          onPress: (name?: string) => {
            const trimmed = (name ?? '').trim();
            if (!trimmed) return;
            createCustomList(trimmed)
              .then((id) => addSelectionTo(id, trimmed))
              .catch((e: unknown) => Alert.alert('Could not create list', e instanceof Error ? e.message : String(e)));
          },
        },
      ],
      'plain-text',
    );
  };

  const sheets = filterSheets(filters, lists);
  const sheet = openSheet ? sheets[openSheet] : null;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Pressable onPress={() => setSelection(selection ? null : new Set())} hitSlop={10} accessibilityRole="button">
              <Text style={[styles.headerButtonLabel, { color: colors.indigo }]}>{selection ? 'Cancel' : 'Select'}</Text>
            </Pressable>
          ),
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
        {FILTER_ORDER.map((key) => {
          const active = filters[key] !== 'all';
          const label = sheets[key].short;
          const activeColor =
            key === 'jlpt' && typeof filters.jlpt === 'number' ? jlptColor(filters.jlpt, isDark) : colors.indigo;
          return (
            <Pressable
              key={key}
              onPress={() => setOpenSheet(key)}
              accessibilityRole="button"
              accessibilityLabel={`${sheets[key].title}: ${label}`}
              style={[
                styles.filterPill,
                { borderColor: active ? activeColor : colors.border },
                active && { backgroundColor: activeColor },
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
        extraData={selection}
        contentContainerStyle={[styles.grid, selection && styles.gridSelecting]}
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

      {selection ? (
        <View style={[styles.selectionBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <Text style={[styles.selectionCount, { color: colors.text }]}>
            {selection.size === 0 ? 'Tap kanji to select them' : `${selection.size} selected`}
          </Text>
          <Pressable
            onPress={() => setPickingList(true)}
            disabled={selection.size === 0}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.selectionButton,
              { backgroundColor: colors.indigo, opacity: selection.size === 0 ? 0.4 : pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={styles.selectionButtonLabel}>Add to list</Text>
          </Pressable>
        </View>
      ) : null}

      <OptionSheet<string | number>
        visible={pickingList}
        title={`Add ${selection?.size ?? 0} kanji to`}
        options={[...lists.map((l) => ({ value: l.id, label: l.name })), { value: NEW_LIST, label: '＋ New list…' }]}
        selected={NaN}
        onSelect={chooseList}
        onClose={() => setPickingList(false)}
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
  gridSelecting: {
    paddingBottom: 96,
  },
  selectionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  selectionCount: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 15,
  },
  selectionButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: 10,
  },
  selectionButtonLabel: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 16,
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
