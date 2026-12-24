import { StyleSheet, Text, View } from 'react-native';

import { MaxScale, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { StatsPageData } from '@/services/db/statsPage';
import { KEEPING_UP_DAYS } from '@/utils/statsAnswers';
import { keepingUpLine } from '@/utils/statsPage';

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
          <View style={styles.count}>
            <Text style={[styles.numeral, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
              {keeping.days}
            </Text>
            <Text style={[styles.of, { color: colors.text }]}>{`of the last ${keeping.of} days studied`}</Text>
          </View>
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
  count: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: Spacing.sm,
  },
  numeral: {
    ...TextStyles.numeral,
  },
  of: {
    ...TextStyles.rowTitle,
    flexShrink: 1,
  },
  streak: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  line: {
    ...TextStyles.body,
  },
});
