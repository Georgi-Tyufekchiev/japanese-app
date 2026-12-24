import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { Section } from '@/components/Section';
import { Fonts, MaxScale, PRESSED_OPACITY, Radius, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { KanjiSummary } from '@/types/kanji';

/** The kanji easily confused with this one, most confusable first; each opens the comparison. */
export function Lookalikes({ lookalikes, onCompare }: { lookalikes: KanjiSummary[]; onCompare: (other: KanjiSummary) => void }) {
  const { colors } = useTheme();
  return (
    <Section title="Lookalikes">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.row}
      >
        {lookalikes.map((k) => (
          <Pressable
            key={k.id}
            onPress={() => onCompare(k)}
            accessibilityRole="button"
            accessibilityLabel={`Compare with ${k.literal}, ${k.meanings[0] ?? ''}`}
            style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface, opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
              {k.literal}
            </Text>
            <Text style={[styles.meaning, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
              {k.meanings[0] ?? ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </Section>
  );
}

const styles = StyleSheet.create({
  // The row scrolls to the screen's edges and still starts on the page's margin.
  bleed: {
    marginHorizontal: -Spacing.md,
  },
  row: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  tile: {
    width: 88,
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.sm,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: 32, // kanji size
  },
  meaning: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
});
