import { useRouter } from 'expo-router';
import { ChevronRight, ScanText } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** Opens the sentence breakdown (Words tab); shown on the Dashboard and above the word list. */
export function BreakdownShortcut() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/words/breakdown')}
      accessibilityRole="button"
      accessibilityLabel="Break down a sentence"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.indigoSoft, borderColor: colors.indigo, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.surface }]}>
        <ScanText color={colors.indigo} size={20} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.indigo }]}>Break down a sentence</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>
          Paste or scan Japanese: furigana, words, conjugations, particles
        </Text>
      </View>
      <ChevronRight color={colors.indigo} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
});
