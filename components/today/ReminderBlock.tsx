import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/Section';
import { Fonts, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { patternTitleParts, type GrammarPattern } from '@/utils/grammarPatterns';

/**
 * Today's grammar reminder (`reminderOfTheDay`): one pattern of the learner's lessons, its name and first point, a
 * reminder and never a lesson. A tap opens the refresher sheet. The ✦ tag is amber, as every badge is.
 */
export function ReminderBlock({ pattern, onOpen }: { pattern: GrammarPattern; onOpen: (id: string) => void }) {
  const { colors } = useTheme();
  const { pattern: japanese, gloss } = patternTitleParts(pattern.title);
  return (
    <Section
      title="Grammar reminder"
      action={
        pattern.mnn !== null ? (
          <Text style={[styles.tag, { color: colors.amberText }]} accessibilityLabel={`From lesson ${pattern.mnn}`}>
            ✦ 第{pattern.mnn}課
          </Text>
        ) : null
      }
    >
      <Pressable
        onPress={() => onOpen(pattern.id)}
        accessibilityRole="button"
        accessibilityLabel={`${pattern.title}: ${pattern.points[0] ?? pattern.meaning}`}
        accessibilityHint="Opens the reminder"
        style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <View style={styles.head}>
          {japanese ? <Text style={[styles.japanese, { color: colors.text }]}>{japanese}</Text> : null}
          {gloss ? <Text style={[styles.gloss, { color: colors.text }]}>{gloss}</Text> : null}
        </View>
        <Text
          style={[styles.point, { color: colors.textSecondary }]}
          numberOfLines={3}
          lineBreakStrategyIOS="push-out"
        >
          {pattern.points[0] ?? pattern.meaning}
        </Text>
      </Pressable>
    </Section>
  );
}

const styles = StyleSheet.create({
  tag: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '700',
  },
  row: {
    gap: Spacing.xs,
    minHeight: 44,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: Spacing.sm,
  },
  japanese: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
  },
  gloss: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  point: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
});
