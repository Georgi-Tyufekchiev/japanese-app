import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSize, PRESSED_OPACITY, SECTION_TITLE_STYLE, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A source's name and fact over its lines. With `onToggle` it folds them; without, they are always shown. */
export function SourceHeader({ title, fact, open, onToggle }: { title: string; fact: string; open: boolean; onToggle?: () => void }) {
  const { colors } = useTheme();
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <Pressable
      onPress={onToggle}
      disabled={!onToggle}
      style={({ pressed }) => [styles.header, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
      accessibilityRole={onToggle ? 'button' : 'header'}
      accessibilityLabel={`${title}, ${fact}`}
      accessibilityState={onToggle ? { expanded: open } : undefined}
    >
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.fact, { color: colors.textSecondary }]}>{fact}</Text>
      </View>
      {onToggle ? <Chevron color={colors.textSecondary} size={IconSize.md} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 52,
    marginTop: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...SECTION_TITLE_STYLE,
  },
  fact: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
  },
});
