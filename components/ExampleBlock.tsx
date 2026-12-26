import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SentencePieces } from '@/components/SentencePieces';
import { PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import type { PatternExample } from '@/services/db';

/** A real sentence with the pieces where the pattern (or word) appears highlighted, and its English; a tap opens the breakdown. */
export function ExampleBlock({ example, onOpen }: { example: PatternExample; onOpen: (text: string) => void }) {
  const { colors } = useTheme();
  const sentence = (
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
  if (!example.savedKey) return sentence;
  return (
    <View>
      <SavedSource lineKey={example.savedKey} title={example.sourceTitle} />
      {sentence}
    </View>
  );
}

function SavedSource({ lineKey, title }: { lineKey: string; title?: string }) {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title ? `Open saved line from ${title}` : 'Open saved line'}
      onPress={() => router.push(routes.savedLine(lineKey))}
      style={({ pressed }) => [styles.source, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text numberOfLines={1} style={[styles.sourceTitle, { color: colors.indigoText }]}>{title || 'Open saved line'}</Text>
      <Text style={{ color: colors.indigoText }}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  source: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: Spacing.xs },
  sourceTitle: { ...TextStyles.rowDetail, flexShrink: 1 },
  example: {
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  english: {
    ...TextStyles.rowDetail,
  },
});
