import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { ListFilter, Search, SquareCheck, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { FilterSheet } from '@/components/FilterSheet';
import { KANJI_GRID_COLUMNS, KanjiGridCard } from '@/components/KanjiGridCard';
import { KanjiProgress } from '@/components/KanjiProgress';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { SectionTitle } from '@/components/SectionTitle';
import {
  Fonts,
  IconSize,
  jlptColor,
  jlptTextColor,
  leitnerColor,
  leitnerTextColor,
  MaxScale,
  PRESSED_OPACITY,
  Radius,
  Spacing,
  Type,
} from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import {
  addKanjiToList,
  browseKanji,
  countTroubleKanji,
  createCustomList,
  getCustomLists,
  searchKanji,
  setLeitnerStatusMany,
} from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import {
  JLPT_LEVELS,
  KANJI_GRADES,
  LEITNER_BOXES,
  LEITNER_RANGE_SHORT,
  gradeLabel,
  leitnerName,
  type BoxFilter,
  type CustomList,
  type GradeFilter,
  type JlptFilter,
  type JlptLevel,
  type KanjiFilters,
  type KanjiSummary,
  type LeitnerBox,
  type LeitnerStatus,
} from '@/types/kanji';

/** Select mode's "Set box" choices: back to New, or one of the five boxes. */
const SET_BOX_OPTIONS: Option<string>[] = [
  { value: 'new', label: leitnerName(null) },
  ...LEITNER_BOXES.map((box) => ({ value: String(box), label: `${leitnerName(box)} · ${LEITNER_RANGE_SHORT[box]}` })),
];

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
  ...LEITNER_BOXES.map((b) => ({ value: b, label: leitnerName(b) })),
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
    short: (v: BoxFilter) => (v === 'all' ? 'Progress' : v === 'new' ? 'New' : leitnerName(v)),
  },
} as const;

interface FilterSpec {
  title: string;
  options: readonly Option<string | number>[];
  /** Pill label for the current value. */
  short: string;
}

/** The three fixed filters plus one for the learner's lists. */
function filterSheets(filters: KanjiFilters, lists: CustomList[]): Record<FilterKey, FilterSpec> {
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
  const { search, filters, progressRevision, setSearch, setFilter, resetFilters, notifyProgressChanged } =
    useBrowserStore();
  // Select mode's "Set box": the box picker is open.
  const [pickingBox, setPickingBox] = useState(false);
  const [items, setItems] = useState<KanjiSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [lists, setLists] = useState<CustomList[]>([]);
  // Multi-select mode: the selected kanji ids, or null when not selecting.
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const [pickingList, setPickingList] = useState(false);
  const newListPending = useRef(false);
  // Bumped after adding to a list so a list-filtered grid refetches.
  const [listRevision, setListRevision] = useState(0);
  // Ignores responses from superseded requests (fast typing, filter changes).
  const requestId = useRef(0);
  // The progress overview above the grid (JLPT rings, box ladder); reloads when boxes change here.
  const { stats } = useDashboardStats(progressRevision);
  const [troubleCount, setTroubleCount] = useState(0);
  const gridRef = useRef<FlatList<KanjiSummary>>(null);
  const overviewHeight = useRef(0);

  const isSearching = search.trim().length > 0;

  // Writing progress changed (a session, a kanji page, Select mode): the grid's boxes are read again, on the spot when
  // the tab has focus, else on its next focus; the pages already loaded stay loaded.
  const focused = useRef(false);
  const progressStale = useRef(false);
  const latest = useRef({ search, filters, isSearching, loaded: 0 });
  useEffect(() => {
    latest.current = { search, filters, isSearching, loaded: items.length };
  }, [search, filters, isSearching, items.length]);
  const refreshProgress = useCallback(() => {
    progressStale.current = false;
    const { search: text, filters: current, isSearching: searching, loaded } = latest.current;
    const id = ++requestId.current;
    const limit = Math.max(PAGE_SIZE, loaded);
    (searching ? searchKanji(text, SEARCH_LIMIT, current) : browseKanji(current, limit, 0))
      .then((rows) => {
        if (id !== requestId.current) return;
        setItems(rows);
        setHasMore(!searching && rows.length === limit);
      })
      .catch((e: unknown) => {
        if (id === requestId.current) setError(e instanceof Error ? e.message : String(e));
      });
  }, []);
  const seenRevision = useRef(progressRevision);
  useEffect(() => {
    if (progressRevision === seenRevision.current) return;
    seenRevision.current = progressRevision;
    if (focused.current) refreshProgress();
    else progressStale.current = true;
  }, [progressRevision, refreshProgress]);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (progressStale.current) refreshProgress();
      return () => {
        focused.current = false;
      };
    }, [refreshProgress]),
  );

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
      countTroubleKanji()
        .then((n) => {
          if (active) setTroubleCount(n);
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
  }, [search, filters, isSearching, listRevision]);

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
        showLevel={filters.jlpt === 'all'}
      />
    ),
    [selection, filters.jlpt, toggleSelected, openKanji, startSelecting],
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

  /** Puts every selected kanji in a box (or back to New), e.g. kanji already known from before. */
  const setBoxOfSelection = async (status: LeitnerStatus) => {
    if (!selection) return;
    try {
      await setLeitnerStatusMany([...selection], status);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(`${selection.size} kanji moved to ${leitnerName(status)}`);
      setSelection(null);
      notifyProgressChanged();
    } catch (e) {
      Alert.alert('Could not change the boxes', e instanceof Error ? e.message : String(e));
    }
  };

  const chooseList = (value: string | number) => {
    setPickingList(false);
    if (value === NEW_LIST) {
      // Prompted from the sheet's onDismiss: an alert opened while the sheet is still closing gets no keyboard.
      newListPending.current = true;
      return;
    }
    const list = lists.find((l) => l.id === value);
    if (list) void addSelectionTo(list.id, list.name);
  };

  const promptNewList = () => {
    if (!newListPending.current) return;
    newListPending.current = false;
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

  // A ring or a step filters the grid and scrolls it up to just under the overview.
  const showFiltered = (key: 'jlpt' | 'box', value: JlptLevel | LeitnerBox) => {
    setFilter(key, value);
    gridRef.current?.scrollToOffset({ offset: overviewHeight.current, animated: true });
  };

  const sheets = filterSheets(filters, lists);
  const activeFilters = FILTER_ORDER.filter((key) => filters[key] !== 'all');
  // Accent of a filter value: its JLPT level's or writing status's colour.
  const colorFor = (key: FilterKey) => (value: string | number) =>
    key === 'jlpt' && typeof value === 'number'
      ? jlptColor(value as 1 | 2 | 3 | 4 | 5, isDark)
      : key === 'box' && (typeof value === 'number' || value === 'new')
        ? leitnerColor(value === 'new' ? null : (value as 1 | 2 | 3 | 4 | 5), isDark)
        : undefined;
  // The same colours as text shades, for the labels (the accents are for borders and icons).
  const textColorFor = (key: FilterKey, value: string | number) =>
    key === 'jlpt' && typeof value === 'number'
      ? jlptTextColor(value as 1 | 2 | 3 | 4 | 5, isDark)
      : key === 'box' && (typeof value === 'number' || value === 'new')
        ? leitnerTextColor(value === 'new' ? null : (value as 1 | 2 | 3 | 4 | 5), isDark)
        : colors.indigoText;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Search color={colors.textSecondary} size={IconSize.md} />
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

      <View style={styles.toolbar}>
        <ToolbarButton
          icon={<ListFilter color={activeFilters.length > 0 ? colors.onSolid : colors.indigo} size={IconSize.sm} />}
          label={activeFilters.length > 0 ? `Filter · ${activeFilters.length}` : 'Filter'}
          filled={activeFilters.length > 0}
          onPress={() => setFiltersOpen(true)}
        />
        <View style={styles.toolbarSpacer} />
        <ToolbarButton
          icon={selection ? null : <SquareCheck color={colors.indigo} size={IconSize.sm} />}
          label={selection ? 'Cancel' : 'Select'}
          filled={selection !== null}
          onPress={() => setSelection(selection ? null : new Set())}
        />
      </View>

      {activeFilters.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.activeFilters}
          keyboardShouldPersistTaps="handled"
        >
          {activeFilters.map((key) => {
            const accent = colorFor(key)(filters[key]) ?? colors.indigo;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key, 'all')}
                accessibilityRole="button"
                accessibilityLabel={`Remove filter ${sheets[key].title}: ${sheets[key].short}`}
                style={[styles.activeChip, { borderColor: accent }]}
              >
                <Text style={[styles.activeChipLabel, { color: textColorFor(key, filters[key]) }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
                  {sheets[key].short}
                </Text>
                <X color={accent} size={IconSize.sm} />
              </Pressable>
            );
          })}
          <Pressable onPress={resetFilters} hitSlop={8} accessibilityRole="button" style={styles.clearAll}>
            <Text style={[styles.clearAllLabel, { color: colors.textSecondary }]}>Clear all</Text>
          </Pressable>
        </ScrollView>
      ) : null}

      {error ? <Text style={[styles.message, { color: colors.vermilionText }]}>{error}</Text> : null}

      <FlatList
        ref={gridRef}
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
        ListHeaderComponent={
          stats && !isSearching ? (
            <>
              <View
                onLayout={(event) => {
                  overviewHeight.current = event.nativeEvent.layout.height;
                }}
              >
                <KanjiProgress
                  stats={stats}
                  onPressLevel={(level) => showFiltered('jlpt', level)}
                  onPressBox={(box) => showFiltered('box', box)}
                  troubleCount={troubleCount}
                  onPressTrouble={() => router.push('/kanji/trouble')}
                />
              </View>
              {/* Where the grid starts; a ring or a bar scrolls here. */}
              <View style={styles.gridHeading}>
                <SectionTitle>{activeFilters.length > 0 ? 'Matching kanji' : 'All kanji'}</SectionTitle>
                {activeFilters.length === 0 ? (
                  <Text style={[styles.gridCount, { color: colors.textSecondary }]}>
                    {stats.totalKanji.toLocaleString()}
                  </Text>
                ) : null}
              </View>
            </>
          ) : undefined
        }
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
          <FilledButton
            label="Set box"
            size="small"
            variant="outline"
            onPress={() => setPickingBox(true)}
            disabled={selection.size === 0}
          />
          <FilledButton
            label="Add to list"
            size="small"
            onPress={() => setPickingList(true)}
            disabled={selection.size === 0}
          />
        </View>
      ) : null}

      <OptionSheet<string>
        visible={pickingBox}
        title={`Put ${selection?.size ?? 0} kanji in`}
        options={SET_BOX_OPTIONS}
        selected=""
        onSelect={(value) => {
          setPickingBox(false);
          void setBoxOfSelection(value === 'new' ? null : (Number(value) as LeitnerBox));
        }}
        onClose={() => setPickingBox(false)}
      />

      <OptionSheet<string | number>
        visible={pickingList}
        title={`Add ${selection?.size ?? 0} kanji to`}
        options={[...lists.map((l) => ({ value: l.id, label: l.name })), { value: NEW_LIST, label: '＋ New list…' }]}
        selected={NaN}
        onSelect={chooseList}
        onClose={() => setPickingList(false)}
        onDismiss={promptNewList}
      />

      <FilterSheet<FilterKey>
        visible={filtersOpen}
        sections={FILTER_ORDER.map((key) => ({
          key,
          title: sheets[key].title,
          options: sheets[key].options,
          selected: filters[key],
          colorFor: colorFor(key),
        }))}
        onSelect={(key, value) => setFilter(key, value as KanjiFilters[FilterKey])}
        onClearAll={resetFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

/** A soft pill in the browser's toolbar (Filter, Select, Lists); filled when active. */
function ToolbarButton({
  icon,
  label,
  filled = false,
  onPress,
}: {
  icon: ReactNode;
  label: string;
  filled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.toolbarButton,
        {
          backgroundColor: filled ? colors.indigo : colors.indigoSoft,
          borderColor: colors.indigo,
          opacity: pressed ? PRESSED_OPACITY : 1,
        },
      ]}
    >
      {icon}
      <Text style={[styles.toolbarLabel, { color: filled ? colors.onSolid : colors.indigoText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
    fontSize: Type.md,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm + 2,
    paddingBottom: Spacing.xs,
  },
  toolbarSpacer: {
    flex: 1,
  },
  toolbarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md - 4,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toolbarLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  activeFilters: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    maxWidth: 180,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  activeChipLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  clearAll: {
    paddingHorizontal: Spacing.xs,
  },
  clearAllLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  grid: {
    paddingHorizontal: Spacing.md - Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  gridHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  gridCount: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontVariant: ['tabular-nums'],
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
    fontSize: Type.md,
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
