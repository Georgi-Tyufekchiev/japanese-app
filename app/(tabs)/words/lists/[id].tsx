import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpenCheck, ClipboardPaste, Ellipsis, Languages, Pencil, ScanText, Shapes, Star } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { KANJI_GRID_COLUMNS, KanjiGridCard } from '@/components/KanjiGridCard';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { SearchField } from '@/components/SearchField';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import { encodeSiblings } from '@/components/WordSwiper';
import { Fonts, IconSize, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  addListToMyWords,
  deleteCustomList,
  getCustomList,
  getKanjiInList,
  getWordsInList,
  getWritingQueue,
  getWritingSettings,
  renameCustomList,
  setKanjiInList,
} from '@/services/db';
import { hasNativeInput } from '@/services/nativeInput';
import type { CustomList, KanjiSummary, Word } from '@/types/kanji';
import type { ReviewMode } from '@/utils/wordReview';
import { encodeWritingSource } from '@/types/review';
import { kanjiMatchesFilter, wordMatchesFilter } from '@/utils/listFilter';

interface ListData {
  id: number;
  list: CustomList | null;
  kanji: KanjiSummary[];
  words: Word[];
  /** Kanji in the list to review today: due plus new within the daily limit. */
  left: number;
}

/** One custom list: its kanji as a grid, then its words; rename or delete it from the header menu. */
export default function ListDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const listId = Number(params.id);
  const router = useRouter();
  const { colors } = useTheme();
  const [data, setData] = useState<ListData | null>(null);
  // Bumped after renames and removals so the focus effect reloads.
  const [revision, setRevision] = useState(0);
  // The search field: narrows the kanji and the words to what matches (client-side, over what is loaded).
  const [filter, setFilter] = useState('');
  // Which practice is asking "how many?" before it starts: the list's kanji, or its words.
  const [countFor, setCountFor] = useState<'kanji' | ReviewMode | null>(null);
  const source = useMemo(() => ({ kind: 'list', listId }) as const, [listId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getCustomList(listId),
        getKanjiInList(listId),
        getWordsInList(listId),
        getWritingSettings().then((settings) => getWritingQueue(source, settings.dailyNewLimit)),
      ])
        .then(([list, kanji, words, queue]) => {
          if (active) setData({ id: listId, list, kanji, words, left: queue.due.length + queue.fresh.length });
        })
        .catch((e: unknown) => Alert.alert('Could not load list', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [listId, source, revision]),
  );

  const current = data?.id === listId ? data : null;
  const list = current?.list ?? null;
  const filtering = filter.trim().length > 0;
  const shownKanji = useMemo(
    () => current?.kanji.filter((k) => kanjiMatchesFilter(k, filter)) ?? [],
    [current?.kanji, filter],
  );
  const shownWords = useMemo(
    () => current?.words.filter((w) => wordMatchesFilter(w, filter)) ?? [],
    [current?.words, filter],
  );

  const openKanji = useCallback(
    (kanji: KanjiSummary) => router.push({ pathname: '/kanji/[literal]', params: { literal: kanji.literal } }, { withAnchor: true }),
    [router],
  );

  const confirmRemove = useCallback(
    (kanji: KanjiSummary) => {
      Alert.alert(`Remove ${kanji.literal} from this list?`, undefined, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setKanjiInList(listId, kanji.id, false)
              .then(() => setRevision((r) => r + 1))
              .catch((e: unknown) => Alert.alert('Could not remove', e instanceof Error ? e.message : String(e)));
          },
        },
      ]);
    },
    [listId],
  );

  // The words shown go along, so the word page can swipe to the next / previous one (WordSwiper).
  const listWords = shownWords;
  const openWord = useCallback(
    (word: Word) =>
      router.push({
        pathname: '/words/[id]',
        params: { id: String(word.id), siblings: encodeSiblings(listWords.map((w) => w.id)) },
      }),
    [router, listWords],
  );

  // Select mode for the list's words: mark known, add to My words or another list, remove (WordSelectionBar).
  const { selection, toggle, start, clear } = useWordSelection();

  const renderItem = useCallback(
    ({ item }: { item: KanjiSummary }) => (
      <KanjiGridCard kanji={item} onPress={openKanji} onLongPress={confirmRemove} />
    ),
    [openKanji, confirmRemove],
  );

  if (!current || !list) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {current && !list ? (
          <Text style={{ color: colors.textSecondary, fontFamily: Fonts.latin }}>This list no longer exists.</Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  const rename = () => {
    Alert.prompt(
      'Rename list',
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: (name?: string) => {
            renameCustomList(listId, name ?? '')
              .then(() => setRevision((r) => r + 1))
              .catch((e: unknown) => Alert.alert('Could not rename', e instanceof Error ? e.message : String(e)));
          },
        },
      ],
      'plain-text',
      list.name,
    );
  };

  const confirmDelete = () => {
    Alert.alert(
      `Delete “${list.name}”?`,
      'The kanji and words stay in the dictionary and keep their progress; only the list is removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteCustomList(listId)
              .then(() => router.back())
              .catch((e: unknown) => Alert.alert('Could not delete', e instanceof Error ? e.message : String(e)));
          },
        },
      ],
    );
  };

  const openMenu = () => {
    Alert.alert(list.name, undefined, [
      { text: 'Rename', onPress: rename },
      { text: 'Delete list', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  /** Every word of the list becomes a flashcard in My words (their own deck, with its own daily limit). */
  const addAllToMyWords = (count: number) => {
    addListToMyWords(listId)
      .then((added) =>
        Alert.alert(
          added > 0 ? `${added} words added to My words` : 'Already in My words',
          added > 0
            ? `${count - added > 0 ? `${count - added} were there already. ` : ''}They come in as new flashcards on the Review tab's My words tile, a few each day.`
            : undefined,
        ),
      )
      .catch((e: unknown) => Alert.alert('Could not add words', e instanceof Error ? e.message : String(e)));
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: list.name,
          headerRight: () => (
            <Pressable onPress={openMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel="List options">
              <Ellipsis color={colors.indigo} size={IconSize.lg} />
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={shownKanji}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => String(item.id)}
        numColumns={KANJI_GRID_COLUMNS}
        renderItem={renderItem}
        contentContainerStyle={[styles.grid, selection && styles.gridSelecting]}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.actions}>
              {current.kanji.length > 0 ? (
                <FilledButton
                  // Graded while something is due or new; otherwise practice, as long as the learner picks.
                  label={current.left > 0 ? `Review · ${current.left}` : 'Practice'}
                  icon={Pencil}
                  onPress={() =>
                    current.left > 0
                      ? router.push({ pathname: '/session', params: { source: encodeWritingSource(source) } })
                      : setCountFor('kanji')
                  }
                  style={styles.action}
                />
              ) : null}
              <FilledButton
                label="Paste kanji"
                icon={ClipboardPaste}
                variant="outline"
                onPress={() =>
                  router.push({ pathname: '/words/lists/paste', params: { listId: String(listId), name: list.name } })
                }
                style={styles.action}
              />
            </View>
            {current.kanji.length + current.words.length > 0 ? (
              <SearchField
                value={filter}
                onChangeText={setFilter}
                placeholder="Find in this list: 食べる, taberu, eat"
                label="Search this list"
              />
            ) : null}
            {filtering && current.kanji.length > 0 ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {shownKanji.length} of {current.kanji.length} kanji
              </Text>
            ) : current.kanji.length > 0 ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {current.kanji.length} kanji · Reviews include what&apos;s due here plus your daily new kanji. Long-press
                a kanji to remove it.
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          filtering ? undefined : (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              No kanji yet. Paste some text with kanji, use Select in the Kanji tab, or open a kanji and tap “Add to
              list”.
            </Text>
          )
        }
        ListFooterComponent={
          filtering ? (
            <View style={styles.words}>
              {shownKanji.length + shownWords.length === 0 ? (
                <Text style={[styles.empty, { color: colors.textSecondary }]}>No match in this list</Text>
              ) : null}
              {shownWords.length > 0 ? (
                <>
                  <Text style={[styles.wordsTitle, { color: colors.textSecondary }]}>
                    Words · {shownWords.length} of {current.words.length}
                  </Text>
                  {shownWords.map((word) => (
                    <WordListRow
                      key={word.id}
                      word={word}
                      onPress={selection ? toggle : openWord}
                      onLongPress={selection ? undefined : start}
                      selected={selection ? selection.has(word.id) : undefined}
                    />
                  ))}
                </>
              ) : null}
            </View>
          ) : (
          <View style={styles.words}>
            <Text style={[styles.wordsTitle, { color: colors.textSecondary }]}>
              Words{current.words.length > 0 ? ` · ${current.words.length}` : ''}
            </Text>
            {hasNativeInput ? (
              <FilledButton
                label="Words from a photo"
                icon={ScanText}
                variant="outline"
                onPress={() =>
                  router.push({ pathname: '/words/lists/photo-words', params: { listId: String(listId) } })
                }
              />
            ) : null}
            {current.words.length === 0 ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                Open a word (Words tab, or a word sheet) and tap “Add to list” to collect the verbs and adjectives
                of a lesson here.
              </Text>
            ) : (
              <>
                <View style={styles.actions}>
                  <FilledButton
                    label="Meanings"
                    icon={BookOpenCheck}
                    variant="outline"
                    onPress={() => setCountFor('meaning')}
                    style={styles.action}
                  />
                  <FilledButton
                    label="English to Japanese"
                    icon={Languages}
                    variant="outline"
                    onPress={() => setCountFor('produce')}
                    style={styles.action}
                  />
                  {current.words.some((w) => w.conjugation !== null) ? (
                    <FilledButton
                      label="Forms"
                      icon={Shapes}
                      variant="outline"
                      onPress={() => setCountFor('forms')}
                      style={styles.action}
                    />
                  ) : null}
                </View>
                <FilledButton
                  label="Add words to My words"
                  icon={Star}
                  variant="outline"
                  color={colors.amber}
                  onPress={() => addAllToMyWords(current.words.length)}
                />
                {current.words.map((word) => (
                  <WordListRow
                    key={word.id}
                    word={word}
                    onPress={selection ? toggle : openWord}
                    onLongPress={selection ? undefined : start}
                    selected={selection ? selection.has(word.id) : undefined}
                  />
                ))}
                <Text style={[styles.hint, { color: colors.textSecondary }]}>
                  Practise the words: Meanings (what it means, how it is read) or Forms (one basic form of each
                  verb and adjective). Long-press a word to select several: mark them known, add them to My words or
                  another list, or remove them.
                </Text>
              </>
            )}
          </View>
          )
        }
      />
      {selection && current.list ? (
        <WordSelectionBar
          ids={[...selection]}
          context={{ kind: 'list', listId, name: current.list.name }}
          onChanged={() => setRevision((r) => r + 1)}
          onClear={clear}
        />
      ) : null}
      <PracticeCountSheet
        visible={countFor !== null}
        noun={countFor === 'kanji' ? 'kanji' : 'words'}
        onStart={(count) =>
          countFor === 'kanji'
            ? router.push({ pathname: '/session', params: { source: encodeWritingSource(source), mode: 'practice', count } })
            : router.push({ pathname: '/drills/words', params: { listId: String(listId), mode: countFor ?? 'meaning', count } })
        }
        onClose={() => setCountFor(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gridSelecting: {
    paddingBottom: 160,
  },
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    padding: Spacing.md - Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  header: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: Spacing.sm,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  words: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.md,
  },
  wordsTitle: {
    ...SECTION_TITLE_STYLE,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});
