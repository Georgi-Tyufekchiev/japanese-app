import { Check } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { IconSize, MaxScale, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { QueueLeft } from '@/utils/today';

interface QueueRowProps {
  title: string;
  /** What is left today; null while loading (or nothing to count yet). */
  queue: QueueLeft | null;
  /** Reviews of this queue done today: with nothing left, only then is it "Done". */
  done?: number;
  /** What a practice round can draw on: with nothing left and none of this, the row is off. */
  available?: number;
  /** The line under the title when it isn't the due and new split (or what a finished queue offers). */
  detail?: string;
  disabled?: boolean;
  /** No hairline under it: the writing row, whose source filter sits under it. */
  last?: boolean;
  onPress: () => void;
}

/**
 * One of today's review queues on the Review tab: a `ListRow` with what is left and its due and new split. The whole
 * row starts that queue. With nothing left it says "Done" (something was reviewed today) or "Nothing due", and starts
 * practice, or is off when there is nothing to practise.
 */
export function QueueRow({ title, queue, done = 0, available = 0, detail, disabled = false, last, onPress }: QueueRowProps) {
  const { colors } = useTheme();
  const left = queue ? queue.due + queue.fresh : null;
  const empty = left === 0;
  const offer = available > 0 ? 'Practise more' : 'Nothing to practise';
  const line = detail ?? (empty ? offer : queue ? `${queue.due} due · ${queue.fresh} new` : undefined);
  const state = done > 0 ? 'done for today' : 'nothing due';
  const status = (empty ? [state, detail ?? offer] : [left === null ? null : `${left} left`, line]).filter(Boolean).join(', ');
  return (
    <ListRow
      title={title}
      detail={line}
      value={empty || left === null ? undefined : left}
      trailing={
        !empty ? undefined : done > 0 ? (
          <View style={styles.done}>
            <Check color={colors.sageText} size={IconSize.sm} />
            <Text style={[styles.doneLabel, { color: colors.sageText }]} maxFontSizeMultiplier={MaxScale.label}>
              Done
            </Text>
          </View>
        ) : (
          <Text style={[styles.nothing, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
            Nothing due
          </Text>
        )
      }
      onPress={onPress}
      disabled={disabled || (empty && available === 0)}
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
  nothing: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  doneLabel: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
