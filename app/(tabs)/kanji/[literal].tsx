import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';

import { KanjiFacts } from '@/components/kanji/KanjiFacts';
import { KanjiHero } from '@/components/kanji/KanjiHero';
import { KanjiLists } from '@/components/kanji/KanjiLists';
import { KanjiWords } from '@/components/kanji/KanjiWords';
import { Lookalikes } from '@/components/kanji/Lookalikes';
import { MySentences } from '@/components/kanji/MySentences';
import { TrickyNote } from '@/components/kanji/TrickyNote';
import { WritingStatus } from '@/components/kanji/WritingStatus';
import { useReducedMotion } from '@/components/Motion';
import { NoteCard } from '@/components/NoteCard';
import { RadicalTree } from '@/components/RadicalTree';
import { Section } from '@/components/Section';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { KanjiWordRelations } from '@/components/WordRelations';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, ReadingColumn, Spacing, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import {
  deleteCustomSentence,
  getCustomSentences,
  getKanjiDetails,
  getListsForKanji,
  setLeitnerStatus,
} from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import type { CustomList, CustomSentence, KanjiDetails, KanjiSummary, LeitnerStatus } from '@/types/kanji';
import { groupWordsByReading, splitReadingGroups } from '@/utils/readingGroups';

/** Words shown under each reading until "Show all". */
const WORDS_PER_READING = 3;

interface ScreenData {
  literal: string;
  details: KanjiDetails | null;
  lists: CustomList[];
  sentences: CustomSentence[];
}

/**
 * A kanji's page, top to bottom: the glyph with its meaning and readings, writing practice, its words, the learner's
 * progress, lookalikes, parts, facts, related words, note, sentences and lists.
 */
export default function KanjiDetailScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);
  const [data, setData] = useState<ScreenData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped by Retry, which reads again.
  const [attempt, setAttempt] = useState(0);
  const [allWords, setAllWords] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const progressY = useRef(0);
  // Where "In words" starts and where each of its groups sits in it, for the hero's readings to jump to.
  const wordsY = useRef(0);
  const groupY = useRef(new Map<string, number>());
  // The header shows the kanji only once the big glyph has scrolled away (it would say the same thing twice).
  const glyphBottom = useRef(0);
  const [titleShown, setTitleShown] = useState(false);

  // Reload on every focus: returning from the sentence editor or list sheet must show their changes.
  useFocusEffect(
    useCallback(() => {
      void attempt;
      let active = true;
      (async () => {
        const details = await getKanjiDetails(literal);
        const [lists, sentences] = details
          ? await Promise.all([getListsForKanji(details.id), getCustomSentences(details.id)])
          : [[], []];
        if (active) {
          setData({ literal, details, lists, sentences });
          setError(null);
        }
      })().catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
      return () => {
        active = false;
      };
    }, [literal, attempt]),
  );

  const current = data?.literal === literal ? data : null;
  const details = current?.details ?? null;

  const changeLeitner = useCallback(
    async (status: LeitnerStatus) => {
      if (!details) return;
      setData((d) => (d?.details ? { ...d, details: { ...d.details, leitnerBox: status } } : d));
      try {
        await setLeitnerStatus(details.id, status);
        notifyProgressChanged();
      } catch (e) {
        Alert.alert('Could not update progress', e instanceof Error ? e.message : String(e));
        setData((d) => (d?.details ? { ...d, details: { ...d.details, leitnerBox: details.leitnerBox } } : d));
      }
    },
    [details, notifyProgressChanged],
  );

  const scrollTo = useCallback(
    (y: number) => scrollRef.current?.scrollTo({ y: Math.max(0, y - Spacing.md), animated: !reducedMotion }),
    [reducedMotion],
  );

  if (!current || !details) {
    if (error) {
      return (
        <ErrorView
          text={error}
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      );
    }
    return current ? <EmptyView text={`${literal} is not in the dictionary.`} /> : <LoadingView />;
  }

  const groups = groupWordsByReading(details.onyomi, details.kunyomi, details.words, allWords ? Infinity : WORDS_PER_READING);
  const { rows, alsoRead } = splitReadingGroups(groups);
  const shown = rows.reduce((sum, group) => sum + group.words.length, 0);
  const kanjiId = String(details.id);
  const compare = (other: KanjiSummary) => router.push(routes.kanji.compare(details.literal, other.literal));
  const editSentence = (sentenceId?: number) =>
    router.push(
      routes.kanji.sentence({
        kanjiId,
        literal: details.literal,
        ...(sentenceId === undefined ? null : { sentenceId: String(sentenceId) }),
      }),
    );

  const confirmDeleteSentence = (sentence: CustomSentence) => {
    Alert.alert('Delete sentence?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteCustomSentence(sentence.id)
            .then(() => setData((d) => (d ? { ...d, sentences: d.sentences.filter((s) => s.id !== sentence.id) } : d)))
            .catch((e: unknown) => Alert.alert('Could not delete', e instanceof Error ? e.message : String(e)));
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          // `title` stays the kanji, so a page opened from here still says ‹ 国.
          title: details.literal,
          headerTitle: ({ children }) =>
            titleShown ? (
              <Text style={[styles.headerTitle, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>
                {children}
              </Text>
            ) : null,
          headerRight: () => (
            <Pressable
              onPress={() => scrollTo(progressY.current)}
              style={({ pressed }) => [styles.headerButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              accessibilityRole="button"
              accessibilityLabel="Your progress"
              accessibilityHint="Scrolls down to it"
            >
              <Ellipsis color={colors.indigo} size={IconSize.lg} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        scrollEventThrottle={16}
        onScroll={(event) => {
          const past = event.nativeEvent.contentOffset.y > glyphBottom.current;
          setTitleShown((was) => (was === past ? was : past));
        }}
      >
        <KanjiHero
          key={details.literal}
          details={details}
          groups={groups}
          onJump={(key) => {
            const y = groupY.current.get(key);
            if (y !== undefined) scrollTo(wordsY.current + y);
          }}
          onPractise={() => router.push({ pathname: '/practice/[literal]', params: { literal: details.literal } })}
          onSheet={() => router.push({ pathname: '/sheet/[literal]', params: { literal: details.literal } })}
          onGlyphLayout={(event) => {
            glyphBottom.current = Spacing.md + event.nativeEvent.layout.height;
          }}
        />

        {details.isTrouble ? <TrickyNote details={details} onCompare={compare} /> : null}

        <View
          onLayout={(event) => {
            wordsY.current = event.nativeEvent.layout.y;
          }}
        >
          <KanjiWords
            groups={rows}
            alsoRead={alsoRead}
            literal={details.literal}
            onOpenWord={(word) => router.push(routes.kanji.word(word.id))}
            onKnownChange={(wordId, knowledge) =>
              setData((d) =>
                d?.details
                  ? { ...d, details: { ...d.details, words: d.details.words.map((w) => (w.id === wordId ? { ...w, knowledge } : w)) } }
                  : d,
              )
            }
            hasMore={allWords || details.words.length > shown}
            showingAll={allWords}
            onToggleAll={() => setAllWords((v) => !v)}
            onGroupLayout={(key, event) => {
              groupY.current.set(key, event.nativeEvent.layout.y);
            }}
          />
        </View>

        {/* The header's ⋯ scrolls here. */}
        <View
          onLayout={(event) => {
            progressY.current = event.nativeEvent.layout.y;
          }}
        >
          <WritingStatus status={details.leitnerBox} onChange={(status) => void changeLeitner(status)} />
        </View>

        {details.lookalikes.length > 0 ? <Lookalikes lookalikes={details.lookalikes} onCompare={compare} /> : null}

        <Section title={`Radical ${details.radical} · ${details.radicalName} (${details.radicalNumber})`}>
          <RadicalTree
            components={details.components}
            componentKanji={details.componentKanji}
            radical={details.radical}
            radicalName={details.radicalName}
            onOpenKanji={(target) => router.push(routes.kanji.page(target))}
          />
        </Section>

        <KanjiFacts details={details} />

        {details.wordRelations.length > 0 ? (
          <Section title="Similar & opposite words">
            <KanjiWordRelations entries={details.wordRelations} onOpenWord={(word) => router.push(routes.kanji.word(word.id))} />
          </Section>
        ) : null}

        <NoteCard
          key={details.id}
          subject={{ kind: 'kanji', id: details.id, literal: details.literal }}
          note={details.note}
          onSaved={(note) => setData((d) => (d?.details ? { ...d, details: { ...d.details, note } } : d))}
        />

        <MySentences
          sentences={current.sentences}
          literal={details.literal}
          onAdd={() => editSentence()}
          onEdit={(sentence) => editSentence(sentence.id)}
          onDelete={confirmDeleteSentence}
        />

        <KanjiLists
          lists={current.lists}
          onOpen={(list) => router.push(routes.list(list.id))}
          onAdd={() => router.push(routes.kanji.addToList(kanjiId, details.literal))}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  headerTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.button,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
