import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  comparesPatterns,
  isMarked,
  labelSlots,
  markCentre,
  NOW_LABEL,
  timelineById,
  timelineSummary,
  type LabelSlot,
  type Timeline,
  type TimelineLabel,
  type TimelineMark,
  type TimelineTrack,
} from '@/utils/diagrams/timeline';

import type { DiagramProps } from './types';

/** The room left and right of the line, in the label rows too, so a share of the width is the same place in both. */
const INSET = Spacing.sm;
/** A bar's thickness, a dot's radius, a tick's half height, and the lanes' distance from the line. */
const BAR = 6;
const DOT = 5;
const TICK = 6;
const LANE = 6;

const ALIGN = { left: 'flex-start', center: 'center', right: 'flex-end' } as const;
/** Flex shares in thousandths, so a row's shares add up to a whole. */
const share = (fraction: number) => Math.round(fraction * 1000);

/**
 * One label row's items, laid out by labelSlots: spacers and labels in flex shares, so the row grows with the text. A
 * label fills its share (its text wraps in it) and leans inside it by its slot's `align`.
 */
function LabelRow({ centres, render }: { centres: number[]; render: (index: number, slot: LabelSlot) => ReactNode }) {
  const slots = labelSlots(centres);
  const order = slots.map((slot, index) => ({ slot, index })).sort((a, b) => a.slot.left - b.slot.left);
  const children: ReactNode[] = [];
  let at = 0;
  for (const { slot, index } of order) {
    if (slot.left - at > 0.001) children.push(<View key={`gap${index}`} style={{ flex: share(slot.left - at) }} />);
    children.push(
      <View key={index} style={{ flex: share(slot.width) }}>
        {render(index, slot)}
      </View>,
    );
    at = slot.left + slot.width;
  }
  if (1 - at > 0.001) children.push(<View key="end" style={{ flex: share(1 - at) }} />);
  return <View style={styles.labelRow}>{children}</View>;
}

/** One line of the diagram: the time line (left to right, an arrow at its end), its marks, and "now". */
function TrackLine({ track, timeline, width, highlight }: { track: TimelineTrack; timeline: Timeline; width: number; highlight?: string }) {
  const { colors } = useTheme();
  const lanes = track.marks.some((mark) => mark.kind === 'span' && mark.lane === 1);
  const height = lanes ? 2 * (LANE + BAR) + 6 : 2 * TICK + 6;
  const axis = height / 2;
  const x = (place: number) => place * width;
  const colour = (mark: TimelineMark) => (isMarked(track, mark, highlight) ? colors.indigo : colors.textSecondary);

  return (
    <Svg width={width} height={height}>
      <Line x1={0} y1={axis} x2={width - 1} y2={axis} stroke={colors.textSecondary} strokeWidth={1} />
      <Polyline points={`${width - 7},${axis - 4} ${width - 1},${axis} ${width - 7},${axis + 4}`} fill="none" stroke={colors.textSecondary} strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" />
      {timeline.now !== undefined ? (
        <Line x1={x(timeline.now)} y1={0} x2={x(timeline.now)} y2={height} stroke={colors.textSecondary} strokeWidth={1} strokeDasharray="3 3" />
      ) : null}
      {track.marks.map((mark, index) => {
        const stroke = colour(mark);
        if (mark.kind === 'span') {
          const y = lanes ? axis + (mark.lane === 1 ? LANE : -LANE) : axis;
          return <Line key={index} x1={x(mark.from)} y1={y} x2={x(mark.to)} y2={y} stroke={stroke} strokeWidth={BAR} strokeLinecap="round" />;
        }
        if (mark.kind === 'ticks') {
          const step = mark.count > 1 ? (mark.to - mark.from) / (mark.count - 1) : 0;
          return Array.from({ length: mark.count }, (_, i) => (
            <Line key={`${index}-${i}`} x1={x(mark.from + i * step)} y1={axis - TICK} x2={x(mark.from + i * step)} y2={axis + TICK} stroke={stroke} strokeWidth={2} strokeLinecap="round" />
          ));
        }
        return mark.hollow ? (
          <Circle key={index} cx={x(mark.at)} cy={axis} r={DOT} fill="none" stroke={stroke} strokeWidth={1.5} strokeDasharray="2 2" />
        ) : (
          <Circle key={index} cx={x(mark.at)} cy={axis} r={DOT} fill={stroke} />
        );
      })}
    </Svg>
  );
}

/**
 * A time-line diagram (utils/diagrams/timeline.ts) on the phone: each line with its caption, labels above and below it
 * in their own rows (Dynamic Type grows them, the line stays put), the marks of the pattern shown in indigo, "now" as a
 * dashed upright line. One accessible element that says the whole diagram; `compact` (a sheet) is tighter.
 */
export function TimelineDiagram({ id, highlight, compact }: DiagramProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const timeline = timelineById(id);
  if (!timeline) return null;
  const compares = comparesPatterns(timeline);
  const labelSize = compact ? Type.sm : Type.md;
  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.max(0, event.nativeEvent.layout.width - 2 * INSET));

  const labels = (track: TimelineTrack, side: 'above' | 'below') => {
    const marks = track.marks.filter((mark): mark is TimelineMark & { label: TimelineLabel } => mark.label !== undefined && (mark.side ?? 'below') === side);
    if (marks.length === 0) return null;
    return (
      <LabelRow
        centres={marks.map(markCentre)}
        render={(index, slot) => {
          const mark = marks[index];
          const label = mark.label;
          const marked = compares && isMarked(track, mark, highlight);
          return (
            <>
              <RubyText text={label.text} fontSize={labelSize} color={marked ? colors.indigoText : colors.text} style={{ justifyContent: ALIGN[slot.align] }} />
              {label.meaning ? <Text style={[styles.meaning, { color: colors.textSecondary, textAlign: slot.align }]}>{label.meaning}</Text> : null}
            </>
          );
        }}
      />
    );
  };

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={timelineSummary(timeline)}
      onLayout={onLayout}
      style={[styles.diagram, { gap: compact ? Spacing.sm : Spacing.md }]}
    >
      {timeline.tracks.map((track, index) => {
        const shown = compares && highlight !== undefined && track.patternId === highlight;
        return (
          <View key={index} style={styles.track}>
            {track.caption ? <RubyNote text={track.caption} style={[styles.caption, { color: shown ? colors.indigoText : colors.textSecondary }]} /> : null}
            {index === 0 && timeline.now !== undefined ? (
              <LabelRow centres={[timeline.now]} render={(_, slot) => <Text style={[styles.meaning, { color: colors.textSecondary, textAlign: slot.align }]}>{NOW_LABEL}</Text>} />
            ) : null}
            {labels(track, 'above')}
            {width > 0 ? <TrackLine track={track} timeline={timeline} width={width} highlight={highlight} /> : null}
            {labels(track, 'below')}
          </View>
        );
      })}
      {timeline.note ? <Text style={[styles.note, { color: colors.textSecondary }]}>{timeline.note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  diagram: {
    paddingHorizontal: INSET,
  },
  track: {
    gap: Spacing.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  caption: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    fontWeight: '600',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
});
