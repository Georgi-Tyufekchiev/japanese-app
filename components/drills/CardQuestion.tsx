import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CardVoice } from '@/components/CardVoice';
import { FilledButton } from '@/components/FilledButton';
import { FlashcardBack, FlashcardFront, frontQuestion } from '@/components/FlashcardContent';
import { Spacing, TextStyles } from '@/constants/theme';
import { useArrivalGuard } from '@/hooks/useArrivalGuard';
import { useTheme } from '@/hooks/useTheme';
import type { RecognitionEngine } from '@/services/voice';
import { useDisplayStore } from '@/store/displayStore';
import type { CardStyle, Flashcard } from '@/types/review';
import { cardVoiceTarget } from '@/utils/cardVoice';

import { QuestionPage } from './practicePieces';
import type { QuestionProps } from './question';

/**
 * Flashcards and English → Japanese in a practice session, laid out as the flashcard session: the card's front in its
 * style (`cardStyle`, chosen by the screen), Show answer, then the back under a hairline and Forgot / Fine. The front
 * and back are the session's own (`FlashcardContent`), and the card turns through one `show()`, from Show or from the
 * microphone (cards answered aloud, docs/speaking.md 2: `aloud` is the `speech` setting where this build recognises
 * speech). What was heard is never graded. Rating moves on at once.
 */
export function CardQuestion({
  item,
  header,
  onAnswer,
  onNext,
  style,
  aloud,
  engine,
}: QuestionProps<Flashcard> & { style: CardStyle; aloud: boolean; engine: RecognitionEngine }) {
  const { colors } = useTheme();
  const readingOnFront = useDisplayStore((s) => s.cardFrontReading);
  const [showBack, setShowBack] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const rated = useRef(false);
  const justArrived = useArrivalGuard(item);
  const voiceTarget = aloud ? cardVoiceTarget(item, style, { readingOnFront }) : null;

  const show = () => setShowBack(true);
  const rate = (correct: boolean) => {
    if (rated.current) return;
    rated.current = true;
    onAnswer({ correct });
    onNext();
  };

  const footer = showBack ? (
    <View style={styles.row}>
      <FilledButton label="Forgot" tone="miss" onPress={() => rate(false)} style={styles.grow} />
      <FilledButton label="Fine" tone="pass" onPress={() => rate(true)} style={styles.grow} />
    </View>
  ) : (
    <FilledButton
      label="Show answer"
      onPress={() => {
        if (justArrived()) return;
        void Haptics.selectionAsync();
        show();
      }}
    />
  );

  return (
    <QuestionPage header={header} footer={footer} contentStyle={styles.card}>
      {/* Top-aligned, so the headword stays put when the card turns. */}
      <FlashcardFront card={item} style={style} answered={showBack} />
      {showBack ? (
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
      ) : (
        <Text style={[styles.question, { color: colors.textSecondary }]}>{frontQuestion(item, style)}</Text>
      )}
      {!showBack && voiceTarget ? (
        <CardVoice
          target={voiceTarget}
          engine={engine}
          onHeard={(line) => {
            setHeard(line);
            show();
          }}
        />
      ) : null}
      {showBack && heard ? <Text style={[styles.heard, { color: colors.textSecondary }]}>{heard}</Text> : null}
      {showBack ? <FlashcardBack card={item} style={style} headed={item.kind === 'word' && style === 'read'} /> : null}
    </QuestionPage>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  question: {
    ...TextStyles.rowDetail,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  heard: {
    ...TextStyles.meta,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  grow: {
    flex: 1,
  },
});
