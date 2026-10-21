import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';

/** Height of the writing board's controls (toolbar, replay controls) plus screen margins. */
const BOARD_CHROME_HEIGHT = 140;
const MAX_CANVAS = 560;

/** Largest square canvas that fits the screen around the board's controls and `otherChrome` points. */
export function useCanvasSize(otherChrome: number): number {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const available = height - insets.top - insets.bottom - BOARD_CHROME_HEIGHT - otherChrome;
  return Math.max(200, Math.min(width - Spacing.md * 2, available, MAX_CANVAS));
}
