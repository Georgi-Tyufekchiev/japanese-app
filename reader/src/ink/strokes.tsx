import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { polylineLength } from '@/utils/ink';
import { samplePath } from '@/utils/strokeLabels';
import { strokeFractions, timelineDurationMs } from '@/utils/strokeTimeline';

/**
 * The stroke-order replay and reference layers, as KanjiApp's StrokePlayer (components/canvas/StrokePlayer.tsx),
 * in SVG for the DOM. The timing is shared (utils/strokeTimeline.ts).
 */

export const PLAYBACK_SPEEDS = [0.5, 1, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export interface StrokePlayer {
  /** 0-1 per stroke; null until started. */
  fractions: number[] | null;
  playing: boolean;
  speed: PlaybackSpeed;
  /** Starts from the beginning when finished or never started, else pauses / resumes. */
  toggle: () => void;
  /** Clears the replay from the canvas. */
  stop: () => void;
  cycleSpeed: () => void;
}

export function useStrokePlayer(strokePaths: string[], { autoPlay = false } = {}): StrokePlayer {
  const lengths = useMemo(() => strokePaths.map((d) => polylineLength(samplePath(d))), [strokePaths]);
  const total = useMemo(() => timelineDurationMs(lengths), [lengths]);
  const [elapsed, setElapsed] = useState<number | null>(autoPlay ? 0 : null);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsedRef.current = Math.min(total, elapsedRef.current + (now - last) * speed);
      last = now;
      setElapsed(elapsedRef.current);
      if (elapsedRef.current >= total) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, total]);

  const toggle = useCallback(() => {
    if (playing) return setPlaying(false);
    if (elapsed === null || elapsedRef.current >= total) {
      elapsedRef.current = 0;
      setElapsed(0);
    }
    setPlaying(true);
  }, [playing, elapsed, total]);

  const stop = useCallback(() => {
    setPlaying(false);
    elapsedRef.current = 0;
    setElapsed(null);
  }, []);

  const cycleSpeed = useCallback(
    () => setSpeed((s) => PLAYBACK_SPEEDS[(PLAYBACK_SPEEDS.indexOf(s) + 1) % PLAYBACK_SPEEDS.length]),
    [],
  );

  return { fractions: elapsed === null ? null : strokeFractions(lengths, elapsed), playing, speed, toggle, stop, cycleSpeed };
}

/** Each stroke drawn up to its fraction, by sliding a dash along the path. */
export function StrokeAnimationLayer({ strokePaths, fractions }: { strokePaths: string[]; fractions: number[] }) {
  // Sampled lengths slightly underestimate curves; the margin keeps the dash from ending early.
  const lengths = useMemo(() => strokePaths.map((d) => polylineLength(samplePath(d)) * 1.05 + 1), [strokePaths]);
  return (
    <g className="stroke-replay">
      {strokePaths.map((d, index) => {
        const fraction = fractions[index] ?? 0;
        if (fraction <= 0) return null;
        const length = lengths[index];
        return (
          <path
            key={index}
            d={d}
            strokeDasharray={fraction >= 1 ? undefined : `${length} ${length}`}
            strokeDashoffset={fraction >= 1 ? undefined : length * (1 - fraction)}
          />
        );
      })}
    </g>
  );
}

/** The kanji's strokes in one colour: the outline to trace, or the reference over the drawing after Reveal. */
export function ReferenceLayer({ strokePaths, className }: { strokePaths: string[]; className: string }) {
  return (
    <g className={className}>
      {strokePaths.map((d, index) => (
        <path key={index} d={d} />
      ))}
    </g>
  );
}

/** A reference stroke to look at again, with a dot where it starts. */
export function FlaggedStroke({ d }: { d: string }) {
  const start = samplePath(d)[0];
  return (
    <g className="flagged-stroke">
      <path d={d} />
      {start && <circle cx={start[0]} cy={start[1]} r={3.6} />}
    </g>
  );
}
