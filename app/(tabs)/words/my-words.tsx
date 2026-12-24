import { useFocusEffect, useRouter } from 'expo-router';
import { FileUp, Layers, ScanText, SquareCheck } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { SearchField } from '@/components/SearchField';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import { encodeSiblings } from '@/components/WordSwiper';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getFlashcardQueue, getFlashcardSettings, getMyWords } from '@/services/db';
import { hasNativeInput } from '@/services/nativeInput';
import type { Word } from '@/types/kanji';
import { wordMatchesFilter } from '@/utils/listFilter';

interface MyWordsState {
  words: Word[];
  due: number;
  fresh: number;
  newPerDay: number;
}

/**
 * My words: the learner's own flashcards (any dictionary word). The two ways to add many, the search and every word
 * in the order added (newest first); Study with its scope sits at the bottom. Select (or a long press) marks several.
 */
export default function MyWordsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [state, setState] = useState<MyWordsState | null>(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let active = true;
    (async () => {
      const settings = await getFlashcardSettings();
      const [words, queue] = await Promise.all([getMyWords(), getFlashcardQueue(settings, new Date(), 'mine')]);
      if (active) {
        setState({ words, due: queue.due.length, fresh: queue.fresh.length, newPerDay: settings.myWordsNewPerDay });
        setError(null);
      }
    })().catch((e: unknown) => {
      if (!active) return;
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      Alert.alert('Could not load My words', message);
    });
    return () => {
      active = false;
    };
  }, []);
  useFocusEffect(load);

  // The words go along, so the word page can swipe to the next / previous one (WordSwiper).
  // Searching narrows the list (and the swipe order) to the words that match.
  const words = useMemo(() => state?.words.filter((w) => wordMatchesFilter(w, filter)), [state?.words, filter]);
  const openWord = useCallback(
    (word: Word) =>
      router.push({
        pathname: '/words/[id]',
        params: { id: String(word.id), siblings: encodeSiblings((words ?? []).map((w) => w.id)) },
      }),
    [router, words],
  );
  // Select mode: mark many known, add them to a list, or take them out of My words (WordSelectionBar).
  const { selection, toggle, start, clear, begin } = useWordSelection();

  if (!state) {
    return error ? (
      <ErrorView
        text="My words could not be loaded."
        onRetry={() => {
          setError(null);
          load();
        }}
      />
    ) : (
      <LoadingView />
    );
  }

  const left = state.due + state.fresh;
  const total = state.words.length;
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <FlatList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, selection && styles.contentSelecting]}
        data={words ?? state.words}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        extraData={selection}
        keyExtractor={(word) => String(word.id)}
        initialNumToRender={12}
        windowSize={9}
        renderItem={({ item }) => (
          <WordListRow
            word={item}
            onPress={selection ? toggle : openWord}
            onLongPress={selection ? undefined : start}
            selected={selection ? selection.has(item.id) : undefined}
          />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            {total > 0 ? (
              <SearchField value={filter} onChangeText={setFilter} placeholder="Japanese, reading or meaning" label="Search My words" />
            ) : null}
            <View>
              <ListRow icon={FileUp} title="Import from Shirabe Jisho" onPress={() => router.push('/words/import')} />
              {/* Reading text from a picture needs the installed app (modules/kanji-input). */}
              {hasNativeInput ? (
                <ListRow
                  icon={ScanText}
                  title="Words from a photo"
                  onPress={() => router.push({ pathname: '/words/photo-words', params: { mine: '1' } })}
                />
              ) : null}
            </View>
            {total > 0 ? (
              <View style={styles.countRow}>
                <Text style={[styles.count, { color: colors.textSecondary }]}>
                  {words && words.length < total ? `${words.length} of ${total} words` : `${total} ${total === 1 ? 'word' : 'words'} · newest first`}
                </Text>
                <InfoButton
                  title="My words"
                  text={[
                    `Words you add become flashcards with a daily limit of their own (${state.newPerDay} new a day), so they never take your kanji cards’ places.`,
                    'Add a word from its page or a list’s page, or import from Shirabe Jisho. Long-press a word to select several.',
                  ]}
                />
                <View style={styles.spacer} />
                <HeaderAction
                  icon={SquareCheck}
                  label={selection ? 'Done' : 'Select'}
                  accessibilityLabel={selection ? 'Stop selecting' : 'Select words'}
                  onPress={selection ? clear : begin}
                />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          total > 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>No match in this list</Text>
          ) : (
            <EmptyView text="No words yet." />
          )
        }
      />
      {selection ? (
        <WordSelectionBar ids={[...selection]} context={{ kind: 'mine' }} onChanged={load} onClear={clear} />
      ) : total > 0 ? (
        <ActionBar safeArea={false}>
          <FilledButton
            label={left > 0 ? `Study · ${state.due} due · ${state.fresh} new` : 'Practise My words'}
            icon={Layers}
            onPress={() =>
              router.push({
                pathname: '/flashcards',
                params: left > 0 ? { deck: 'mine' } : { deck: 'mine', mode: 'practice' },
              })
            }
          />
        </ActionBar>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  contentSelecting: {
    paddingBottom: 160,
  },
  content: {
    ...ReadingColumn,
    flexGrow: 1,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  header: {
    gap: Spacing.sm,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  count: {
    ...TextStyles.meta,
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
  spacer: {
    flex: 1,
  },
  empty: {
    ...TextStyles.body,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});
