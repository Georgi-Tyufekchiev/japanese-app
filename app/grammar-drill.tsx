import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeedbackBurst } from '@/components/Celebrate';
import { DrillSummary, type SummaryMiss } from '@/components/DrillSummary';
import { GrammarQuestion } from '@/components/drills/GrammarQuestion';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import { WorkbookMenu, type DrillMode } from '@/components/drills/WorkbookMenu';
import { WorkbookQuestion } from '@/components/drills/WorkbookQuestion';
import type { QuestionAnswer } from '@/components/drills/question';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useSessionAnswers } from '@/hooks/useSessionAnswers';
import { useTheme } from '@/hooks/useTheme';
import { recordPracticeAnswer } from '@/services/db';
import { buildGrammarDrill, getGrammarDrillReady } from '@/services/db/grammarDrill';
import { getGrammarMisses } from '@/services/db/practiceLog';
import { createRandom } from '@/utils/daily/seed';
import { grammarDrillTitle, grammarMissChip } from '@/utils/grammarDrillView';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';
import { prepareExercise, skills, workbookRound, type WorkbookItem } from '@/utils/grammarWorkbook';
import { workbook } from '@/utils/workbook';

type Item = GrammarDrillItem | WorkbookItem;
type Phase = 'menu' | 'loading' | 'error' | 'asking' | 'done';

/** Shuffle questions and choices independently for each new round. */
const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

/** Each answer is one grammar row in `practice_log`, for the item's pattern. */
const saveGrammarAnswer = (item: Item, answer: QuestionAnswer) =>
  recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: item.patternId, correct: answer.correct });

export default function GrammarDrillScreen() {
  const { lesson: lessonParam } = useLocalSearchParams<{ lesson?: string }>();
  const lesson = Number(lessonParam);
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { answer, burst } = useSessionAnswers<Item>(saveGrammarAnswer);

  const [phase, setPhase] = useState<Phase>('menu');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<Item[]>([]);
  const [sheet, setSheet] = useState<string | null>(null);
  const [classic, setClassic] = useState<boolean | null>(null);
  const [mode, setMode] = useState<DrillMode>('mixed');
  const graded = useRef(false);
  const valid = Number.isInteger(lesson) && lesson >= 1 && lesson <= 50;

  useEffect(() => {
    if (!valid) return;
    let active = true;
    getGrammarDrillReady(lesson).then((ready) => {
      if (active) setClassic(ready);
    }).catch(() => {
      if (active) setClassic(false);
    });
    return () => { active = false; };
  }, [lesson, valid]);

  const begin = (next: Item[]) => {
    setItems(next);
    setIndex(0);
    setRight(0);
    setMissed([]);
    graded.current = false;
    setPhase(next.length ? 'asking' : 'done');
  };

  const start = async (choice: DrillMode, exclude: string[] = []) => {
    setMode(choice);
    setPhase('loading');
    const seed = newSeed();
    try {
      if (choice === 'classic') begin(await buildGrammarDrill(lesson, { seed, exclude }));
      else begin(workbookRound(workbook, lesson, choice, seed, await getGrammarMisses(), exclude));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    }
  };

  const retry = () => {
    const random = createRandom(newSeed());
    begin(missed.map((q) => q.kind === 'workbook' ? prepareExercise(q, random) : { ...q, choices: random.shuffle(q.choices) }));
  };

  const close = () => router.back();
  /** A pattern's page opens in the Lessons tab, the session closed first (everything in it is saved). */
  const openPattern = (id: string) => {
    router.back();
    router.push({ pathname: '/lessons/grammar/[id]', params: { id } }, { withAnchor: true });
  };

  const item = items[index] as Item | undefined;

  const onAnswer = (given: QuestionAnswer) => {
    if (!item || graded.current) return;
    graded.current = true;
    answer(item, given);
    if (given.correct) setRight((n) => n + 1);
    else setMissed((list) => [...list, item]);
  };

  const onNext = () => {
    if (!graded.current) return;
    graded.current = false;
    if (index + 1 >= items.length) setPhase('done');
    else setIndex(index + 1);
  };

  const frame = [styles.container, {
    backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm,
  }];

  if (valid && phase === 'menu' && classic !== null) {
    return (
      <View style={frame}>
        <Stack.Screen options={{ headerShown: false }} />
        <WorkbookMenu lesson={lesson} classic={classic} start={start} close={close} />
      </View>
    );
  }

  if (!valid || phase === 'menu' || phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {!valid || phase === 'error' ? (
          <>
            <Text style={[styles.body, { color: colors.vermilionText }]}>{valid ? error : 'This lesson could not be found.'}</Text>
            <FilledButton label="Close" color={colors.amber} onPress={close} />
          </>
        ) : (
          <ActivityIndicator color={colors.textSecondary} accessibilityLabel="Loading" />
        )}
      </View>
    );
  }

  if (phase === 'done' || !item) {
    const chips: SummaryMiss[] = [...new Set(missed.map((q) => q.patternId))].flatMap((id) => {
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
        onAgain={() => void start(mode, items.map((i) => i.key))}
        onRetry={missed.length ? retry : undefined}
        onMenu={() => setPhase('menu')}
        onClose={close}
      />
    );
  }

  const title = item.kind === 'workbook' ? skills[item.skill] : grammarDrillTitle(item);
  const props = {
    header: <PracticeHeader index={index} total={items.length} title={title} onClose={close} />,
    last: index + 1 >= items.length,
    onAnswer, onNext, onOpenPattern: setSheet,
  };
  return (
    <View style={frame}>
      <Stack.Screen options={{ headerShown: false }} />
      {item.kind === 'workbook'
        ? <WorkbookQuestion key={index} item={item} {...props} />
        : <GrammarQuestion key={index} item={item} {...props} />}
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
