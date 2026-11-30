import { Pressable, StyleSheet, Text } from 'react-native';

import { SentencePieces } from '@/components/SentencePieces';
import { Fonts, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { PatternExample } from '@/services/db';

/** A real sentence with the pieces where the pattern (or word) appears highlighted, and its English; a tap opens the breakdown. */
export function ExampleBlock({ example, onOpen }: { example: PatternExample; onOpen: (text: string) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onOpen(example.breakdown.text)}
      accessibilityRole="button"
      accessibilityHint="Opens the full breakdown"
      style={({ pressed }) => [styles.example, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <SentencePieces pieces={example.breakdown.pieces} fontSize={Type.lg} highlight={example.highlight} />
      {example.english ? (
        <Text
          style={[styles.english, { color: colors.textSecondary }]}
          accessibilityLabel={example.englishAi ? `Translated by the AI on the PC, it may be wrong: ${example.english}` : undefined}
        >
          {example.englishAi ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
          {example.english}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  example: {
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
});
