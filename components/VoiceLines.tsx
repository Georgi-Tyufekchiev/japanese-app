import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useReducedMotion } from '@/components/Motion';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { lineEnd, loudnessPath, voiceLinesLabel, voiceSpan, type Loudness } from '@/utils/voiceLines';

/**
 * Say it's two lines (docs/speaking.md 5.1, 5.3): the model's loudness in indigo above, the learner's in ink below,
 * on one time axis. The area has a fixed height and is there before anything is said, so nothing jumps. A line draws
 * left to right in the time its audio takes (each `drawn` bump draws it again); under Reduce Motion it appears at once.
 */

/** Each line's height; fixed whatever the text size (5.8). */
const LINE_HEIGHT = 40;
const STROKE = 2;

export interface VoiceLine {
  loudness: Loudness | null;
  drawn: number;
}

interface VoiceLinesProps {
  model: VoiceLine | null;
  mine: VoiceLine | null;
  /** The surface the lines sit on (the cover that reveals a line takes its colour). */
  background: string;
}

export function VoiceLines({ model, mine, background }: VoiceLinesProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const modelMs = model?.loudness?.durationMs ?? null;
  const mineMs = mine?.loudness?.durationMs ?? null;
  const span = voiceSpan(modelMs, mineMs);
  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));

  return (
    <View
      style={[styles.area, { borderColor: colors.border }]}
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={voiceLinesLabel(modelMs, mineMs)}
    >
      <Line line={model} color={colors.indigo} width={width} span={span} background={background} />
      <Line line={mine} color={colors.text} width={width} span={span} background={background} />
    </View>
  );
}

function Line({ line, color, width, span, background }: { line: VoiceLine | null; color: string; width: number; span: number; background: string }) {
  const reduced = useReducedMotion();
  const [cover] = useState(() => new Animated.Value(0));
  const loudness = line?.loudness ?? null;
  const end = loudness ? lineEnd(loudness.durationMs, span, width) : 0;
  const drawn = line?.drawn ?? 0;

  // A cover over the line slides right, uncovering it as the audio plays (transform only).
  useEffect(() => {
    if (!loudness || width === 0) return;
    if (reduced) {
      cover.setValue(width);
      return;
    }
    cover.setValue(0);
    const animation = Animated.timing(cover, {
      toValue: width,
      duration: Math.round((loudness.durationMs * width) / Math.max(1, end)),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drawn again on each play, not when the time axis rescales
  }, [drawn, loudness, width, reduced]);

  const path = loudness ? loudnessPath(loudness, { width, height: LINE_HEIGHT, spanMs: span, inset: STROKE }) : '';
  return (
    <View style={styles.line} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {path ? (
        <Svg width={width} height={LINE_HEIGHT}>
          <Path d={path} stroke={color} strokeWidth={STROKE} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        </Svg>
      ) : null}
      {path && !reduced ? (
        <Animated.View pointerEvents="none" style={[styles.cover, { width, backgroundColor: background, transform: [{ translateX: cover }] }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  line: {
    height: LINE_HEIGHT,
    overflow: 'hidden',
  },
  cover: {
    ...StyleSheet.absoluteFill,
  },
});
