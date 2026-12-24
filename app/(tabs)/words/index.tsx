import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { Bookmark, List, ListFilter, ScanText, SquareCheck, Star, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { FilterSheet } from '@/components/FilterSheet';
import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import type { Option } from '@/components/OptionSheet';
import { SearchField } from '@/components/SearchField';
import { SectionTitle } from '@/components/SectionTitle';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import { encodeSiblings } from '@/components/WordSwiper';
import { IconSize, jlptColor, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  countMyWords,
  countSavedLines,
  getCustomLists,
  getGrammarSettings,
  getLessonPage,
  searchWordsInGroup,
} from '@/services/db';
import { useWordBrowserStore } from '@/store/wordBrowserStore';
import { JLPT_LEVELS, type CustomList, type JlptFilter, type Word } from '@/types/kanji';
import { wordKindOf, type WordFilters, type WordKanjiFilter, type WordKind, type WordKnownFilter } from '@/types/words';

const SEARCH_LIMIT = 120;
const SEARCH_DEBOUNCE_MS = 120;
/** Words of the learner's lesson previewed under the library. */
const LESSON_PREVIEW = 4;

/** The first few words of the learner's lesson they don't know yet; null with no lesson chosen or none left. */
async function lessonPreview(): Promise<{ lesson: number; words: Word[] } | null> {
  const { lesson } = await getGrammarSettings();
  if (lesson === null) return null;
  const page = await getLessonPage(lesson, undefined, { lines: false });
  const words = page.words
    .filter((w) => w.knowledge !== 'known')
    .slice(0, LESSON_PREVIEW)
    .map((w) => ({ ...w.word, knowledge: w.knowledge }));
  return words.length > 0 ? { lesson, words } : null;
}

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
  // Lines saved from videos in Onigi Reader (merged in from the PC); the row shows once there are some.
  const [savedLines, setSavedLines] = useState(0);
  const [myWords, setMyWords] = useState<number | null>(null);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof lessonPreview>>>(null);

  // Loaded after the page is up, and again on focus (words get marked known elsewhere); it never holds anything back.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      countMyWords()
        .then((count) => {
          if (active) setMyWords(count);
        })
        .catch(() => undefined);
      lessonPreview()
        .then((found) => {
          if (active) setPreview(found);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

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
        word={item}
        onPress={selection ? toggle : openWord}
        onLongPress={selection ? undefined : start}
        selected={selection ? selection.has(item.id) : undefined}
      />
    ),
    [openWord, selection, toggle, start],
  );
  const listName = typeof filters.list === 'number' ? lists.find((l) => l.id === filters.list)?.name : undefined;

  const openPreview = (word: Word) =>
    router.push({
      pathname: '/words/[id]',
      params: { id: String(word.id), siblings: encodeSiblings((preview?.words ?? []).map((w) => w.id)) },
    });

  const header = (
    <View>
      {!isSearching ? (
        <>
          <SectionTitle style={styles.title}>Library</SectionTitle>
          <ListRow icon={Star} title="My words" value={myWords ?? undefined} onPress={() => router.push('/words/my-words')} />
          <ListRow icon={List} title="Lists" onPress={() => router.push('/words/lists')} />
          {savedLines > 0 ? (
            <ListRow icon={Bookmark} title="Saved lines" value={savedLines} onPress={() => router.push('/words/saved-lines')} />
          ) : null}
          {preview ? (
            <>
              <SectionTitle style={styles.title}>{`From lesson ${preview.lesson}`}</SectionTitle>
              {preview.words.map((word) => (
                <WordListRow key={word.id} word={word} onPress={openPreview} />
              ))}
            </>
          ) : null}
        </>
      ) : (
        <View style={styles.resultsHead}>
          <SectionTitle style={styles.resultsTitle}>Results</SectionTitle>
          <HeaderAction
            icon={ListFilter}
            label={activeCount > 0 ? `Filter · ${activeCount}` : 'Filter'}
            accessibilityLabel={activeCount > 0 ? `Filter, ${activeCount} active` : 'Filter'}
            onPress={() => setFiltersOpen(true)}
          />
          <HeaderAction
            icon={SquareCheck}
            label={selection ? 'Done' : 'Select'}
            accessibilityLabel={selection ? 'Stop selecting' : 'Select words'}
            onPress={selection ? clear : begin}
          />
        </View>
      )}

      {listName ? (
        <Pressable
          onPress={() => setFilter('list', 'all')}
          accessibilityRole="button"
          accessibilityLabel={`Clear list filter, ${listName}`}
          style={({ pressed }) => [styles.listFilter, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.listFilterLabel, { color: colors.indigoText }]}>List: {listName}</Text>
          <X color={colors.indigoText} size={IconSize.sm} />
        </Pressable>
      ) : null}

      {isSearching && error ? (
        <View style={styles.message}>
          <Text style={[styles.messageText, { color: colors.vermilionText }]}>{error}</Text>
          <FilledButton label="Retry" variant="plain" onPress={() => setRevision((r) => r + 1)} />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <HeaderAction
              icon={ScanText}
              label="Breakdown"
              accessibilityLabel="Sentence breakdown"
              onPress={() => router.push('/words/breakdown')}
            />
          ),
        }}
      />
      <View style={styles.top}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Japanese, reading or meaning" label="Search words" />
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
            <View style={styles.message}>
              <Text style={[styles.messageText, { color: colors.textSecondary }]}>No matches</Text>
              {activeCount > 0 ? <FilledButton label="Clear filters" variant="plain" onPress={resetFilters} /> : null}
            </View>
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  top: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  list: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  listSelecting: {
    paddingBottom: 160,
  },
  title: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  resultsHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.md,
    marginTop: Spacing.sm,
  },
  resultsTitle: {
    flex: 1,
  },
  listFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    minHeight: 44,
  },
  listFilterLabel: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
  },
  message: {
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  messageText: {
    ...TextStyles.body,
    textAlign: 'center',
  },
  footer: {
    paddingVertical: Spacing.lg,
  },
});
