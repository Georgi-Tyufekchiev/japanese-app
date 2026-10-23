import { useRouter } from 'expo-router';
import { BookText, ListFilter, Search, Signpost } from 'lucide-react-native';
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { BreakdownShortcut } from '@/components/BreakdownShortcut';
import { FilterSheet } from '@/components/FilterSheet';
import type { Option } from '@/components/OptionSheet';
import { Fonts, jlptColor, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { browseWords, searchWordsInGroup } from '@/services/db';
import { useWordBrowserStore } from '@/store/wordBrowserStore';
import { JLPT_LEVELS, type JlptFilter, type Word } from '@/types/kanji';
import type { WordFilters, WordGroup, WordGroupFilter, WordKanjiFilter } from '@/types/words';
import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { displayForm, usuallyKana } from '@/utils/grammarNotes';

const PAGE_SIZE = 60;
const SEARCH_LIMIT = 120;
const SEARCH_DEBOUNCE_MS = 120;

/** The quick choices above the list; the filter sheet has the finer groups. */
const QUICK_GROUPS: readonly Option<WordGroupFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'verb', label: 'Verbs' },
  { value: 'i-adjective', label: 'い-adjectives' },
  { value: 'na-adjective', label: 'な-adjectives' },
];

const GROUP_OPTIONS: readonly Option<WordGroupFilter>[] = [
  { value: 'all', label: 'Verbs & adjectives' },
  { value: 'verb', label: 'All verbs' },
  { value: 'u-verb', label: 'u-verbs (godan)' },
  { value: 'ru-verb', label: 'ru-verbs (ichidan)' },
  { value: 'irregular', label: '来る' },
  { value: 'suru-verb', label: 'する verbs' },
  { value: 'adjective', label: 'All adjectives' },
  { value: 'i-adjective', label: 'い-adjectives' },
  { value: 'na-adjective', label: 'な-adjectives' },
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
  // Ignores responses from superseded requests (fast typing, filter changes).
  const requestId = useRef(0);

  const isSearching = search.trim().length > 0;
  const activeCount =
    (QUICK_GROUPS.some((g) => g.value === filters.group) ? 0 : 1) +
    (filters.jlpt === 'all' ? 0 : 1) +
    (filters.kanji === 'all' ? 0 : 1);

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
  }, [search, filters, isSearching]);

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

  const renderItem = useCallback(({ item }: { item: Word }) => <WordRow word={item} onPress={openWord} />, [openWord]);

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
        </View>
      </View>
      <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Search color={colors.textSecondary} size={18} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="食べる, taberu or eat"
          placeholderTextColor={colors.textSecondary}
          style={[styles.searchInput, { color: colors.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Search verbs and adjectives"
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
                <Text style={[styles.quickLabel, { color: selected ? '#FFFFFF' : colors.text }]}>{option.label}</Text>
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
          <ListFilter color={activeCount > 0 ? '#FFFFFF' : colors.indigo} size={16} />
          {activeCount > 0 ? <Text style={styles.filterCount}>{activeCount}</Text> : null}
        </Pressable>
      </View>

      {error ? <Text style={[styles.message, { color: colors.vermilion }]}>{error}</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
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
                ? 'No verb or adjective matches this search and these filters.'
                : 'No verbs or adjectives match these filters.'}
            </Text>
          )
        }
        ListFooterComponent={loading ? <ActivityIndicator style={styles.footer} color={colors.indigo} /> : undefined}
      />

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
        ]}
        onSelect={(key, value) => setFilter(key, value as WordFilters[FilterKey])}
        onClearAll={resetFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

/** A tile linking to another part of the Words tab (Grammar, こそあど). */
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

/** Group badge colours: verbs indigo, い-adjectives sage, な-adjectives amber, nouns + する vermilion. */
function groupAccent(group: WordGroup | null, colors: ReturnType<typeof useTheme>['colors']) {
  if (group === 'i-adjective') return { fg: colors.sage, bg: colors.sageSoft };
  if (group === 'na-adjective') return { fg: colors.amber, bg: colors.amberSoft };
  if (group === 'suru-noun') return { fg: colors.vermilion, bg: colors.vermilionSoft };
  return { fg: colors.indigo, bg: colors.indigoSoft };
}

const WordRow = memo(function WordRow({ word, onPress }: { word: Word; onPress: (word: Word) => void }) {
  const { colors, isDark } = useTheme();
  const group = wordGroup(word.conjugation);
  const accent = groupAccent(group, colors);
  const shown = displayForm(word);
  // Under the headword: the reading, or the kanji spelling when the word is usually written in kana.
  const sub = usuallyKana(word.senses) ? (word.word !== word.reading ? word.word : null) : word.reading;
  return (
    <Pressable
      onPress={() => onPress(word)}
      accessibilityRole="button"
      accessibilityLabel={`${shown}, ${word.reading}, ${word.meaning}${group ? `, ${WORD_GROUP_LABELS[group]}` : ''}`}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.border : colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.headword}>
        <Text style={[styles.word, { color: colors.text }]} numberOfLines={1}>
          {shown}
        </Text>
        {sub ? (
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2}>
          {word.meaning}
        </Text>
        <View style={styles.badges}>
          {group ? (
            <Text style={[styles.badge, { color: accent.fg, backgroundColor: accent.bg }]}>
              {WORD_GROUP_LABELS[group]}
            </Text>
          ) : null}
          {word.jlpt ? (
            <Text style={[styles.jlpt, { color: jlptColor(word.jlpt, isDark) }]}>N{word.jlpt}</Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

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
    gap: Spacing.sm,
  },
  sectionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm,
    borderRadius: 12,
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
    borderRadius: 12,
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
    borderRadius: 16,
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
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterCount: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  headword: {
    width: 112,
  },
  word: {
    fontFamily: Fonts.ui,
    fontSize: 22,
  },
  sub: {
    fontFamily: Fonts.ui,
    fontSize: 12,
  },
  rowBody: {
    flex: 1,
    gap: 4,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: 15,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  badge: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    fontFamily: Fonts.ui,
    fontSize: 11,
  },
  jlpt: {
    fontFamily: Fonts.latin,
    fontSize: 12,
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
