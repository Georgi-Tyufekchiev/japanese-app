import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CardVoice } from '@/components/CardVoice';
import { FilledButton } from '@/components/FilledButton';
import { FlashcardBack, FlashcardFront, frontQuestion } from '@/components/FlashcardContent';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { RecognitionEngine } from '@/services/voice';
import { useDisplayStore } from '@/store/displayStore';
import type { CardStyle, Flashcard } from '@/types/review';
import { cardVoiceTarget } from '@/utils/cardVoice';

import type { QuestionProps } from './question';

/**
 * Flashcards and English → Japanese in a practice session: the card's front in its style (`cardStyle`, chosen by the
 * screen), Show, then the back and Forgot / Fine. The front and back are the flashcard session's own
 * (`FlashcardContent`), and the card turns through one `show()`, from Show or from the microphone (cards answered
 * aloud, docs/speaking.md 2: `aloud` is the `speech` setting where this build recognises speech). What was heard is
 * never graded. Rating moves on at once.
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
  const voiceTarget = aloud ? cardVoiceTarget(item, style, { readingOnFront }) : null;

  const show = () => setShowBack(true);
  const rate = (correct: boolean) => {
    onAnswer({ correct });
    onNext();
  };

  return (
    <View style={styles.column}>
      {header}
      <ScrollView contentContainerStyle={styles.card} showsVerticalScrollIndicator={false}>
        <FlashcardFront card={item} style={style} />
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
        {showBack ? <FlashcardBack card={item} style={style} /> : null}
      </ScrollView>

      <View style={styles.footer}>
        {showBack ? (
          <View style={styles.row}>
            <FilledButton label="Forgot" color={colors.vermilion} onPress={() => rate(false)} style={styles.grow} />
            <FilledButton label="Fine" color={colors.sage} onPress={() => rate(true)} style={styles.grow} />
          </View>
        ) : (
          <FilledButton
            label="Show answer"
            color={colors.amber}
            onPress={() => {
              void Haptics.selectionAsync();
              show();
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    flex: 1,
    gap: Spacing.sm,
  },
  card: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  question: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  heard: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  footer: {
    paddingTop: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  grow: {
    flex: 1,
  },
});
