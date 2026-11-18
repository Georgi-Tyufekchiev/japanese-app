import { Check, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export type QueueAccent = 'indigo' | 'sage' | 'amber';

const TEXT = { indigo: 'indigoText', sage: 'sageText', amber: 'amberText' } as const;

interface QueueRowProps {
  icon: LucideIcon;
  title: string;
  /** What the queue is: writing indigo, flashcards sage, My words amber. Only the icon and the action take it. */
  accent: QueueAccent;
  /** What is left today; 0 shows the row as done. Null while loading (or nothing to count yet). */
  left: number | null;
  /** Shown instead of the count while `left` is null (default a dash). */
  empty?: string;
  /** One line under the title, e.g. "12 due · 3 new". */
  detail: string;
  /** What a tap does: starting today's set, or practice once it is done. */
  action: string;
  disabled?: boolean;
  onPress: () => void;
}

/**
 * One of today's review queues on the Review tab, a sibling of `ReviewRow`: the icon in the queue's colour, its title
 * and one line, then what is left (a check once done) over the action. No box; the whole row is one button, so
 * anything else (the writing review's source chip) sits outside it.
 */
export function QueueRow({
  icon: Icon,
  title,
  accent,
  left,
  empty = '–',
  detail,
  action,
  disabled = false,
  onPress,
}: QueueRowProps) {
  const { colors } = useTheme();
  const done = left === 0;
  const status = done ? 'done for today' : left === null ? detail : `${left} left, ${detail}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${status}. ${action}`}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.row, { opacity: disabled ? 0.45 : pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Icon color={colors[accent]} size={IconSize.md} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={2}>
          {detail}
        </Text>
      </View>
      <View style={styles.end}>
        {done ? (
          <View style={styles.done}>
            <Check color={colors.sage} size={IconSize.sm} />
            <Text style={[styles.doneLabel, { color: colors.sageText }]} maxFontSizeMultiplier={MaxScale.label}>
              Done
            </Text>
          </View>
        ) : (
          <Text style={[styles.count, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {left ?? empty}
          </Text>
        )}
        <View style={styles.action}>
          <Text
            style={[styles.actionLabel, { color: colors[TEXT[accent]] }]}
            numberOfLines={1}
            maxFontSizeMultiplier={MaxScale.label}
          >
            {action}
          </Text>
          <ChevronRight color={colors[accent]} size={IconSize.sm} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 56,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.sm,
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
    fontSize: Type.sm,
  },
  end: {
    alignItems: 'flex-end',
    gap: 2,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  doneLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  actionLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
});
