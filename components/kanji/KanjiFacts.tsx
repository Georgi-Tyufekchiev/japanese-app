import { StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/Section';
import { Fonts, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { gradeLabel, type Kanji } from '@/types/kanji';

/** "Details": strokes, JLPT level, school grade and newspaper frequency. */
export function KanjiFacts({ details }: { details: Kanji }) {
  const { colors } = useTheme();
  const facts = [
    ['Strokes', String(details.strokeCount)],
    ['JLPT', details.jlpt ? `N${details.jlpt}` : '—'],
    ['School', gradeLabel(details.grade) ?? '—'],
    ['Frequency', details.frequency ? `#${details.frequency}` : '—'],
  ];
  return (
    <Section title="Details">
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact} accessible accessibilityLabel={`${label}: ${value}`}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
            <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.md,
    rowGap: Spacing.ms,
  },
  fact: {
    flexGrow: 1,
    minWidth: 68,
  },
  label: {
    ...TextStyles.meta,
  },
  value: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontVariant: ['tabular-nums'],
  },
});
