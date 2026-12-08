import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SegmentedControl, type Segment } from '@/components/SegmentedControl';
import { Fonts, MaxScale, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { RetentionKind } from '@/services/db/fsrsParameters';
import { STATS_MIN, type StatsPageData } from '@/services/db/statsPage';
import { percentOf } from '@/utils/statsAnswers';
import type { SlipRow } from '@/utils/statsPage';

import { RateTrack } from './RateTrack';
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

const LABEL_WIDTH = 120;
const VALUE_WIDTH = 44;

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
          <Text style={[styles.groupTitle, { color: colors.text }]}>{section.title}</Text>
          {section.rows.map((row) => (
            <RateRow key={row.label} row={row} grow={grow} />
          ))}
        </View>
      ))}
    </StatsSection>
  );
}

function RateRow({ row, grow }: { row: SlipRow; grow: ReturnType<typeof useGrow> }) {
  const { colors } = useTheme();
  const rate = percentOf(row.rate);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${row.label}: ${rate} remembered, ${row.count} reviews${row.slips ? ', slips' : ''}`}
    >
      <View style={styles.labelBox}>
        <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.label, { color: colors.text }]}>
          {row.label}
        </Text>
        {row.slips && (
          <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.slips, { color: colors.amberText }]}>
            slips
          </Text>
        )}
      </View>
      <RateTrack value={row.rate} grow={grow} />
      <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.value, { color: colors.text }]}>
        {rate}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  summary: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontVariant: ['tabular-nums'],
  },
  group: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  groupTitle: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 32,
  },
  labelBox: {
    width: LABEL_WIDTH,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  slips: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  value: {
    width: VALUE_WIDTH,
    textAlign: 'right',
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontVariant: ['tabular-nums'],
  },
});
