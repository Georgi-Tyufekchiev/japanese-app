import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface FilledButtonProps {
  label: string;
  onPress: () => void;
  /** Accent colour; defaults to indigo. */
  color?: string;
  /** filled: solid accent with white text (the main action); outline: accent border and text (a second one). */
  variant?: 'filled' | 'outline';
  /** small: for a button inside a bar or banner. */
  size?: 'regular' | 'small';
  /** Leading icon. */
  icon?: LucideIcon;
  disabled?: boolean;
  /** Show a trailing chevron (for "Next"). */
  chevron?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** The app's action button (Start, Save, Pass, Next, Done…); squishes when pressed. */
export function FilledButton({
  label,
  onPress,
  color,
  variant = 'filled',
  size = 'regular',
  icon: Icon,
  disabled = false,
  chevron = false,
  accessibilityLabel,
  style,
}: FilledButtonProps) {
  const { colors } = useTheme();
  const accent = color ?? colors.indigo;
  const filled = variant === 'filled';
  const small = size === 'small';
  // Amber is too bright for white text in dark mode.
  const foreground = filled ? (accent === colors.amber ? colors.onAccent : colors.onSolid) : accent;
  return (
    <SquishPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.button,
        small && styles.small,
        filled ? { backgroundColor: accent } : { borderColor: accent, borderWidth: 1.5 },
        { opacity: disabled ? 0.45 : 1 },
        style,
      ]}
    >
      {Icon ? <Icon color={foreground} size={small ? 16 : 18} strokeWidth={2} /> : null}
      <Text style={[styles.label, small && styles.smallLabel, { color: foreground }]} numberOfLines={1}>
        {label}
      </Text>
      {chevron ? <ChevronRight color={foreground} size={18} strokeWidth={2} /> : null}
    </SquishPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.md,
  },
  small: {
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
    gap: Spacing.xs + 2,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '600',
  },
  smallLabel: {
    fontSize: 15,
  },
});
