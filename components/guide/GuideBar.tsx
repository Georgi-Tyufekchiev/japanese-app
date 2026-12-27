import { StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { STEP_NAMES, type GuideStep } from '@/utils/guide';

/** Where the guided session is ("Step 2 of 4 · Practise"; `titled`: the page's title names the step) and the way past this step. */
export function GuideBar({ step, position, total, titled, onSkip }: { step: GuideStep; position: number; total: number; titled?: boolean; onSkip: () => void }) {
  const { colors } = useTheme();
  if (!total) return null;
  return (
    <View style={styles.row}>
      <Text style={[styles.where, { color: colors.textSecondary }]}>{`Step ${position} of ${total}${titled ? '' : ` · ${STEP_NAMES[step]}`}`}</Text>
      <FilledButton label="Skip" accessibilityLabel={`Skip ${STEP_NAMES[step]}`} variant="plain" size="small" onPress={onSkip} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  where: { ...TextStyles.meta, fontVariant: ['tabular-nums'] },
});
