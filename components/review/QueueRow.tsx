import { Check, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { IconSize, MaxScale, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface QueueRowProps {
  icon: LucideIcon;
  title: string;
  /** What is left today; 0 shows the row as done. Null while loading (or nothing to count yet). */
  left: number | null;
  /** Shown instead of the count while `left` is null (default a dash). */
  empty?: string;
  /** One line under the title, e.g. "12 due · 3 new". */
  detail: string;
  /** What a tap does (read aloud): starting today's set, or practice once it is done. */
  action: string;
  disabled?: boolean;
  /** No hairline under it: the last queue, or one with its own control below. */
  last?: boolean;
  onPress: () => void;
}

/**
 * One of today's review queues on the Review tab: a `ListRow` with what is left (a check once done). Anything else
 * (the writing review's source chip) sits outside it.
 */
export function QueueRow({ icon, title, left, empty = '–', detail, action, disabled = false, last, onPress }: QueueRowProps) {
  const { colors } = useTheme();
  const done = left === 0;
  const status = done ? 'done for today' : left === null ? detail : `${left} left, ${detail}`;
  return (
    <ListRow
      icon={icon}
      title={title}
      detail={detail}
      value={done ? undefined : (left ?? empty)}
      trailing={
        done ? (
          <View style={styles.done}>
            <Check color={colors.sage} size={IconSize.sm} />
            <Text style={[styles.doneLabel, { color: colors.sageText }]} maxFontSizeMultiplier={MaxScale.label}>
              Done
            </Text>
          </View>
        ) : undefined
      }
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={`${title}: ${status}. ${action}`}
      last={last}
    />
  );
}

const styles = StyleSheet.create({
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  doneLabel: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
