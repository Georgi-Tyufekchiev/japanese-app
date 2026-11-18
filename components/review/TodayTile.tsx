import { CircleCheck, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { accentFill, Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export type TodayTileAccent = 'indigo' | 'sage' | 'amber';

const SOFT = { indigo: 'indigoSoft', sage: 'sageSoft', amber: 'amberSoft' } as const;
const TEXT = { indigo: 'indigoText', sage: 'sageText', amber: 'amberText' } as const;

interface TodayTileProps {
  icon: LucideIcon;
  title: string;
  /** What the review is: writing indigo, flashcards sage, My words amber. Tint, count, badge and button follow it. */
  accent: TodayTileAccent;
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
  /** VoiceOver can't reach a control inside the tile's button, so the tile offers it as an action too. */
  accessibilityActions?: AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
}

/**
 * Half-width tile for one of today's reviews on a soft tint of its colour: what is left in large type
 * (a check once done) and one button. The whole tile is the button.
 */
export function TodayTile({
  icon: Icon,
  title,
  accent,
  left,
  detail,
  action,
  disabled = false,
  onPress,
  children,
  empty = '–',
  accessibilityActions,
  onAccessibilityAction,
}: TodayTileProps) {
  const { colors } = useTheme();
  const done = left === 0;
  const color = colors[accent];
  const textColor = colors[TEXT[accent]];
  const fill = accentFill(colors, accent);
  return (
    <SquishPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${done ? 'done for today' : `${left ?? ''} left, ${detail}`}. ${action}`}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      style={[styles.tile, { backgroundColor: colors[SOFT[accent]], opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: fill.fill }]}>
          <Icon color={fill.foreground} size={IconSize.sm} />
        </View>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {done ? (
        <View style={styles.doneRow}>
          <CircleCheck color={colors.sage} size={30} />
          <Text style={[styles.doneLabel, { color: colors.sageText }]}>Done</Text>
        </View>
      ) : (
        // large text
        <Text style={[styles.count, { color }]}>{left ?? empty}</Text>
      )}
      <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>
        {detail}
      </Text>
      {children}
      <View style={[styles.button, done ? { borderColor: color, borderWidth: 1.5 } : { backgroundColor: fill.fill }]}>
        <Text style={[styles.buttonLabel, { color: done ? textColor : fill.foreground }]} numberOfLines={1}>
          {action}
        </Text>
      </View>
    </SquishPressable>
  );
}

const COUNT_LINE = 50;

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
    fontSize: Type.md,
    fontWeight: '600',
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.display,
    lineHeight: COUNT_LINE,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
    marginTop: Spacing.xs,
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    height: COUNT_LINE,
    marginTop: Spacing.xs,
  },
  doneLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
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
    fontSize: Type.md,
    fontWeight: '600',
  },
});
