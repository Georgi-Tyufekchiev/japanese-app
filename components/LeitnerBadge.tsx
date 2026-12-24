import { StyleSheet, View } from 'react-native';

import { leitnerColor } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_RANGE, leitnerName, type LeitnerStatus } from '@/types/kanji';

export function leitnerLabel(status: LeitnerStatus): string {
  return status === null ? 'New' : `${leitnerName(status)}, likely remembered for ${LEITNER_RANGE[status]}`;
}

/**
 * A kanji's writing status as one quiet mark: a small dot in the status colour, nothing while New (most of the grid).
 * Whatever holds it says the status in its own accessibility label (`leitnerLabel`).
 */
export function LeitnerBadge({ status }: { status: LeitnerStatus }) {
  const { isDark } = useTheme();
  if (status === null) return null;
  return <View style={[styles.dot, { backgroundColor: leitnerColor(status, isDark) }]} />;
}

const styles = StyleSheet.create({
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
