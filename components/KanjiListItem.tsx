import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { KanjiSummary } from '@/types/kanji';

interface KanjiListItemProps {
  kanji: KanjiSummary;
  onPress: (kanji: KanjiSummary) => void;
}

export function KanjiListItem({ kanji, onPress }: KanjiListItemProps) {
  const { colors } = useTheme();
  const readings = [...kanji.onyomi, ...kanji.kunyomi].slice(0, 4).join('、');

  return (
    <Pressable
      onPress={() => onPress(kanji)}
      accessibilityRole="button"
      accessibilityLabel={`${kanji.literal}, ${kanji.meanings.join(', ')}`}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.border : colors.surface, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.literal, { color: colors.text }]}>{kanji.literal}</Text>
      <View style={styles.body}>
        <Text style={[styles.meanings, { color: colors.text }]} numberOfLines={1}>
          {kanji.meanings.join(', ')}
        </Text>
        <Text style={[styles.readings, { color: colors.textSecondary }]} numberOfLines={1}>
          {readings}
        </Text>
      </View>
      <View style={styles.meta}>
        {kanji.jlpt ? <Text style={[styles.metaText, { color: colors.textSecondary }]}>N{kanji.jlpt}</Text> : null}
        <Text style={[styles.metaText, { color: colors.textSecondary }]}>{kanji.strokeCount}画</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: 34,
    width: 44,
    textAlign: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  meanings: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
  readings: {
    fontFamily: Fonts.ui,
    fontSize: 13,
  },
  meta: {
    alignItems: 'flex-end',
    gap: 2,
  },
  metaText: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
