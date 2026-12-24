import { Check } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { IconSize, MaxScale, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { QueueLeft } from '@/utils/today';

interface QueueRowProps {
  title: string;
  /** What is left today; null while loading (or nothing to count yet). Nothing left shows the row as done. */
  queue: QueueLeft | null;
  /** The line under the title when it isn't the due and new split (or "Practise more" once done). */
  detail?: string;
  disabled?: boolean;
  /** No hairline under it: the writing row, whose source filter sits under it. */
  last?: boolean;
  onPress: () => void;
}

/**
 * One of today's review queues on the Review tab: a `ListRow` with what is left and its due and new split, or a check
 * and "Done". The whole row starts that queue, or practice once it is done.
 */
export function QueueRow({ title, queue, detail, disabled = false, last, onPress }: QueueRowProps) {
  const { colors } = useTheme();
  const left = queue ? queue.due + queue.fresh : null;
  const done = left === 0;
  const line = detail ?? (done ? 'Practise more' : queue ? `${queue.due} due · ${queue.fresh} new` : undefined);
  const status = done ? 'done for today. Practise more' : [left === null ? null : `${left} left`, line].filter(Boolean).join(', ');
  return (
    <ListRow
      title={title}
      detail={line}
      value={done || left === null ? undefined : left}
      trailing={
        done ? (
          <View style={styles.done}>
            <Check color={colors.sageText} size={IconSize.sm} />
            <Text style={[styles.doneLabel, { color: colors.sageText }]} maxFontSizeMultiplier={MaxScale.label}>
              Done
            </Text>
          </View>
        ) : undefined
      }
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={`${title}: ${status || 'loading'}`}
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
