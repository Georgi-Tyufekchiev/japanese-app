import { useRouter } from 'expo-router';
import { ChevronRight, ScanText } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** Opens the sentence breakdown (Words tab); shown low on the Today tab as a plain row with a line icon in grey. */
export function BreakdownShortcut() {
  const router = useRouter();
  const { colors } = useTheme();
  const title = 'Break down a sentence';
  const detail = 'Paste or scan Japanese: furigana, words, conjugations, particles';
  return (
    <Pressable
      onPress={() => router.push('/words/breakdown')}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <ScanText color={colors.textSecondary} size={IconSize.md} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    minHeight: 44,
    paddingVertical: Spacing.sm,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
