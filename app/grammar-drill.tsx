import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeedbackBurst } from '@/components/Celebrate';
import { DrillSummary, type SummaryMiss } from '@/components/DrillSummary';
import { GrammarQuestion } from '@/components/drills/GrammarQuestion';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import type { QuestionAnswer } from '@/components/drills/question';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useSessionAnswers } from '@/hooks/useSessionAnswers';
import { useTheme } from '@/hooks/useTheme';
import { recordPracticeAnswer } from '@/services/db';
import { buildGrammarDrill } from '@/services/db/grammarDrill';
import { grammarDrillTitle, grammarMissChip } from '@/utils/grammarDrillView';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';

type Phase = 'loading' | 'error' | 'asking' | 'done';

/** A fresh seed per session: Again asks other sentences, and the same lesson twice is not the same drill. */
const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

/** Each answer is one grammar row in `practice_log`, for the item's pattern. */
const saveGrammarAnswer = (item: GrammarDrillItem, answer: QuestionAnswer) =>
  recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: item.patternId, correct: answer.correct });

/**
 * The lesson grammar drill (docs/grammar-drill.md, UI), opened from a lesson page's Grammar part: up to ten sentences,
 * each with a particle or a form blanked, then the summary with the patterns missed. Every answer is saved as it is
 * given, so ✕ closes at once. Not a Practice format: it is reached only from the lesson page.
 */
export default function GrammarDrillScreen() {
  const { lesson: lessonParam } = useLocalSearchParams<{ lesson?: string }>();
  const lesson = Number(lessonParam);
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { answer, burst } = useSessionAnswers<GrammarDrillItem>(saveGrammarAnswer);

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<GrammarDrillItem[]>([]);
  const [index, setIndex] = useState(0);
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [sheet, setSheet] = useState<string | null>(null);
  const itemMissed = useRef(false);

  const start = useCallback(
    (exclude: readonly string[]) => {
      const valid = Number.isInteger(lesson) && lesson >= 1;
      (valid ? buildGrammarDrill(lesson, { seed: newSeed(), exclude }) : Promise.reject(new Error('This lesson could not be found.')))
        .then((next) => {
          setItems(next);
          setIndex(0);
          setRight(0);
          setMissed([]);
          itemMissed.current = false;
          setPhase(next.length > 0 ? 'asking' : 'done');
        })
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : String(e));
          setPhase('error');
        });
    },
    [lesson],
  );

  useEffect(() => {
    start([]);
  }, [start]);

  const close = () => router.back();
  /** A pattern's page opens in the Lessons tab, the session closed first (everything in it is saved). */
  const openPattern = (id: string) => {
    router.back();
    router.push({ pathname: '/lessons/grammar/[id]', params: { id } }, { withAnchor: true });
  };

  const item = items[index] as GrammarDrillItem | undefined;

  const onAnswer = (given: QuestionAnswer) => {
    if (!item) return;
    answer(item, given);
    if (given.correct) return;
    itemMissed.current = true;
    const id = item.patternId;
    setMissed((list) => (list.includes(id) ? list : [...list, id]));
  };

  const onNext = () => {
    if (!itemMissed.current) setRight((n) => n + 1);
    itemMissed.current = false;
    if (index + 1 >= items.length) setPhase('done');
    else setIndex(index + 1);
  };

  if (phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {phase === 'error' ? (
          <>
            <Text style={[styles.body, { color: colors.vermilionText }]}>{error}</Text>
            <FilledButton label="Close" color={colors.amber} onPress={close} />
          </>
        ) : (
          <ActivityIndicator color={colors.textSecondary} accessibilityLabel="Loading" />
        )}
      </View>
    );
  }

  if (phase === 'done' || !item) {
    const chips: SummaryMiss[] = missed.flatMap((id) => {
      const chip = grammarMissChip(id);
      return chip ? [{ key: id, ...chip, onPress: () => openPattern(id) }] : [];
    });
    return (
      <DrillSummary
        correct={right}
        total={items.length}
        emptyText="Nothing to practise here yet."
        missed={chips}
        paddingTop={insets.top}
        paddingBottom={insets.bottom}
        accent={colors.amber}
        onAgain={() => {
          setPhase('loading');
          start(items.map((i) => i.key));
        }}
        onClose={close}
      />
    );
  }

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <GrammarQuestion
        // A key per item: each question starts fresh.
        key={`${index}`}
        item={item}
        header={<PracticeHeader index={index} total={items.length} title={grammarDrillTitle(item)} onClose={close} />}
        last={index + 1 >= items.length}
        onAnswer={onAnswer}
        onNext={onNext}
        onOpenPattern={setSheet}
      />
      <FeedbackBurst burst={burst} />
      <GrammarSheet patternId={sheet} onClose={() => setSheet(null)} onFullPage={openPattern} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
});
