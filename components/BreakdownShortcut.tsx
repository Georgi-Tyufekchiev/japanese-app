import { useRouter } from 'expo-router';
import { ChevronRight, ScanText, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** Opens the sentence breakdown (Words tab); shown on the Dashboard and above the word list. */
export function BreakdownShortcut() {
  const router = useRouter();
  return (
    <ShortcutRow
      icon={ScanText}
      title="Break down a sentence"
      detail="Paste or scan Japanese: furigana, words, conjugations, particles"
      onPress={() => router.push('/words/breakdown')}
    />
  );
}

interface ShortcutRowProps {
  icon: LucideIcon;
  title: string;
  detail: string;
  onPress: () => void;
}

/** A full-width indigo row that opens another screen. */
function ShortcutRow({ icon: Icon, title, detail, onPress }: ShortcutRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.indigoSoft, borderColor: colors.indigo, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.surface }]}>
        <Icon color={colors.indigo} size={IconSize.md} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.indigoText }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <ChevronRight color={colors.indigo} size={IconSize.md} />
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
    fontSize: Type.md,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
