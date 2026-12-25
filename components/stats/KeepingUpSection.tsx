import { StyleSheet, Text, View } from 'react-native';

import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { StatsPageData } from '@/services/db/statsPage';
import { KEEPING_UP_DAYS } from '@/utils/statsAnswers';
import { keepingUpLine } from '@/utils/statsPage';

import { BigCount } from './BigCount';
import { StatsSection } from './StatsSection';
import { StudyCalendar } from './StudyCalendar';

const INFO = [
  'A day counts when you reviewed or practised. Squares are shaded against your own lighter and busier days.',
  `The line looks at the last ${KEEPING_UP_DAYS} days, today included. The streak is days in a row, counting yesterday until you study today.`,
];

/**
 * Am I keeping up: the days studied as a large count (as Review shows what is due), the streak in amber, then the
 * study calendar. VoiceOver reads the count and the streak as one line.
 */
export function KeepingUpSection({ data }: { data: StatsPageData }) {
  const { colors } = useTheme();
  const { keeping } = data;
  return (
    <StatsSection title="Keeping up" info={INFO}>
      {keeping.verdict === 'none' ? (
        <Text style={[styles.line, { color: colors.textSecondary }]}>{keepingUpLine(keeping)}</Text>
      ) : (
        <View style={styles.head} accessible accessibilityLabel={keepingUpLine(keeping)}>
          <BigCount value={keeping.days} text={`of the last ${keeping.of} days studied`} />
          {keeping.streak > 1 ? (
            <Text style={[styles.streak, { color: colors.amberText }]}>{`${keeping.streak} day streak`}</Text>
          ) : null}
        </View>
      )}
      <StudyCalendar grid={data.calendar} />
    </StatsSection>
  );
}

const styles = StyleSheet.create({
  head: {
    marginBottom: Spacing.sm,
  },
  streak: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  line: {
    ...TextStyles.body,
  },
});
