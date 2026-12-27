import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FilledButton } from '@/components/FilledButton';
import { FeedbackBurst } from '@/components/Celebrate';
import { DrillSummary, type SummaryMiss } from '@/components/DrillSummary';
import { GrammarQuestion } from '@/components/drills/GrammarQuestion';
import { ModalHeader } from '@/components/drills/drillPieces';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import { WorkbookMenu } from '@/components/drills/WorkbookMenu';
import { WorkbookQuestion } from '@/components/drills/WorkbookQuestion';
import type { QuestionAnswer } from '@/components/drills/question';
import { GrammarSheet } from '@/components/GrammarSheet';
import { GuideBar } from '@/components/guide/GuideBar';
import { GuideStepDone } from '@/components/guide/StepEnd';
import { useGuideStep } from '@/components/guide/thread';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { useSessionAnswers } from '@/hooks/useSessionAnswers';
import { useLearningSession } from '@/hooks/useLearningSession';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { recordPracticeAnswer } from '@/services/db';
import { buildGrammarDrill, getGrammarDrillReady } from '@/services/db/grammarDrill';
import { buildGuideQuestions, getGuide, updateGuide } from '@/services/db/guide';
import { getGrammarMisses } from '@/services/db/practiceLog';
import { createRandom } from '@/utils/daily/seed';
import { localDateString } from '@/services/srs/dates';
import { questionAnswered, type GuideDay } from '@/utils/guide';
import { grammarDrillTitle, grammarMissChip, resolveDrillStart, type DrillMode } from '@/utils/grammarDrillView';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';
import { prepareExercise, skills, targetedWorkbookRound, workbookRound, type WorkbookItem } from '@/utils/grammarWorkbook';
import { workbook } from '@/utils/workbook';

type Item = GrammarDrillItem | WorkbookItem;
type Phase = 'menu' | 'loading' | 'error' | 'asking' | 'done';

/** Shuffle questions and choices independently for each new round. */
const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

/** Each answer is one grammar row in `practice_log`, for the item's pattern. */
const saveGrammarAnswer = (item: Item, answer: QuestionAnswer) =>
  recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: item.patternId, correct: answer.correct });

const practised = (day: GuideDay): string | null =>
  day.asked.length > 0 ? `${day.asked.length} ${day.asked.length === 1 ? 'question' : 'questions'}` : null;

/**
 * The grammar drill for a lesson (docs/grammar-drill.md). `?mode=` starts a round straight away
 * (`resolveDrillStart`); without it the options page opens first.
 */
export default function GrammarDrillScreen() {
  const { lesson: lessonParam, mode: modeParam, pattern, guide: guideParam } =
    useLocalSearchParams<{ lesson?: string; mode?: string; pattern?: string; guide?: string }>();
  // The guided session's Practise (docs/guided-session.md): its own few questions, no options page or summary.
  const inGuide = guideParam === '1';
  const guide = useGuideStep('practise', inGuide);
  const lesson = Number(lessonParam);
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { answer, burst } = useSessionAnswers<Item>(async (item, given) => {
    await saveGrammarAnswer(item, given);
    if (!inGuide) return;
    await updateGuide((s) => questionAnswered(s, item, localDateString(new Date()))).catch(() => undefined);
  });
  const learning = useLearningSession('grammar');

  const [phase, setPhase] = useState<Phase>(modeParam || inGuide ? 'loading' : 'menu');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<Item[]>([]);
  const [sheet, setSheet] = useState<string | null>(null);
  const [classic, setClassic] = useState<boolean | null>(null);
  const [mode, setMode] = useState<DrillMode>('mixed');
  const [round, setRound] = useState(0);
  const graded = useRef(false);
  const valid = Number.isInteger(lesson) && lesson >= 1 && lesson <= 50;

  const begin = (next: Item[]) => {
    setItems(next);
    setIndex(0);
    setRight(0);
    setMissed([]);
    setSheet(null);
    setRound((n) => n + 1);
    graded.current = false;
    if (next.length) learning.startQuestion();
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

  const opened = useEffectEvent((ready: boolean) => {
    setClassic(ready);
    const direct = resolveDrillStart({ mode: modeParam, pattern }, lesson, ready, workbook);
    if (direct) void start(direct);
    else setPhase('menu');
  });
  const startGuided = useEffectEvent((next: Item[]) => begin(next));
  useEffect(() => {
    if (!inGuide) return;
    let active = true;
    getGuide()
      .then(({ day }) => (day ? buildGuideQuestions(day) : []))
      // Nothing to ask, or it can't be read: the step is passed over.
      .catch(() => [])
      .then((next) => {
        if (active) startGuided(next);
      });
    return () => {
      active = false;
    };
  }, [inGuide]);
  useEffect(() => {
    if (!valid || inGuide) return;
    let active = true;
    getGrammarDrillReady(lesson).then((ready) => {
      if (active) opened(ready);
    }).catch(() => {
      if (active) opened(false);
    });
    return () => { active = false; };
  }, [lesson, valid, inGuide]);

  const retry = () => {
    const random = createRandom(newSeed());
    begin(missed.map((q) => q.kind === 'workbook' ? prepareExercise(q, random) : { ...q, choices: random.shuffle(q.choices) }));
  };

  const close = () => router.back();
  /** A pattern's page takes the session's place (everything in it is saved), so Back returns to where it was started. */
  // In a guided session the page opens over it, so the step isn't lost.
  const openPattern = (id: string) => (inGuide ? router.push(routes.pattern(id)) : router.replace(routes.pattern(id)));

  const item = items[index] as Item | undefined;

  const onAnswer = (given: QuestionAnswer) => {
    if (!item || graded.current) return;
    graded.current = true;
    answer(item, given);
    learning.answer(item.kind === 'workbook' ? 'workbook' : mode === 'classic' || inGuide ? 'classic' : 'mixed', given.correct);
    if (given.correct) setRight((n) => n + 1);
    else setMissed((list) => [...list, item]);
  };

  const onNext = () => {
    if (!graded.current) return;
    graded.current = false;
    if (index + 1 >= items.length) { learning.finish('completed'); setPhase('done'); }
    else { setIndex(index + 1); learning.startQuestion(); }
  };

  const frame = [styles.page, { backgroundColor: colors.background, paddingTop: insets.top }];

  if (!valid || phase === 'loading' || phase === 'error' || (phase === 'menu' && classic === null)) {
    return (
      <View style={frame}>
        <Stack.Screen options={{ headerShown: false }} />
        <ModalHeader onClose={close} />
        {!valid ? <EmptyView text="This lesson could not be found." action={{ label: 'Close', onPress: close }} />
          : phase === 'error' ? <ErrorView text={error ?? 'The questions could not be loaded.'} onRetry={() => void start(mode)} />
          : <LoadingView />}
      </View>
    );
  }

  if (phase === 'menu') {
    return (
      <View style={[frame, { paddingBottom: insets.bottom }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <WorkbookMenu lesson={lesson} classic={classic === true} start={start} close={close} />
      </View>
    );
  }

  if (inGuide && phase === 'done') {
    return (
      <View style={frame}>
        <Stack.Screen options={{ headerShown: false }} />
        <GuideStepDone guide={guide} step="practise" detail={practised} />
      </View>
    );
  }

  if (phase === 'done' || !item) {
    const patterns = [...new Set(missed.map((q) => q.patternId))];
    const fresh = targetedWorkbookRound(workbook, lesson, patterns, round, items.map((i) => i.key));
    const chips: SummaryMiss[] = patterns.flatMap((id) => {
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
        onAgain={() => void start(mode, items.map((i) => i.key))}
        onRetry={missed.length ? retry : undefined}
        onMenu={() => setPhase('menu')}
        onClose={close}
      >
        {fresh.length ? (
          <FilledButton
            label="New questions on missed grammar"
            variant="outline"
            size="small"
            onPress={() => {
              setMode('mixed');
              begin(fresh);
            }}
          />
        ) : null}
      </DrillSummary>
    );
  }

  const title = item.kind === 'workbook' ? skills[item.skill] : grammarDrillTitle(item);
  // Past the workbook's lessons, its rounds are a review of them, and say so.
  const workbookEnd = Math.max(...workbook.map((e) => e.lesson));
  const meta = item.kind !== 'workbook' ? `Lesson ${lesson}`
    : lesson > workbookEnd ? `Review of lessons 1–${workbookEnd}` : `Lesson ${item.lesson}`;
  const props = {
    meta,
    header: inGuide ? (
      <View>
        <PracticeHeader index={index} total={items.length} title={title} onClose={close} />
        <GuideBar step="practise" position={guide.position} total={guide.total} onSkip={() => void guide.next()} />
      </View>
    ) : (
      <PracticeHeader index={index} total={items.length} title={title} onClose={close} />
    ),
    last: index + 1 >= items.length,
    onAnswer, onNext, onOpenPattern: setSheet,
  };
  return (
    <View style={frame}>
      <Stack.Screen options={{ headerShown: false }} />
      {item.kind === 'workbook'
        ? <WorkbookQuestion key={`${round}:${index}`} item={item} {...props} />
        : <GrammarQuestion key={`${round}:${index}`} item={item} {...props} />}
      <FeedbackBurst burst={burst} />
      <GrammarSheet patternId={sheet} onClose={() => setSheet(null)} onFullPage={openPattern} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
});
