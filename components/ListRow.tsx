import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type AccessibilityRole, type StyleProp, type ViewStyle } from 'react-native';

import { IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface ListRowProps {
  title: string;
  /** Drawn in place of the plain title (furigana: a `RubyText` or `RubyNote`); `title` still names the row aloud. */
  titleNode?: ReactNode;
  /** One line under the title. */
  detail?: string;
  /** Drawn at the end of the detail line (an amber ✦). */
  detailSuffix?: ReactNode;
  /** A line icon before the title, in grey; rows carry no accent of their own. */
  icon?: LucideIcon;
  /** Anything else before the title (a cover, a numeral). */
  leading?: ReactNode;
  /** A count or short fact at the right. */
  value?: string | number;
  /** A mark in place of the value, inside the row's button (a check and "Done"). */
  trailing?: ReactNode;
  /** A control at the right, outside the row's own button (an `AudioButton`, a switch). */
  accessory?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** A group's header that opens and closes: the chevron points down while open. */
  expanded?: boolean;
  /** A radio's state (`accessibilityRole="radio"`). */
  checked?: boolean;
  /** False where the row's press is not "open this" (a radio, a row with its own menu). */
  chevron?: boolean;
  /** No hairline under the last row of a group. */
  last?: boolean;
  disabled?: boolean;
  /** The chosen row of a chooser, said as selected (the caller draws it with `style`). */
  selected?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The plain row of every list: no box or tint, one hairline under it. A chevron shows that it opens something. At
 * least 52 high, growing with its text.
 */
export function ListRow({
  title,
  titleNode,
  detail,
  detailSuffix,
  icon: Icon,
  leading,
  value,
  trailing,
  accessory,
  onPress,
  onLongPress,
  expanded,
  checked,
  chevron: showChevron = true,
  last = false,
  disabled = false,
  selected,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityHint,
  style,
}: ListRowProps) {
  const { colors } = useTheme();
  const pressable = onPress !== undefined || onLongPress !== undefined;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const chevron = pressable && showChevron ? <Chevron color={colors.textSecondary} size={IconSize.sm} /> : null;
  const main = (
    <>
      {Icon ? <Icon color={colors.textSecondary} size={IconSize.md} /> : null}
      {leading}
      <View style={styles.text}>
        {titleNode ?? <Text style={[styles.title, { color: colors.text }]}>{title}</Text>}
        {detail ? (
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            {detail}
            {detailSuffix}
          </Text>
        ) : null}
      </View>
      {value !== undefined ? <Text style={[styles.value, { color: colors.textSecondary }]}>{value}</Text> : null}
      {trailing}
    </>
  );
  const label = accessibilityLabel ?? [title, detail, value].filter((part) => part !== undefined && part !== '').join(', ');
  return (
    <View
      style={[
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
        disabled && styles.disabled,
        style,
      ]}
    >
      {pressable ? (
        <Pressable
          onPress={onPress}
          onLongPress={onLongPress}
          disabled={disabled}
          accessibilityRole={accessibilityRole}
          accessibilityLabel={label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled, expanded, checked, selected }}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        >
          {main}
          {accessory ? null : chevron}
        </Pressable>
      ) : (
        <View style={styles.main} accessible accessibilityLabel={label}>
          {main}
        </View>
      )}
      {accessory}
      {accessory ? chevron : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
    minHeight: 52,
    paddingVertical: Spacing.ms,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...TextStyles.rowTitle,
  },
  detail: {
    ...TextStyles.rowDetail,
  },
  value: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  disabled: {
    opacity: 0.45,
  },
});
