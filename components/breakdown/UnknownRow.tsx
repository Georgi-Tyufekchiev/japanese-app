import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { BreakdownKanji } from '@/services/db';
import { nameLabel } from '@/utils/names';
import type { Piece } from '@/utils/sentence';

/** A piece the dictionary doesn't have: a name with its reading, else said so, with any guessed readings marked as guesses. */
export function UnknownRow({
  piece,
  kanji,
  onOpenKanji,
}: {
  piece: Extract<Piece, { kind: 'unknown' }>;
  kanji: Record<string, BreakdownKanji>;
  onOpenKanji: (literal: string) => void;
}) {
  const { colors } = useTheme();
  const guessed = piece.name ? [] : piece.furigana.filter((s) => s.reading);
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Text style={[styles.japanese, { color: colors.text }]}>{piece.text}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {piece.name ? `name · ${nameLabel(piece.name.kinds)}` : piece.sound ? 'sound' : 'not in the dictionary'}
        {piece.name ? (piece.name.readings.length > 0 ? ` · ${piece.name.readings[0]}` : '') : guessed.length > 0 ? ' · Furigana is a guess' : ''}
      </Text>
      {guessed.length > 0 ? (
        <View style={styles.guesses}>
          {guessed.map((s, index) => (
            <Pressable
              key={`${s.text}${index}`}
              onPress={() => onOpenKanji(s.text)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.guess, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.literal, { color: colors.indigoText }]}>{s.text}</Text>
              <Text style={[styles.meta, styles.shrink, { color: colors.textSecondary }]}>
                {s.reading}? · {kanji[s.text]?.meaning ?? ''}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  japanese: {
    ...TextStyles.jpRow,
  },
  meta: {
    ...TextStyles.meta,
  },
  guesses: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.lg,
  },
  guess: {
    flexDirection: 'row',
    flexShrink: 1,
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
  },
  shrink: {
    flexShrink: 1,
  },
});
