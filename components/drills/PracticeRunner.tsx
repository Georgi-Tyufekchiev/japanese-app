import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeedbackBurst } from '@/components/Celebrate';
import { DrillSummary, type SummaryMiss } from '@/components/DrillSummary';
import { withNa } from '@/components/RubyWord';
import { EmptyView, LoadingView } from '@/components/StateView';
import { usePracticeAnswers } from '@/hooks/usePracticeAnswers';
import { useLearningSession } from '@/hooks/useLearningSession';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getFlashcardSettings, getSpeechSettings, practiceSubjects } from '@/services/db';
import { deviceEngine, prepareRecognition, voiceAvailability } from '@/services/voice';
import type { PracticeItem } from '@/types/practice';
import { cardStyle, PRACTICE_FORMAT_LABELS, type FlashcardSettings } from '@/types/review';

import { CardQuestion } from './CardQuestion';
import { ClozeQuestion, type ClozeMode } from './ClozeQuestion';
import { CompoundQuestion } from './CompoundQuestion';
import { ListeningQuestion } from './ListeningQuestion';
import { PracticeHeader } from './PracticeHeader';
import type { QuestionAnswer } from './question';
import { ReadingQuestion } from './ReadingQuestion';

type Phase = 'loading' | 'error' | 'asking' | 'done';

/** A kanji or word to look at again, opening its page from the summary. */
interface Miss {
  key: string;
  label: string;
  detail?: string;
  /** The page to open: a kanji's or a word's. */
  open: { literal: string } | { wordId: number };
}

const kanjiMiss = (literal: string): Miss => ({
  key: `k:${literal}`,
  label: literal,
  open: { literal },
});

const wordMiss = (id: number, written: string, reading: string | null, conjugation: string | null): Miss => ({
  key: `w:${id}`,
  label: withNa(written, conjugation),
  detail: reading && reading !== written ? withNa(reading, conjugation) : undefined,
  open: { wordId: id },
});

/** What a miss on this item sends to the summary: the kanji asked, or the word. */
function missOf(item: PracticeItem, answer: QuestionAnswer): Miss | null {
  switch (item.format) {
    case 'flashcards':
    case 'produce': {
      const card = item.card;
      return card.kind === 'kanji' ? kanjiMiss(card.label) : wordMiss(card.refId, card.label, card.reading, card.conjugation);
    }
    case 'reading':
    case 'listening':
      return wordMiss(item.item.word.id, item.item.word.word, item.item.word.reading, item.item.word.conjugation);
    case 'cloze':
      return kanjiMiss(item.item.target.literal);
    case 'compounds': {
      const kanji = item.item.kanji.find((k) => k.id === answer.kanjiId);
      return kanji ? kanjiMiss(kanji.literal) : null;
    }
  }
}

/**
 * One practice session, item by item (docs/practice.md 4): the header, the item's question, the feedback burst, and
 * the summary at the end. `load` builds the session, leaving out the subjects given (Again leaves out the last
 * session's). Every answer is saved as it is given (`usePracticeAnswers`), so ✕ closes at once and the unanswered
 * items are simply not asked.
 */
export function PracticeRunner({ load }: { load: (exclude: readonly string[]) => Promise<PracticeItem[]> }) {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { answer, burst } = usePracticeAnswers();
  const learning = useLearningSession('practice');

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<PracticeItem[]>([]);
  const [index, setIndex] = useState(0);
  const [right, setRight] = useState(0);
  const [misses, setMisses] = useState<Miss[]>([]);
  // Fill the gap's choose / write stays from one item to the next.
  const [clozeMode, setClozeMode] = useState<ClozeMode>('choose');
  // How word cards take turns (listening on or off), and cards answered aloud: read once, before the first card.
  const [cardSettings, setCardSettings] = useState<Pick<FlashcardSettings, 'listeningCards'>>({ listeningCards: false });
  const [aloud, setAloud] = useState(false);
  const [engine] = useState(deviceEngine);
  // Whether the item asked has had a miss (Compounds answer kanji by kanji), and when it appeared.
  const itemMissed = useRef(false);
  const shownAt = useRef(0);
  // The last item left, so a second tap on Next counts nothing twice.
  const leftAt = useRef(-1);

  const start = useCallback(
    (exclude: readonly string[]) => {
      Promise.all([
        load(exclude),
        getFlashcardSettings().catch(() => null),
        voiceAvailability().recognize ? getSpeechSettings().catch(() => null) : Promise.resolve(null),
      ])
        .then(([next, flashcards, speech]) => {
          if (flashcards) setCardSettings({ listeningCards: flashcards.listeningCards });
          if (speech?.answerAloud) {
            setAloud(true);
            // The engine's slow setup now, so the first card listens at once.
            void prepareRecognition(engine);
          }
          setItems(next);
          setIndex(0);
          setRight(0);
          setMisses([]);
          itemMissed.current = false;
          leftAt.current = -1;
          shownAt.current = Date.now();
          if (next.length) learning.startQuestion();
          setPhase(next.length > 0 ? 'asking' : 'done');
        })
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : String(e));
          setPhase('error');
        });
    },
    [load, engine, learning],
  );

  useEffect(() => {
    start([]);
  }, [start]);

  const close = () => router.back();
  /** A miss's page takes the session's place (everything in it is saved), so Back returns to where it was started. */
  const openPage = (open: Miss['open']) =>
    router.replace('literal' in open ? routes.kanji.page(open.literal) : routes.word(open.wordId));

  const item = items[index] as PracticeItem | undefined;
  const style = item && (item.format === 'flashcards' || item.format === 'produce') ? cardStyle(item.card, cardSettings) : undefined;

  const onAnswer = (given: QuestionAnswer) => {
    if (!item) return;
    answer(item, given, { style, durationMs: Date.now() - shownAt.current });
    learning.answer(item.format === 'flashcards' ? 'flashcard' : item.format === 'produce' ? 'produce' : item.format, given.correct);
    if (item.format === 'compounds') learning.startQuestion();
    if (given.correct) return;
    itemMissed.current = true;
    const miss = missOf(item, given);
    if (miss) setMisses((list) => (list.some((m) => m.key === miss.key) ? list : [...list, miss]));
  };

  const onNext = () => {
    if (leftAt.current === index) return;
    leftAt.current = index;
    if (!itemMissed.current) setRight((n) => n + 1);
    itemMissed.current = false;
    shownAt.current = Date.now();
    if (index + 1 >= items.length) { learning.finish('completed'); setPhase('done'); }
    else { setIndex(index + 1); learning.startQuestion(); }
  };

  if (phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {phase === 'error' ? (
          <EmptyView text={error ?? 'This session could not be loaded.'} action={{ label: 'Close', onPress: close }} />
        ) : (
          <LoadingView />
        )}
      </View>
    );
  }

  if (phase === 'done' || !item) {
    const missed: SummaryMiss[] = misses.map((miss) => ({
      key: miss.key,
      label: miss.label,
      detail: miss.detail,
      onPress: () => openPage(miss.open),
    }));
    return (
      <DrillSummary
        correct={right}
        total={items.length}
        emptyText="Nothing to practise here yet."
        missed={missed}
        paddingTop={insets.top}
        paddingBottom={insets.bottom}
        onAgain={() => {
          setPhase('loading');
          start(items.flatMap(practiceSubjects));
        }}
        onClose={close}
      />
    );
  }

  const header = (
    <PracticeHeader index={index} total={items.length} title={PRACTICE_FORMAT_LABELS[item.format]} onClose={close} />
  );
  const common = { header, last: index + 1 >= items.length, onAnswer, onNext };
  // A key per item: each question starts fresh.
  const key = `${index}`;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {item.format === 'flashcards' || item.format === 'produce' ? (
        <CardQuestion key={key} item={item.card} style={style ?? 'read'} aloud={aloud} engine={engine} {...common} />
      ) : item.format === 'reading' ? (
        <ReadingQuestion key={key} item={item.item} {...common} />
      ) : item.format === 'listening' ? (
        <ListeningQuestion key={key} item={item.item} {...common} />
      ) : item.format === 'cloze' ? (
        <ClozeQuestion key={key} item={item.item} mode={clozeMode} onModeChange={setClozeMode} {...common} />
      ) : (
        <CompoundQuestion key={key} item={item.item} {...common} />
      )}
      <FeedbackBurst burst={burst} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
