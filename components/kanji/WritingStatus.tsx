import { Check } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { LeitnerSelector } from '@/components/LeitnerSelector';
import { Section } from '@/components/Section';
import { IconSize, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { LeitnerStatus } from '@/types/kanji';

/** "Your progress": the kanji's writing status, set by hand, and the one-tap "I know this kanji". */
export function WritingStatus({ status, onChange }: { status: LeitnerStatus; onChange: (status: LeitnerStatus) => void }) {
  const { colors } = useTheme();
  return (
    <Section title="Your progress">
      <LeitnerSelector value={status} onChange={onChange} />
      {status === 5 ? (
        <View style={styles.known}>
          <Check color={colors.sageText} size={IconSize.sm} />
          <Text style={[styles.knownText, { color: colors.sageText }]}>You know this kanji</Text>
        </View>
      ) : (
        <FilledButton
          label="I know this kanji"
          icon={Check}
          size="small"
          variant="outline"
          onPress={() => onChange(5)}
          style={styles.button}
        />
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  known: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
  },
  knownText: {
    ...TextStyles.rowDetail,
    fontWeight: '600',
  },
  button: {
    alignSelf: 'flex-start',
  },
});
