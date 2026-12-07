import { stripRuby } from '@/utils/ruby';

import type { DiagramEntry, DiagramText } from './types';

/**
 * The time-line diagrams (utils/grammarDiagrams.ts): where an action sits in time, drawn on a line that runs left to
 * right. One renderer draws them all from this data (components/diagrams/TimelineDiagram.tsx, the reader's
 * TimelineDiagram.tsx). Positions run from 0 (the line's left end) to 1 (its right end). Every label restates the
 * pattern's refresher (utils/grammarRefreshers.ts) or its own data (utils/grammarPatterns.ts), in ruby bracket syntax;
 * the Japanese is cut from their examples, never written here. Shared code: no React.
 */

/** A label beside a mark: Japanese (ruby bracket syntax), and a 1-3 word English meaning under it. */
export interface TimelineLabel {
  text: string;
  meaning?: string;
}

interface MarkBase {
  label?: TimelineLabel;
  /** The label's row: above the line or below it. Below when omitted. */
  side?: 'above' | 'below';
  /** The pattern's own part: indigo when its track is the pattern shown (or no pattern is). */
  key?: boolean;
}

/** An action or a state that lasts: a bar from `from` to `to`. Two lanes for two at once (lane 1 under lane 0). */
export interface TimelineSpan extends MarkBase {
  kind: 'span';
  from: number;
  to: number;
  lane?: 0 | 1;
}

/** A moment: a dot. `hollow`: an empty ring, something that has not happened. */
export interface TimelinePoint extends MarkBase {
  kind: 'point';
  at: number;
  hollow?: boolean;
}

/** The same thing again and again: `count` short ticks spread from `from` to `to`. */
export interface TimelineTicks extends MarkBase {
  kind: 'ticks';
  from: number;
  to: number;
  count: number;
}

export type TimelineMark = TimelineSpan | TimelinePoint | TimelineTicks;

/** One line of a diagram: the pattern it draws, an optional caption over it, and its marks. */
export interface TimelineTrack {
  patternId: string;
  caption?: string;
  marks: readonly TimelineMark[];
}

/** A time-line diagram: its lines (one under another, sharing `now` when there is one) and a one-line note. */
export interface Timeline {
  id: string;
  title: string;
  tracks: readonly TimelineTrack[];
  /** Where "now" is, on every line: a dashed upright line, labelled once over the first. */
  now?: number;
  note?: string;
}

/** The label over the "now" line. */
export const NOW_LABEL = 'now';

/**
 * The diagrams. Sources, by label: tokoro: the pattern's note (出かけるところ, 食べているところ, 帰ったところ) and its
 * refresher's points (about to, in the middle of, just did). order: the captions from mae-ni's and ato-de's refresher
 * points and te-kara's formation, the two actions from each pattern's note, the note from ato-de's refresher. nagara:
 * the pattern's example and its refresher points. te-iru: its refresher points. mou-mada: its formation, its refresher
 * points and a note (まだ寝ています).
 */
export const TIMELINES: readonly Timeline[] = [
  {
    id: 'tokoro',
    title: 'When',
    tracks: [
      {
        patternId: 'tokoro',
        marks: [
          { kind: 'span', from: 0.3, to: 0.7 },
          { kind: 'point', at: 0.2, key: true, side: 'above', label: { text: '出[で]かけるところ', meaning: 'About to' } },
          { kind: 'point', at: 0.5, key: true, side: 'below', label: { text: '食[た]べているところ', meaning: 'In the middle of' } },
          { kind: 'point', at: 0.8, key: true, side: 'above', label: { text: '帰[かえ]ったところ', meaning: 'Just did' } },
        ],
      },
    ],
  },
  {
    id: 'order',
    title: 'In order',
    tracks: [
      {
        patternId: 'mae-ni',
        caption: 'Dictionary form + 前[まえ]に',
        marks: [
          { kind: 'span', from: 0.04, to: 0.44, label: { text: '読[よ]んだ' } },
          { kind: 'span', from: 0.52, to: 0.92, key: true, label: { text: '寝[ね]る前[まえ]に' } },
        ],
      },
      {
        patternId: 'ato-de',
        caption: 'た-form + 後[あと]で',
        marks: [
          { kind: 'span', from: 0.04, to: 0.44, key: true, label: { text: '仕事[しごと]が終[お]わった後[あと]で' } },
          { kind: 'span', from: 0.52, to: 0.92, label: { text: '行[い]く' } },
        ],
      },
      {
        patternId: 'te-kara',
        caption: 'て-form + から',
        marks: [
          { kind: 'span', from: 0.04, to: 0.44, key: true, label: { text: '手[て]を洗[あら]ってから' } },
          { kind: 'span', from: 0.52, to: 0.92, label: { text: '食[た]べる' } },
        ],
      },
    ],
    note: 'てから stresses the order',
  },
  {
    id: 'nagara',
    title: 'Both at once',
    tracks: [
      {
        patternId: 'nagara',
        marks: [
          { kind: 'span', from: 0.1, to: 0.9, lane: 0, key: true, side: 'above', label: { text: '音楽[おんがく]を聞[き]きながら' } },
          { kind: 'span', from: 0.1, to: 0.9, lane: 1, side: 'below', label: { text: '勉強[べんきょう]します', meaning: 'Main action' } },
        ],
      },
    ],
    note: 'The same person does both',
  },
  {
    id: 'te-iru',
    title: 'Around now',
    now: 0.6,
    tracks: [
      {
        patternId: 'te-iru',
        marks: [{ kind: 'span', from: 0.3, to: 0.85, key: true, label: { text: '食[た]べている', meaning: 'In progress' } }],
      },
      {
        patternId: 'te-iru',
        marks: [
          { kind: 'point', at: 0.2, key: true },
          { kind: 'span', from: 0.2, to: 0.95, key: true, label: { text: '結婚[けっこん]している', meaning: 'A state after a change' } },
        ],
      },
      {
        patternId: 'te-iru',
        marks: [{ kind: 'ticks', from: 0.1, to: 0.92, count: 7, key: true, label: { text: '銀行[ぎんこう]で働[はたら]いている', meaning: 'Habit or job' } }],
      },
    ],
  },
  {
    id: 'mou-mada',
    title: 'By now',
    now: 0.6,
    tracks: [
      {
        patternId: 'mou-mada',
        marks: [{ kind: 'span', from: 0.12, to: 0.44, key: true, label: { text: 'もう + 〜ました', meaning: 'Already' } }],
      },
      {
        patternId: 'mou-mada',
        marks: [{ kind: 'point', at: 0.6, hollow: true, key: true, label: { text: 'まだ + 〜ていません', meaning: 'Not yet' } }],
      },
      {
        patternId: 'mou-mada',
        marks: [{ kind: 'span', from: 0.2, to: 0.95, key: true, label: { text: 'まだ寝[ね]ています', meaning: 'Still' } }],
      },
    ],
  },
];

/** The timeline diagrams (utils/grammarDiagrams.ts): which patterns each one draws, from its tracks. */
export const TIMELINE_DIAGRAMS: readonly DiagramEntry[] = TIMELINES.map((timeline) => ({
  kind: 'timeline',
  id: timeline.id,
  title: timeline.title,
  patternIds: [...new Set(timeline.tracks.map((track) => track.patternId))],
}));

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const TIMELINE_DIAGRAM_TEXTS: readonly DiagramText[] = TIMELINES.flatMap((timeline) => [
  ...timeline.tracks.flatMap((track, t) => [
    ...(track.caption ? [{ where: `timeline ${timeline.id} track[${t}].caption`, text: track.caption }] : []),
    ...track.marks.flatMap((mark, m) =>
      mark.label
        ? [
            { where: `timeline ${timeline.id} track[${t}] mark[${m}]`, text: mark.label.text },
            ...(mark.label.meaning ? [{ where: `timeline ${timeline.id} track[${t}] mark[${m}].meaning`, text: mark.label.meaning }] : []),
          ]
        : [],
    ),
  ]),
  ...(timeline.note ? [{ where: `timeline ${timeline.id}.note`, text: timeline.note }] : []),
]);

/** A time-line diagram by its id. */
export const timelineById = (id: string): Timeline | undefined => TIMELINES.find((timeline) => timeline.id === id);

/** Where a mark's label is centred: a span's or ticks' middle, a point's own place. */
export const markCentre = (mark: TimelineMark): number => (mark.kind === 'point' ? mark.at : (mark.from + mark.to) / 2);

/**
 * Whether a mark is drawn marked (indigo): it is its track's key part, and its track draws the pattern shown, or no
 * pattern is shown (a reference page).
 */
export const isMarked = (track: TimelineTrack, mark: TimelineMark, highlight?: string): boolean =>
  mark.key === true && (highlight === undefined || track.patternId === highlight);

/** Whether the diagram draws more than one pattern, so that the one shown is told apart (its caption, its labels). */
export const comparesPatterns = (timeline: Timeline): boolean => new Set(timeline.tracks.map((track) => track.patternId)).size > 1;

/** A label's room in its row, as shares of the row's width, and which way its text leans. */
export interface LabelSlot {
  left: number;
  width: number;
  align: 'left' | 'center' | 'right';
}

/** The least half-width a label is centred in; with less room on one side it leans into the other. */
const CENTRED_HALF = 0.15;

/**
 * The room of each label in a row, in the order given: never past the row's ends, never into a neighbour's half of the
 * gap between them, and at most `maxWidth` wide. A label is centred on its place when it has room on both sides
 * (`CENTRED_HALF` at least); squeezed by an end or a close neighbour, it takes the room on the other side and leans
 * towards its place (left-aligned at the left end), so it stays over its mark.
 */
export function labelSlots(centres: readonly number[], maxWidth = 0.8): LabelSlot[] {
  const order = centres.map((x, index) => ({ x, index })).sort((a, b) => a.x - b.x);
  const slots: LabelSlot[] = new Array<LabelSlot>(centres.length);
  order.forEach(({ x, index }, i) => {
    const previous = i > 0 ? order[i - 1].x : undefined;
    const next = i < order.length - 1 ? order[i + 1].x : undefined;
    const half = maxWidth / 2;
    const before = x - Math.max(0, x - half, previous === undefined ? 0 : (previous + x) / 2);
    const after = Math.min(1, x + half, next === undefined ? 1 : (x + next) / 2) - x;
    const even = Math.min(before, after);
    if (even >= CENTRED_HALF || Math.abs(before - after) < 0.01) {
      slots[index] = { left: x - even, width: 2 * even, align: 'center' };
    } else {
      slots[index] = { left: x - before, width: before + after, align: before < after ? 'left' : 'right' };
    }
  });
  return slots;
}

/** How a labelled mark sits in time, for the spoken summary. */
function where(timeline: Timeline, track: TimelineTrack, mark: TimelineMark, previous: TimelineMark | undefined): string[] {
  const now = timeline.now;
  if (now !== undefined) {
    if (mark.kind === 'point') return [mark.hollow ? 'not by now' : mark.at < now ? 'before now' : 'after now'];
    const span = mark.to <= now ? 'before now' : mark.from >= now ? 'after now' : 'through now';
    return mark.kind === 'ticks' ? ['again and again', span] : [span];
  }
  if (mark.kind === 'point') {
    const action = track.marks.find((m): m is TimelineSpan => m.kind === 'span' && !m.label);
    if (!action) return [];
    return [mark.at < action.from ? 'before the action' : mark.at > action.to ? 'after the action' : 'during the action'];
  }
  if (previous && previous.kind !== 'point') return [mark.from < previous.to ? 'at the same time' : 'then'];
  return [];
}

const sentenceStart = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * The whole diagram in words, for VoiceOver and a screen reader (the drawing is one element): each line's caption,
 * then its labelled marks from left to right, each with where it sits (before / through now, then, at the same time),
 * then the note.
 */
export function timelineSummary(timeline: Timeline): string {
  const lines = timeline.tracks.map((track) => {
    const labelled = track.marks.filter((mark) => mark.label).sort((a, b) => markCentre(a) - markCentre(b));
    const parts = labelled.map((mark, i) => {
      const label = mark.label as TimelineLabel;
      const said = where(timeline, track, mark, labelled[i - 1]);
      const then = said[0] === 'then';
      const words = [stripRuby(label.text), ...(label.meaning ? [sentenceStart(label.meaning)] : []), ...(then ? [] : said)];
      return `${then ? 'then ' : ''}${words.join(', ')}`;
    });
    return `${track.caption ? `${stripRuby(track.caption)}: ` : ''}${parts.join('; ')}`;
  });
  return [...lines, ...(timeline.note ? [timeline.note] : [])].join('. ');
}
