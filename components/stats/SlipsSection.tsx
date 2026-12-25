import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SegmentedControl, type Segment } from '@/components/SegmentedControl';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { RetentionKind } from '@/services/db/fsrsParameters';
import { STATS_MIN, type StatsPageData } from '@/services/db/statsPage';
import { percentOf } from '@/utils/statsAnswers';

import { RateRow } from './RateRow';
import { StatsSection } from './StatsSection';
import { useGrow } from './useGrow';

const INFO = [
  'The share of reviews remembered over the last 90 days, by memory age and by kind of item. Practice is not counted.',
  'Slips marks a group remembered at least 8 points less often than the rest. Groups show from 20 reviews, a kind from 100.',
];

/** Short names for the control (four to a phone's width); the line under it has the full one. */
const SEGMENT_NAMES: Record<RetentionKind, string> = {
  writing: 'Writing',
  kanji: 'Kanji',
  word: 'Words',
  production: 'English',
};

/** Where it slips: a kind from the control, then rate bars by memory age and by what the items are. */
export function SlipsSection({ data }: { data: StatsPageData }) {
  const { colors } = useTheme();
  const [choice, setChoice] = useState<RetentionKind | null>(null);
  const view = data.slips.find((v) => v.kind === choice) ?? data.slips[0];
  const grow = useGrow(view?.kind);
  const segments: Segment<RetentionKind>[] = data.slips.map((v) => ({ key: v.kind, label: SEGMENT_NAMES[v.kind] }));

  if (!view) {
    return (
      <StatsSection title="Where it slips" info={INFO}>
        <Text style={[styles.note, { color: colors.textSecondary }]}>{`Shown from ${STATS_MIN} reviews`}</Text>
      </StatsSection>
    );
  }
  return (
    <StatsSection title="Where it slips" info={INFO}>
      {segments.length > 1 && (
        <SegmentedControl segments={segments} selected={view.kind} onSelect={setChoice} accessibilityLabel="Kind of review" />
      )}
      <Text style={[styles.summary, { color: colors.textSecondary }]}>
        {`${view.name} · ${percentOf(view.overall)} of ${view.counted} reviews remembered`}
      </Text>
      {view.sections.map((section) => (
        <View key={section.title} style={styles.group}>
          <Text accessibilityRole="header" style={[styles.groupTitle, { color: colors.textSecondary }]}>
            {section.title}
          </Text>
          {section.rows.map((row) => (
            <RateRow
              key={row.label}
              label={row.label}
              rate={row.rate}
              slips={row.slips}
              grow={grow}
              accessibilityLabel={`${row.label}: ${percentOf(row.rate)} remembered, ${row.count} reviews${row.slips ? ', slips' : ''}`}
            />
          ))}
        </View>
      ))}
    </StatsSection>
  );
}

const styles = StyleSheet.create({
  note: {
    ...TextStyles.rowDetail,
  },
  summary: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  group: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  groupTitle: {
    ...TextStyles.meta,
    fontWeight: '600',
  },
});
