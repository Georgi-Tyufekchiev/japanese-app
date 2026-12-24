import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface HeaderActionProps {
  icon?: LucideIcon;
  /** Shown beside the icon ("Reference"); without it the button is the icon alone. */
  label?: string;
  onPress: () => void;
  accessibilityLabel: string;
}

/** A root header's action: indigo, at least 44 pt, its right edge on the page's margin. */
export function HeaderAction({ icon: Icon, label, onPress, accessibilityLabel }: HeaderActionProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {Icon ? <Icon color={colors.indigo} size={label ? IconSize.sm : IconSize.lg} /> : null}
      {label ? (
        <Text style={[styles.label, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    minWidth: 44,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.xs,
  },
  label: {
    ...TextStyles.rowDetail,
  },
});
