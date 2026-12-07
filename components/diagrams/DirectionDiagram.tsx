import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';

import { RubyText } from '@/components/RubyText';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { directionDrawing, type DirectionArrow, type DirectionGroup } from '@/utils/diagrams/direction';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

import type { DiagramProps } from './types';

/** The arrow's head, drawn as the Giving & receiving page's: a plain chevron at the end of a 1.5 line. */
const HEAD_WIDTH = 8;
const ARROW_HEIGHT = 16;
/** The mark's least width, so the two rows' marks (Speaker, Now) line up at the usual text size. */
const MARK_WIDTH = 72;
const MARK_WIDTH_COMPACT = 60;

/** A plain arrow pointing right across its whole width (towards the mark, or away from it). */
function Arrow({ color }: { color: string }) {
  return (
    <View style={styles.arrow}>
      <View style={[styles.shaft, { backgroundColor: color }]} />
      <Svg width={HEAD_WIDTH} height={ARROW_HEIGHT} viewBox={`0 0 ${HEAD_WIDTH} ${ARROW_HEIGHT}`}>
        <Line x1={0} y1={8} x2={HEAD_WIDTH - 1} y2={8} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
        <Polyline points={`1,3 ${HEAD_WIDTH - 1},8 1,13`} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/** One use: its arrow (indigo when it is the marked pattern's), its example word and the use; a tap says the word. */
function ArrowItem({ arrow, marked, compact }: { arrow: DirectionArrow; marked: boolean; compact?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        void speakJapanese(rubyPlainText(parseRubyText(arrow.word)));
      }}
      accessibilityRole="button"
      accessibilityLabel={`${stripRuby(arrow.word)}, ${arrow.label}`}
      style={({ pressed }) => [styles.item, compact && styles.itemCompact, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Arrow color={marked ? colors.indigo : colors.textSecondary} />
      <RubyText text={arrow.word} fontSize={Type.md} />
      <Text style={[styles.label, { color: colors.textSecondary }]}>{arrow.label}</Text>
    </Pressable>
  );
}

/** A row of meaning: the arrows that come in, the mark (indigo, like "my side"), the arrows that go out. */
function Group({ group, highlight, compact }: { group: DirectionGroup; highlight?: string; compact?: boolean }) {
  const { colors } = useTheme();
  const side = (toMark: boolean) => (
    <View style={styles.side}>
      {group.arrows
        .filter((arrow) => arrow.toMark === toMark)
        .map((arrow) => (
          <ArrowItem key={arrow.word} arrow={arrow} marked={highlight === undefined || arrow.patternId === highlight} compact={compact} />
        ))}
    </View>
  );
  return (
    <View style={styles.group}>
      <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{group.label}</Text>
      <View style={styles.row}>
        {side(true)}
        <View style={[styles.mark, { backgroundColor: colors.indigoSoft, minWidth: compact ? MARK_WIDTH_COMPACT : MARK_WIDTH }]}>
          <Text style={[styles.markText, { color: colors.indigoText }]}>{group.mark}</Text>
        </View>
        {side(false)}
      </View>
    </View>
  );
}

/**
 * てくる and ていく (utils/diagrams/direction.ts): in each row of meaning, the てくる arrows come in to the mark (the
 * speaker, now) and the ていく arrows go out of it. `highlight`'s arrows are indigo, the other pattern's neutral.
 */
export function DirectionDiagram({ id, highlight, compact }: DiagramProps) {
  const drawing = directionDrawing(id);
  if (!drawing) return null;
  return (
    <View style={[styles.diagram, compact && styles.diagramCompact]}>
      {drawing.groups.map((group) => (
        <Group key={group.label} group={group} highlight={highlight} compact={compact} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  diagram: {
    gap: Spacing.md,
  },
  diagramCompact: {
    gap: Spacing.sm,
  },
  group: {
    gap: Spacing.xs,
  },
  groupLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  side: {
    flex: 1,
    gap: Spacing.xs,
  },
  item: {
    alignItems: 'center',
    minHeight: 44,
    paddingBottom: Spacing.xs,
  },
  itemCompact: {
    paddingBottom: 0,
  },
  arrow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    height: ARROW_HEIGHT,
  },
  shaft: {
    flex: 1,
    height: 1.5,
    borderRadius: 1,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    textAlign: 'center',
  },
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  markText: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
