import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { isAiTranslation, type SavedLine } from '@/utils/savedLines';

/**
 * One line of the saved lines list: the Japanese and its English, the words it was saved for, and "✦ Explained" when
 * it has an explanation (a ✦ alone would read as the English's). Everything else is on the line's page, so the list stays quiet.
 */
export function LineRow({
  line,
  words,
  explained,
  onPress,
  onLongPress,
}: {
  line: SavedLine;
  words: readonly string[];
  explained: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { colors } = useTheme();
  const ai = isAiTranslation(line.translationBy);
  // Read as one, so VoiceOver says what each mark means and not the glyph.
  const label = [
    line.text,
    line.translation && ai ? `Translated by the AI on the PC, it may be wrong: ${line.translation}` : line.translation,
    words.length > 0 ? `saved for ${words.join(', ')}` : '',
    explained ? 'explained' : '',
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable
      onPress={onPress}
      onLongPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onLongPress();
      }}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the line. Long-press to delete"
    >
      <View style={styles.main}>
        <Text style={[styles.japanese, { color: colors.text }]}>{line.text}</Text>
        {line.translation ? (
          <Text style={[styles.english, { color: colors.textSecondary }]}>
            {ai ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
            {line.translation}
          </Text>
        ) : null}
        {words.length > 0 ? <Text style={[styles.words, { color: colors.textSecondary }]}>{words.join(' · ')}</Text> : null}
        {explained ? (
          <Text style={[styles.explained, { color: colors.textSecondary }]}>
            <Text style={{ color: colors.amberText }}>✦ </Text>Explained
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 72,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: {
    flex: 1,
    gap: Spacing.xs,
  },
  japanese: {
    ...TextStyles.jpRow,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  words: {
    ...TextStyles.meta,
    fontFamily: Fonts.kanji,
  },
  explained: {
    ...TextStyles.meta,
  },
});
