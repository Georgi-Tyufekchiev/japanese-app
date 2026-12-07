import type { ReactNode } from 'react';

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

import { RubyText } from '../../../ui/RubyText';
import type { DiagramProps } from './types';
import './timeline.css';

/** A bar's lanes' distance from the line, a bar's thickness (timeline.css), a tick's half height and a dot's radius, in px. */
const LANE = 6;
const BAR = 6;
const TICK = 6;
const DOT = 5;

/** Flex shares in thousandths, so a row's shares add up to a whole however the browser rounds. */
const share = (fraction: number) => `${Math.round(fraction * 1000)} 1 0`;
const percent = (fraction: number) => `${fraction * 100}%`;

/** One label row's items, laid out by labelSlots: spacers and labels in flex shares, so the row grows with the text. */
function LabelRow({ centres, render }: { centres: number[]; render: (index: number, slot: LabelSlot) => ReactNode }) {
  const slots = labelSlots(centres);
  const order = slots.map((slot, index) => ({ slot, index })).sort((a, b) => a.slot.left - b.slot.left);
  const children: ReactNode[] = [];
  let at = 0;
  for (const { slot, index } of order) {
    if (slot.left - at > 0.001) children.push(<span key={`gap${index}`} style={{ flex: share(slot.left - at) }} />);
    children.push(
      <span key={index} className={`timeline-label timeline-label-${slot.align}`} style={{ flex: share(slot.width) }}>
        {render(index, slot)}
      </span>,
    );
    at = slot.left + slot.width;
  }
  if (1 - at > 0.001) children.push(<span key="end" style={{ flex: share(1 - at) }} />);
  return <div className="timeline-row">{children}</div>;
}

/** One line of the diagram: the time line (left to right, an arrow at its end), its marks, and "now". */
function TrackLine({ track, timeline, highlight }: { track: TimelineTrack; timeline: Timeline; highlight?: string }) {
  const lanes = track.marks.some((mark) => mark.kind === 'span' && mark.lane === 1);
  const height = lanes ? 2 * (LANE + BAR) + 6 : 2 * TICK + 6;
  const axis = height / 2;
  const tone = (mark: TimelineMark) => (isMarked(track, mark, highlight) ? ' timeline-marked' : '');
  return (
    <svg className="timeline-line" width="100%" height={height} aria-hidden="true">
      <line className="timeline-axis" x1="0" y1={axis} x2="100%" y2={axis} />
      <svg x="100%" y={axis} overflow="visible">
        <polyline className="timeline-axis" points="-7,-4 -1,0 -7,4" />
      </svg>
      {timeline.now !== undefined ? <line className="timeline-now" x1={percent(timeline.now)} y1="0" x2={percent(timeline.now)} y2={height} /> : null}
      {track.marks.map((mark, index) => {
        if (mark.kind === 'span') {
          const y = lanes ? axis + (mark.lane === 1 ? LANE : -LANE) : axis;
          return <line key={index} className={`timeline-bar${tone(mark)}`} x1={percent(mark.from)} y1={y} x2={percent(mark.to)} y2={y} />;
        }
        if (mark.kind === 'ticks') {
          const step = mark.count > 1 ? (mark.to - mark.from) / (mark.count - 1) : 0;
          return Array.from({ length: mark.count }, (_, i) => (
            <line
              key={`${index}-${i}`}
              className={`timeline-tick${tone(mark)}`}
              x1={percent(mark.from + i * step)}
              y1={axis - TICK}
              x2={percent(mark.from + i * step)}
              y2={axis + TICK}
            />
          ));
        }
        return <circle key={index} className={`${mark.hollow ? 'timeline-ring' : 'timeline-dot'}${tone(mark)}`} cx={percent(mark.at)} cy={axis} r={mark.hollow ? DOT + 1 : DOT} />;
      })}
    </svg>
  );
}

/**
 * A time-line diagram (utils/diagrams/timeline.ts, as KanjiApp's components/diagrams/TimelineDiagram.tsx): each line
 * with its caption, labels above and below it in their own rows, the marks of the pattern shown in indigo, "now" as a
 * dashed upright line. One image to a screen reader, with the whole diagram in its label.
 */
export function TimelineDiagram({ id, highlight }: DiagramProps) {
  const timeline = timelineById(id);
  if (!timeline) return null;
  const compares = comparesPatterns(timeline);

  const labels = (track: TimelineTrack, side: 'above' | 'below') => {
    const marks = track.marks.filter((mark): mark is TimelineMark & { label: TimelineLabel } => mark.label !== undefined && (mark.side ?? 'below') === side);
    if (marks.length === 0) return null;
    return (
      <LabelRow
        centres={marks.map(markCentre)}
        render={(index) => {
          const mark = marks[index];
          const marked = compares && isMarked(track, mark, highlight);
          return (
            <>
              <span className={`timeline-ja${marked ? ' timeline-ja-marked' : ''}`} lang="ja">
                <RubyText text={mark.label.text} />
              </span>
              {mark.label.meaning ? <span className="muted timeline-meaning">{mark.label.meaning}</span> : null}
            </>
          );
        }}
      />
    );
  };

  return (
    <figure className="timeline" role="img" aria-label={timelineSummary(timeline)}>
      {timeline.tracks.map((track, index) => {
        const shown = compares && highlight !== undefined && track.patternId === highlight;
        return (
          <div key={index} className="timeline-track">
            {track.caption ? (
              <p className={`timeline-caption${shown ? ' timeline-caption-shown' : ''}`}>
                <RubyText text={track.caption} />
              </p>
            ) : null}
            {index === 0 && timeline.now !== undefined ? (
              <LabelRow centres={[timeline.now]} render={() => <span className="muted timeline-meaning">{NOW_LABEL}</span>} />
            ) : null}
            {labels(track, 'above')}
            <TrackLine track={track} timeline={timeline} highlight={highlight} />
            {labels(track, 'below')}
          </div>
        );
      })}
      {timeline.note ? <p className="muted timeline-note">{timeline.note}</p> : null}
    </figure>
  );
}
