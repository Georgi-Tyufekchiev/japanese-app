import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';

import { RubyText } from '@/components/RubyText';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { placeRows, type PlaceMark } from '@/utils/diagrams/places';
import { stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

import type { DiagramProps } from './types';

/** The width of the particle column, as Giving & receiving's verb column. */
const PARTICLE_WIDTH = 84;
const PARTICLE_WIDTH_COMPACT = 72;
const MARK_WIDTH = 56;
const MARK_WIDTH_COMPACT = 44;
const MARK_HEIGHT = 24;

/** How the particle sits against its place: a dot, an area, an arrow to the dot, an arrow, a line with two ends. */
function Mark({ mark, color, soft, width }: { mark: PlaceMark; color: string; soft: string; width: number }) {
  const mid = MARK_HEIGHT / 2;
  const end = width - 6;
  return (
    <Svg width={width} height={MARK_HEIGHT} viewBox={`0 0 ${width} ${MARK_HEIGHT}`}>
      {mark === 'dot' ? <Circle cx={width / 2} cy={mid} r={5} fill={color} /> : null}
      {mark === 'area' ? (
        <Rect x={4} y={3} width={width - 8} height={MARK_HEIGHT - 6} rx={6} fill={soft} stroke={color} strokeWidth={1.5} />
      ) : null}
      {mark === 'arrive' ? (
        <>
          <Line x1={4} y1={mid} x2={end - 9} y2={mid} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
          <Polyline points={`${end - 15},${mid - 5} ${end - 9},${mid} ${end - 15},${mid + 5}`} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={end - 1} cy={mid} r={5} fill={color} />
        </>
      ) : null}
      {mark === 'towards' ? (
        <>
          <Line x1={4} y1={mid} x2={end} y2={mid} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
          <Polyline points={`${end - 6},${mid - 5} ${end},${mid} ${end - 6},${mid + 5}`} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {mark === 'line' ? (
        <>
          <Line x1={8} y1={mid} x2={width - 8} y2={mid} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
          <Circle cx={7} cy={mid} r={4} fill={color} />
          <Circle cx={width - 7} cy={mid} r={4} fill={color} />
        </>
      ) : null}
    </Svg>
  );
}

/**
 * The places diagram (utils/diagrams/places.ts) on the phone: each particle of place and motion, its mark and a place
 * with it, one row each. `highlight` marks its pattern's rows in indigo and quiets the rest; with none (the Particles
 * page) every mark is indigo. A tap says the particle as it is read.
 */
export function PlacesDiagram({ id, highlight, compact }: DiagramProps) {
  const { colors } = useTheme();
  const rows = placeRows(id);
  const markWidth = compact ? MARK_WIDTH_COMPACT : MARK_WIDTH;
  return (
    <View style={compact ? styles.listCompact : styles.list}>
      {rows.map((row) => {
        const marked = highlight !== undefined && row.patternId === highlight;
        const quiet = highlight !== undefined && !marked;
        return (
          <Pressable
            key={row.label}
            onPress={() => {
              void Haptics.selectionAsync();
              void speakJapanese(row.spoken);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${row.particle}, ${row.label}: ${stripRuby(row.phrase)}`}
            style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <View style={{ width: compact ? PARTICLE_WIDTH_COMPACT : PARTICLE_WIDTH }}>
              <Text style={[compact ? styles.particleCompact : styles.particle, { color: marked ? colors.indigoText : colors.text }]}>{row.particle}</Text>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{row.label}</Text>
            </View>
            <Mark mark={row.mark} color={quiet ? colors.textSecondary : colors.indigo} soft={quiet ? colors.surface : colors.indigoSoft} width={markWidth} />
            <View
              style={[
                styles.chip,
                marked
                  ? { backgroundColor: colors.indigoSoft }
                  : { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
              ]}
            >
              <RubyText text={row.phrase} fontSize={compact ? Type.sm : Type.md} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.xs,
  },
  listCompact: {
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  particle: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  particleCompact: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  chip: {
    flex: 1,
    alignItems: 'flex-start',
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
});
