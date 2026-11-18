import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

const VIEWBOX = 109;
const HALF = VIEWBOX / 2;

interface StrokeOrderStripProps {
  strokePaths: string[];
  /** Start point of each stroke, marked on the stroke being added. */
  strokeStarts: ([number, number] | null)[];
  /** Side of each box, in points. */
  box: number;
}

/**
 * Printed-sheet stroke order: one small box per stroke, each showing the strokes so far with the newest
 * in indigo and a dot where it starts. Scrolls sideways for long kanji.
 */
export function StrokeOrderStrip({ strokePaths, strokeStarts, box }: StrokeOrderStripProps) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroller}
      contentContainerStyle={styles.strip}
    >
      {strokePaths.map((_, step) => {
        const start = strokeStarts[step];
        return (
          <View key={step} style={styles.step} accessible accessibilityLabel={`Stroke ${step + 1}`}>
            <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Svg width={box} height={box} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
                <Line x1={HALF} y1={0} x2={HALF} y2={VIEWBOX} stroke={colors.gridLine} strokeWidth={1} strokeDasharray="4 4" />
                <Line x1={0} y1={HALF} x2={VIEWBOX} y2={HALF} stroke={colors.gridLine} strokeWidth={1} strokeDasharray="4 4" />
                {strokePaths.slice(0, step + 1).map((d, index) => (
                  <Path
                    key={index}
                    d={d}
                    stroke={index === step ? colors.indigo : colors.textSecondary}
                    strokeWidth={index === step ? 6 : 5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ))}
                {start ? <Circle cx={start[0]} cy={start[1]} r={7} fill={colors.vermilion} /> : null}
              </Svg>
            </View>
            <Text style={[styles.number, { color: colors.textSecondary }]}>{step + 1}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Only as tall as the boxes: a horizontal scroll view would otherwise take the page's spare height.
  scroller: {
    flexGrow: 0,
  },
  strip: {
    gap: Spacing.xs + 2,
  },
  step: {
    alignItems: 'center',
    gap: 2,
  },
  box: {
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  number: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '500',
  },
});
