import { ListTree } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import type { GrammarPoint } from '@/utils/reelsGrammar';

import { R, Tint } from './palette';
import { SHARED } from './shared';

/** Under a line: Breakdown, and the grammar that says most about it (amber: past the learner's lesson). */
export function GrammarChips({ points, onBreakdown, onGrammar }: { points: readonly GrammarPoint[]; onBreakdown: () => void; onGrammar: (id: string) => void }) {
  return (
    <View style={styles.row} pointerEvents="box-none">
      <Pressable onPress={onBreakdown} hitSlop={HIT} accessibilityRole="button" style={({ pressed }) => [styles.chip, pressed && SHARED.pressed]}>
        <ListTree size={IconSize.sm} color={R.text} strokeWidth={2} />
        <Text style={styles.label} maxFontSizeMultiplier={1.2}>
          Breakdown
        </Text>
      </Pressable>
      {points.map((point) => (
        <Pressable
          key={point.id}
          onPress={() => onGrammar(point.id)}
          hitSlop={HIT}
          accessibilityRole="button"
          accessibilityLabel={`Grammar: ${point.title}, ${point.meaning}${point.isNew ? ', new' : ''}`}
          style={({ pressed }) => [styles.chip, pressed && SHARED.pressed]}
        >
          <Text style={[styles.label, { color: point.isNew ? R.amberText : R.indigoText }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {point.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const HIT = { top: 6, bottom: 6 };

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    rowGap: Spacing.md,
    marginTop: Spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 32,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Tint.pillBorder,
    backgroundColor: Tint.chip,
  },
  label: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.text,
  },
});
