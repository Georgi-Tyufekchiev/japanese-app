import type { Rect } from '@/utils/reelsView';

import type { WordTap } from './LyricLine';
import type { PressableNode } from './Rail';

/** A node that does not answer in this time is taken to be where the tap was. */
const MEASURE_MS = 200;

/** Where a tapped word is on the screen. */
export const measureTap = (tap: WordTap): Promise<Rect> =>
  new Promise((resolve) => {
    const fallback: Rect = { x: tap.pageX - 24, y: tap.pageY - 24, width: 48, height: 48 };
    const node = tap.node;
    if (!node || typeof node.measureInWindow !== 'function') {
      resolve(fallback);
      return;
    }
    const timer = setTimeout(() => resolve(fallback), MEASURE_MS);
    node.measureInWindow((x, y, width, height) => {
      clearTimeout(timer);
      resolve(width > 0 || height > 0 ? { x, y, width, height } : fallback);
    });
  });

/** The middle of the rail's Words button, where a saved word flies to. */
export const measureWordsButton = (button: PressableNode | null, fallback: { x: number; y: number }): Promise<{ x: number; y: number }> =>
  new Promise((resolve) => {
    const node = button as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
    if (!node || typeof node.measureInWindow !== 'function') {
      resolve(fallback);
      return;
    }
    const timer = setTimeout(() => resolve(fallback), MEASURE_MS);
    node.measureInWindow((x, y, width, height) => {
      clearTimeout(timer);
      resolve(width > 0 ? { x: x + width / 2, y: y + height / 2 } : fallback);
    });
  });
