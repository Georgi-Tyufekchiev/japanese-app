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
  /** Indigo, as every control; amber for the streak, muted while there is none. */
  tone?: 'indigo' | 'amber' | 'muted';
  /** The icon filled in (the streak's flame once today counts). */
  filled?: boolean;
}

/** A root header's (or a section title's) action: indigo, at least 44 pt, its right edge on the page's margin. */
export function HeaderAction({ icon: Icon, label, onPress, accessibilityLabel, tone = 'indigo', filled = false }: HeaderActionProps) {
  const { colors } = useTheme();
  const color = tone === 'amber' ? colors.amber : tone === 'muted' ? colors.textSecondary : colors.indigo;
  const textColor = tone === 'amber' ? colors.amberText : tone === 'muted' ? colors.textSecondary : colors.indigoText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {Icon ? <Icon color={color} fill={filled ? color : 'transparent'} size={label ? IconSize.sm : IconSize.lg} /> : null}
      {label ? (
        <Text style={[styles.label, { color: textColor }]} maxFontSizeMultiplier={MaxScale.label}>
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
    flexShrink: 1,
  },
});
