import { Animated, StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';

/** The bar's height; a tick is taller so it shows over the fill too. */
export const TRACK_HEIGHT = 8;
const TICK_HEIGHT = 16;
const TICK_WIDTH = 2;

interface RateTrackProps {
  /** 0-1: how much of the track is filled. */
  value: number;
  /** 0-1: a thin tick at this share (what the schedule expected). */
  mark?: number;
  /** 0 → 1 as the bar grows in (`useGrow`). */
  grow: Animated.Value;
}

/**
 * A horizontal share remembered on a recessive track: the fill in mint, the app's colour for what is known, growing by
 * `scaleX`. The optional tick sits at its own share. The number beside it is the text of it.
 */
export function RateTrack({ value, mark, grow }: RateTrackProps) {
  const { colors } = useTheme();
  const clamp = (n: number) => `${Math.round(Math.min(1, Math.max(0, n)) * 100)}%` as const;
  return (
    <View style={styles.box}>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <Animated.View
          style={[styles.fill, { backgroundColor: colors.sageFill, width: clamp(value), transform: [{ scaleX: grow }] }]}
        />
      </View>
      {mark !== undefined && (
        <View style={styles.tickLane} pointerEvents="none">
          <View style={[styles.tick, { backgroundColor: colors.text, left: clamp(mark) }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    height: TICK_HEIGHT,
    justifyContent: 'center',
  },
  track: {
    height: TRACK_HEIGHT,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    transformOrigin: 'left',
  },
  tickLane: {
    ...StyleSheet.absoluteFill,
  },
  tick: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: TICK_WIDTH,
    marginLeft: -TICK_WIDTH / 2,
  },
});
