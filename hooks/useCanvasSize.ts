import { useCallback, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';

/** Height of the writing board's controls (toolbar, replay controls) plus screen margins, for the estimate. */
const BOARD_CHROME_HEIGHT = 140;
const MAX_CANVAS = 560;
/** The canvas never gets smaller than this, whatever the text size. */
export const MIN_CANVAS = 200;

function clampCanvas(width: number, available: number): number {
  return Math.floor(Math.max(MIN_CANVAS, Math.min(width - Spacing.md * 2, available, MAX_CANVAS)));
}

/**
 * Largest square canvas that fits the screen around the board's controls and `otherChrome` points: a fixed
 * estimate, which does not follow the text size. Screens that can measure their parts use `useCanvasFit`.
 */
export function useCanvasSize(otherChrome: number): number {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return clampCanvas(width, height - insets.top - insets.bottom - BOARD_CHROME_HEIGHT - otherChrome);
}

interface Measured {
  /** The latest height reported. */
  last: number;
  /** The tallest height reported during the current step. */
  max: number;
  step: string;
}

export interface CanvasFitOptions {
  /** Parts of the screen around the canvas that report their heights (`measure` / `report`). */
  parts: readonly string[];
  /** The fixed height between and around the parts (gaps, padding beyond the safe area). */
  spacing: number;
  /** The old fixed allowance for everything but the board, used until every part has been measured. */
  estimate: number;
  /**
   * The current step (e.g. the kanji's index). Within a step the canvas only ever shrinks, so a line that
   * appears after Reveal never makes it jump back and forth; a new step starts from the parts' latest heights.
   */
  step?: string | number;
}

export interface CanvasFit {
  size: number;
  /** An `onLayout` handler that reports a part's height. */
  measure: (part: string) => (event: LayoutChangeEvent) => void;
  /** Report a part's height directly (e.g. the writing board's own controls, or a scroll view's content). */
  report: (part: string, height: number) => void;
}

/**
 * The canvas size from the measured heights of the parts around it (header, prompt, footer, the board's
 * controls), so it follows Dynamic Type: larger text leaves a smaller canvas, never below `MIN_CANVAS`. The
 * measured parts must not depend on the canvas size (they span the screen's width), so there is no layout
 * loop. Until every part has reported, the old estimate is used, so the first frame looks as before. When even the
 * floor does not fit, the screen lets its prompt scroll (a ScrollView that may shrink), reporting the prompt's
 * content height rather than its frame so the shrinking never feeds back.
 */
export function useCanvasFit({
  parts,
  spacing,
  estimate,
  step = 0,
}: CanvasFitOptions): CanvasFit {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // A rotation or a text size change starts afresh, like a new step.
  const stepKey = `${step}|${width}x${height}|${fontScale}`;
  const [measured, setMeasured] = useState<Record<string, Measured>>({});

  const report = useCallback(
    (part: string, reported: number) => {
      const value = Math.ceil(reported);
      setMeasured((previous) => {
        const old = previous[part];
        const max = old && old.step === stepKey ? Math.max(old.max, value) : value;
        if (old && old.step === stepKey && old.last === value && old.max === max) return previous;
        return { ...previous, [part]: { last: value, max, step: stepKey } };
      });
    },
    [stepKey],
  );
  const measure = useCallback(
    (part: string) => (event: LayoutChangeEvent) => report(part, event.nativeEvent.layout.height),
    [report],
  );

  const screen = height - insets.top - insets.bottom;
  const heightOf = (part: string) => {
    const entry = measured[part];
    if (!entry) return null;
    return entry.step === stepKey ? entry.max : entry.last;
  };
  const heights = parts.map(heightOf);
  if (heights.some((h) => h === null)) {
    return { size: clampCanvas(width, screen - BOARD_CHROME_HEIGHT - estimate), measure, report };
  }
  const chrome = spacing + heights.reduce<number>((sum, h) => sum + (h ?? 0), 0);
  return { size: clampCanvas(width, screen - chrome), measure, report };
}
