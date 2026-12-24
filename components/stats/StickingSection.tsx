import { StyleSheet, Text, View } from 'react-native';

import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { StatsPageData } from '@/services/db/statsPage';
import { STATS_MIN } from '@/services/db/statsPage';
import { stickingPending, stickingValue, VERDICT_WORDS, type StickingRow } from '@/utils/statsPage';

import { RateTrack } from './RateTrack';
import { StatsSection } from './StatsSection';
import { useGrow } from './useGrow';

const INFO = [
  'What you remembered over the last 90 days, against the chance the schedule gave each review. Reviews on a later day only; practice is not counted.',
  'The tick is what the schedule expected. Shown from 100 reviews of a kind.',
];

/** Is it sticking: per kind, the share remembered with a tick at the share the schedule expected. */
export function StickingSection({ data }: { data: StatsPageData }) {
  const { colors } = useTheme();
  const grow = useGrow(data.sticking.length);
  const ready = data.sticking.filter((row) => row.verdict !== null);
  const pending = stickingPending(data.sticking, STATS_MIN);
  return (
    <StatsSection title="Is it sticking?" info={INFO}>
      {ready.map((row, index) => (
        <Row key={row.kind} row={row} grow={grow} last={index === ready.length - 1 && !pending} />
      ))}
      {pending && <Text style={[styles.pending, { color: colors.textSecondary }]}>{pending}</Text>}
    </StatsSection>
  );
}

function Row({ row, grow, last }: { row: StickingRow; grow: ReturnType<typeof useGrow>; last: boolean }) {
  const { colors } = useTheme();
  if (row.verdict === null) return null;
  const value = stickingValue(row);
  return (
    <View
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
      accessible
      accessibilityLabel={`${row.name}: ${value.replace(' · ', ', ')}, ${VERDICT_WORDS[row.verdict].toLowerCase()}`}
    >
      <View style={styles.head}>
        <Text style={[styles.name, { color: colors.text }]}>{row.name}</Text>
        <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
      </View>
      <RateTrack value={row.remembered} mark={row.expected} grow={grow} />
      <Text style={[styles.verdict, { color: colors.textSecondary }]}>{VERDICT_WORDS[row.verdict]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  name: {
    ...TextStyles.rowTitle,
    flexShrink: 1,
  },
  value: {
    ...TextStyles.rowDetail,
    marginLeft: 'auto',
    fontVariant: ['tabular-nums'],
  },
  verdict: {
    ...TextStyles.meta,
  },
  pending: {
    ...TextStyles.rowDetail,
    paddingTop: Spacing.xs,
  },
});
