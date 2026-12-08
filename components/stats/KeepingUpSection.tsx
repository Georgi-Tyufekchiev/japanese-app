import { StyleSheet, Text } from 'react-native';

import { Fonts, Spacing, Type } from '@/constants/theme';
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

/** Am I keeping up: one plain line, then the study calendar. */
export function KeepingUpSection({ data }: { data: StatsPageData }) {
  const { colors } = useTheme();
  return (
    <StatsSection title="Keeping up" info={INFO}>
      <Text style={[styles.line, { color: colors.text }]}>{keepingUpLine(data.keeping)}</Text>
      <StudyCalendar grid={data.calendar} />
    </StatsSection>
  );
}

const styles = StyleSheet.create({
  line: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
    marginBottom: Spacing.xs,
  },
});
