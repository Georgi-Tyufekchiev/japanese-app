import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { Stepper } from '@/components/Stepper';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  DAILY_NEW_LIMIT_MAX,
  FLASHCARD_NEW_MAX,
  type FlashcardSettings,
  type WritingSettings,
} from '@/types/review';

import { ReviewSheet } from './ReviewSheet';

interface ReviewSettingsSheetProps {
  visible: boolean;
  /** Null while loading. */
  writing: WritingSettings | null;
  cards: FlashcardSettings | null;
  onChangeWriting: (changes: Partial<WritingSettings>) => void;
  onChangeCards: (changes: Partial<FlashcardSettings>) => void;
  onShowIntro: () => void;
  onClose: () => void;
}

/** The Review tab's settings: daily pace and options for writing reviews and flashcards. */
export function ReviewSettingsSheet({
  visible,
  writing,
  cards,
  onChangeWriting,
  onChangeCards,
  onShowIntro,
  onClose,
}: ReviewSettingsSheetProps) {
  const { colors } = useTheme();
  return (
    <ReviewSheet visible={visible} title="Review settings" onClose={onClose}>
      <Card title="Writing review">
        <Setting name="New kanji per day" note="Never-practised kanji added to your reviews.">
          <Stepper
            value={writing?.dailyNewLimit ?? null}
            min={0}
            max={DAILY_NEW_LIMIT_MAX}
            onChange={(dailyNewLimit) => onChangeWriting({ dailyNewLimit })}
            label="new kanji per day"
          />
        </Setting>
        <Setting name="Stroke feedback" note="After Reveal, point out strokes drawn backwards or out of order.">
          <Switch
            value={writing?.strokeFeedback ?? true}
            onValueChange={(strokeFeedback) => onChangeWriting({ strokeFeedback })}
            disabled={!writing}
            trackColor={{ true: colors.indigo }}
          />
        </Setting>
        <Setting name="Auto-advance" note="Go straight to the next kanji after Pass or Fail.">
          <Switch
            value={writing?.autoAdvance ?? false}
            onValueChange={(autoAdvance) => onChangeWriting({ autoAdvance })}
            disabled={!writing}
            trackColor={{ true: colors.indigo }}
          />
        </Setting>
      </Card>

      <Card title="Flashcards">
        <Setting name="New cards per day" note="Started kanji first, then their words.">
          <Stepper
            value={cards?.newPerDay ?? null}
            min={0}
            max={FLASHCARD_NEW_MAX}
            onChange={(newPerDay) => onChangeCards({ newPerDay })}
            label="new cards per day"
          />
        </Setting>
        <Setting name="Word cards" note="Also study common words made only of kanji you have started.">
          <Switch
            value={cards?.includeWords ?? true}
            onValueChange={(includeWords) => onChangeCards({ includeWords })}
            disabled={!cards}
            trackColor={{ true: colors.sage }}
          />
        </Setting>
      </Card>

      <Pressable onPress={onShowIntro} accessibilityRole="button" hitSlop={8}>
        <Text style={[styles.link, { color: colors.indigo }]}>How reviewing works</Text>
      </Pressable>
    </ReviewSheet>
  );
}

function Setting({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        <Text style={[styles.note, { color: colors.textSecondary }]}>{note}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    textAlign: 'center',
  },
});
