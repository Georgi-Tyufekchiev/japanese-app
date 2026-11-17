import { CircleCheck, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface TodayTileProps {
  icon: LucideIcon;
  title: string;
  /** Accent and its soft tint, e.g. indigo / indigoSoft. */
  color: string;
  tint: string;
  /** What is left today; 0 shows the tile as done. Null while loading (or nothing to count yet). */
  left: number | null;
  /** Shown instead of the count while `left` is null (default a dash). */
  empty?: string;
  /** One line under the count, e.g. "12 due · 3 new". */
  detail: string;
  /** Label of the button: starting today's set, or practice when it is done. */
  action: string;
  disabled?: boolean;
  onPress: () => void;
  /** Extra control under the detail, e.g. the writing review's source picker. */
  children?: ReactNode;
}

/**
 * Half-width tile for one of today's reviews on a soft tint of its colour: what is left in large type
 * (a check once done) and one button. The whole tile is the button.
 */
export function TodayTile({
  icon: Icon,
  title,
  color,
  tint,
  left,
  detail,
  action,
  disabled = false,
  onPress,
  children,
  empty = '–',
}: TodayTileProps) {
  const { colors } = useTheme();
  const done = left === 0;
  return (
    <SquishPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${done ? 'done for today' : `${left ?? ''} left, ${detail}`}. ${action}`}
      style={[styles.tile, { backgroundColor: tint, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: color }]}>
          <Icon color={colors.onSolid} size={16} />
        </View>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {done ? (
        <View style={styles.doneRow}>
          <CircleCheck color={colors.sage} size={30} />
          <Text style={[styles.doneLabel, { color: colors.sage }]}>Done</Text>
        </View>
      ) : (
        <Text style={[styles.count, { color }]}>{left ?? empty}</Text>
      )}
      <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>
        {detail}
      </Text>
      {children}
      <View style={[styles.button, done ? { borderColor: color, borderWidth: 1.5 } : { backgroundColor: color }]}>
        <Text style={[styles.buttonLabel, { color: done ? color : colors.onSolid }]} numberOfLines={1}>
          {action}
        </Text>
      </View>
    </SquishPressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: 44,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
    marginTop: Spacing.xs,
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    height: 53,
    marginTop: Spacing.xs,
  },
  doneLabel: {
    fontFamily: Fonts.latin,
    fontSize: 22,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
  button: {
    marginTop: Spacing.sm,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  buttonLabel: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
});
