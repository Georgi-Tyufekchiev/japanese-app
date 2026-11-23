import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeedbackBurst } from '@/components/Celebrate';
import { DrillSummary, type SummaryMiss } from '@/components/DrillSummary';
import { FilledButton } from '@/components/FilledButton';
import { withNa } from '@/components/RubyWord';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { usePracticeAnswers } from '@/hooks/usePracticeAnswers';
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
  href: Href;
}

const kanjiMiss = (literal: string): Miss => ({
  key: `k:${literal}`,
  label: literal,
  href: { pathname: '/kanji/[literal]', params: { literal } },
});

const wordMiss = (id: number, written: string, reading: string | null, conjugation: string | null): Miss => ({
  key: `w:${id}`,
  label: withNa(written, conjugation),
  detail: reading && reading !== written ? withNa(reading, conjugation) : undefined,
  href: { pathname: '/words/[id]', params: { id: String(id) } },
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
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { answer, burst } = usePracticeAnswers();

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
          shownAt.current = Date.now();
          setPhase(next.length > 0 ? 'asking' : 'done');
        })
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : String(e));
          setPhase('error');
        });
    },
    [load, engine],
  );

  useEffect(() => {
    start([]);
  }, [start]);

  const close = () => router.back();
  /** A miss's page opens in its tab, the session closed (everything in it is saved). */
  const openPage = (href: Href) => {
    router.back();
    router.push(href, { withAnchor: true });
  };

  const item = items[index] as PracticeItem | undefined;
  const style = item && (item.format === 'flashcards' || item.format === 'produce') ? cardStyle(item.card, cardSettings) : undefined;

  const onAnswer = (given: QuestionAnswer) => {
    if (!item) return;
    answer(item, given, { style, durationMs: Date.now() - shownAt.current });
    if (given.correct) return;
    itemMissed.current = true;
    const miss = missOf(item, given);
    if (miss) setMisses((list) => (list.some((m) => m.key === miss.key) ? list : [...list, miss]));
  };

  const onNext = () => {
    if (!itemMissed.current) setRight((n) => n + 1);
    itemMissed.current = false;
    shownAt.current = Date.now();
    if (index + 1 >= items.length) setPhase('done');
    else setIndex(index + 1);
  };

  if (phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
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
    const missed: SummaryMiss[] = misses.map((miss) => ({
      key: miss.key,
      label: miss.label,
      detail: miss.detail,
      onPress: () => openPage(miss.href),
    }));
    return (
      <DrillSummary
        correct={right}
        total={items.length}
        emptyText="Nothing to practise here yet."
        missed={missed}
        paddingTop={insets.top}
        paddingBottom={insets.bottom}
        accent={colors.amber}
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
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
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
