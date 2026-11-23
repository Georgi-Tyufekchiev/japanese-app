import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { accentFill, Fonts, IconSize, MaxScale, Radius, Spacing, Type, type FillAccent } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface FilledButtonProps {
  label: string;
  onPress: () => void;
  /** Accent colour; defaults to indigo. */
  color?: string;
  /** filled: solid fill with white (or, on amber, dark) text: the main action; outline: accent border and text (a second one). */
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

const ACCENTS: readonly FillAccent[] = ['indigo', 'sage', 'vermilion', 'amber'];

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
  // The four accents take their deeper fill and its paired foreground (filled) or their text shade (outline), 4.5:1 or
  // more; any other colour (a JLPT colour…) is drawn as given, with white text when filled.
  const name = ACCENTS.find((key) => colors[key] === accent);
  const fill = filled && name ? accentFill(colors, name) : null;
  const background = fill ? fill.fill : accent;
  const foreground = filled ? (fill ? fill.foreground : colors.onSolid) : name ? colors[`${name}Text`] : accent;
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
        filled ? { backgroundColor: background } : { borderColor: accent, borderWidth: 1.5 },
        { opacity: disabled ? 0.45 : 1 },
        style,
      ]}
    >
      {Icon ? <Icon color={foreground} size={small ? IconSize.sm : IconSize.md} strokeWidth={2} /> : null}
      <Text
        style={[styles.label, small && styles.smallLabel, { color: foreground }]}
        numberOfLines={1}
        maxFontSizeMultiplier={MaxScale.label}
      >
        {label}
      </Text>
      {chevron ? <ChevronRight color={foreground} size={IconSize.md} strokeWidth={2} /> : null}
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
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    gap: Spacing.xs + 2,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.button,
    fontWeight: '600',
    // "Start · 20" keeps its width as the count changes.
    fontVariant: ['tabular-nums'],
  },
  smallLabel: {
    fontSize: Type.md,
  },
});
