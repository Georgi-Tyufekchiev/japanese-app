import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Stamp } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { sessionStamp } from '@/utils/encouragement';

interface DrillSummaryProps {
  correct: number;
  total: number;
  /** Shown when there were no questions at all. */
  emptyText: string;
  /** Words to look at again. */
  missed: string[];
  paddingTop: number;
  onClose: () => void;
}

/** End of a multiple-choice drill: score, the teacher's stamp, and the words worth another look. */
export function DrillSummary({ correct, total, emptyText, missed, paddingTop, onClose }: DrillSummaryProps) {
  const { colors } = useTheme();
  const stamp = sessionStamp(correct, total);
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.summary, { paddingTop: paddingTop + Spacing.xl }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <Text style={[styles.title, { color: colors.text }]}>
        {total === 0 ? 'Nothing to practise yet' : `${correct} / ${total} correct`}
      </Text>
      {stamp ? <Stamp phrase={stamp} /> : null}
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        {total === 0 ? emptyText : missed.length > 0 ? 'Worth another look:' : 'Every one right.'}
      </Text>
      {missed.length > 0 ? <Text style={[styles.missed, { color: colors.text }]}>{missed.join('  ')}</Text> : null}
      <FilledButton label="Done" onPress={onClose} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  summary: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  title: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    textAlign: 'center',
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  missed: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    textAlign: 'center',
    lineHeight: 36,
  },
});
