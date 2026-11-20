import { useFocusEffect, useRouter } from 'expo-router';
import { FileUp, Layers, ScanText } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { SearchField } from '@/components/SearchField';
import { Section } from '@/components/Section';
import { WordListRow } from '@/components/WordListRow';
import { useWordSelection, WordSelectionBar } from '@/components/WordSelectionBar';
import { encodeSiblings } from '@/components/WordSwiper';
import { Fonts, Spacing, Type } from '@/constants/theme';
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
 * My words: the learner's own flashcards (any dictionary word), with a Study button, the Shirabe Jisho
 * import, and every word in the order added (newest first). Long-press a word to take it out.
 */
export default function MyWordsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [state, setState] = useState<MyWordsState | null>(null);
  const [filter, setFilter] = useState('');

  const load = useCallback(() => {
    let active = true;
    (async () => {
      const settings = await getFlashcardSettings();
      const [words, queue] = await Promise.all([getMyWords(), getFlashcardQueue(settings, new Date(), 'mine')]);
      if (active) {
        setState({ words, due: queue.due.length, fresh: queue.fresh.length, newPerDay: settings.myWordsNewPerDay });
      }
    })().catch((e: unknown) => Alert.alert('Could not load My words', e instanceof Error ? e.message : String(e)));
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
  const { selection, toggle, start, clear } = useWordSelection();

  if (!state) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const left = state.due + state.fresh;
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <FlatList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, selection && styles.contentSelecting]}
        data={words ?? state.words}
        keyboardShouldPersistTaps="handled"
        extraData={selection}
        keyExtractor={(word) => String(word.id)}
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
            <Section>
              {state.words.length > 0 ? (
                <FilledButton
                  label={left > 0 ? `Study · ${state.due} due · ${state.fresh} new` : 'Practise My words'}
                  icon={Layers}
                  color={colors.amber}
                  onPress={() =>
                    router.push({
                      pathname: '/flashcards',
                      params: left > 0 ? { deck: 'mine' } : { deck: 'mine', mode: 'practice' },
                    })
                  }
                />
              ) : null}
              <FilledButton
                label="Import from Shirabe Jisho"
                icon={FileUp}
                variant="outline"
                color={colors.amber}
                onPress={() => router.push('/words/import')}
              />
              {/* Reading text from a picture needs the installed app (modules/kanji-input). */}
              {hasNativeInput ? (
                <FilledButton
                  label="Words from a photo"
                  icon={ScanText}
                  variant="outline"
                  color={colors.amber}
                  onPress={() => router.push({ pathname: '/words/photo-words', params: { mine: '1' } })}
                />
              ) : null}
            </Section>
            {state.words.length > 0 ? (
              <SearchField
                value={filter}
                onChangeText={setFilter}
                placeholder="Find a word: 食べる, taberu, eat"
                label="Search My words"
              />
            ) : null}
            <View style={styles.countRow}>
              <Text style={[styles.count, { color: colors.textSecondary }]}>
                {state.words.length === 0
                  ? 'No words yet'
                  : words && words.length < state.words.length
                    ? `${words.length} of ${state.words.length} words`
                    : `${state.words.length} ${state.words.length === 1 ? 'word' : 'words'} · newest first`}
              </Text>
              <InfoButton
                title="My words"
                text={[
                  `Words you add become flashcards with a daily limit of their own (${state.newPerDay} new a day), so they never take your kanji cards’ places.`,
                  'Add a word from its page or a list’s page, or import from Shirabe Jisho. Long-press a word to select several.',
                ]}
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          state.words.length > 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>No match in this list</Text>
          ) : undefined
        }
      />
      {selection ? (
        <WordSelectionBar ids={[...selection]} context={{ kind: 'mine' }} onChanged={load} onClear={clear} />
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  header: {
    gap: Spacing.md,
    marginBottom: Spacing.xs,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});
