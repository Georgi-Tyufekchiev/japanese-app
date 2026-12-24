import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { accentFill, Fonts, IconSize, MaxScale, Radius, Spacing, TextStyles, Type, type FillAccent } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** What a button grades; `primary` for everything else, whatever kind of study it starts. */
export type ButtonTone = 'primary' | 'pass' | 'miss' | 'guide';

const ACCENT: Record<ButtonTone, FillAccent> = { primary: 'indigo', pass: 'sage', miss: 'vermilion', guide: 'amber' };

interface FilledButtonProps {
  label: string;
  /** A second, small line under the label (a rating's next review). */
  detail?: string;
  onPress: () => void;
  /** Only for grading buttons (pass, miss, guide); the default is the one primary look. */
  tone?: ButtonTone;
  /**
   * filled: the screen's one main action (solid fill, ink label). outline: the second-level button, drawn soft (the
   * tone's tint and text, no border; the name is kept from its old outline look). plain: a text link.
   */
  variant?: 'filled' | 'outline' | 'plain';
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
  detail,
  onPress,
  tone = 'primary',
  variant = 'filled',
  size = 'regular',
  icon: Icon,
  disabled = false,
  chevron = false,
  accessibilityLabel,
  style,
}: FilledButtonProps) {
  const { colors } = useTheme();
  const accent = ACCENT[tone];
  const { fill, foreground: ink } = accentFill(colors, accent);
  const background = variant === 'filled' ? fill : variant === 'outline' ? colors[`${accent}Soft`] : 'transparent';
  const foreground = variant === 'filled' ? ink : colors[`${accent}Text`];
  const small = size === 'small';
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
        variant === 'plain' && styles.plain,
        detail !== undefined && styles.stacked,
        { backgroundColor: background, opacity: disabled ? 0.45 : 1 },
        style,
      ]}
    >
      {Icon ? <Icon color={foreground} size={small ? IconSize.sm : IconSize.md} strokeWidth={2} /> : null}
      <Text
        style={[styles.label, small && styles.smallLabel, { color: foreground }]}
        // Two lines at a large text size rather than a cut-off label.
        numberOfLines={2}
        maxFontSizeMultiplier={MaxScale.label}
      >
        {label}
      </Text>
      {detail !== undefined ? (
        <Text style={[styles.detail, { color: foreground }]} maxFontSizeMultiplier={MaxScale.label}>
          {detail}
        </Text>
      ) : null}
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
    minHeight: 52,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
  },
  small: {
    minHeight: 44,
    gap: Spacing.xs,
    paddingHorizontal: Spacing.ms,
  },
  plain: {
    minHeight: 44,
    paddingHorizontal: Spacing.sm,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: Type.button,
    lineHeight: 22,
    fontWeight: '600',
    // "Start · 20" keeps its width as the count changes.
    fontVariant: ['tabular-nums'],
  },
  // Label over detail, with the narrow sides four in a row need.
  stacked: {
    flexDirection: 'column',
    gap: 0,
    paddingHorizontal: Spacing.xs,
  },
  detail: {
    ...TextStyles.meta,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  smallLabel: {
    fontSize: Type.md,
    lineHeight: 20,
  },
});
