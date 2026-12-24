import { Check } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, MaxScale, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { KanjiSummary } from '@/types/kanji';
import { shownReadings, spokenReading } from '@/utils/kanjiReadings';

import { LeitnerBadge, leitnerLabel } from './LeitnerBadge';

/** The least a tile is high; it grows with a long meaning or large text. */
export const KANJI_CARD_HEIGHT = 112;
export const KANJI_GRID_COLUMNS = 3;

/** Above this Dynamic Type scale three tiles are too narrow for their words. */
const LARGE_TEXT = 1.3;
/** The least width of a tile on a wide screen (iPad). */
const WIDE_TILE = 140;

/** How many columns the kanji grid has here: 3, 2 at large text, more on a wide screen. */
export function useKanjiGridColumns(): number {
  const { width, fontScale } = useWindowDimensions();
  if (fontScale > LARGE_TEXT) return 2;
  return width >= 700 ? Math.min(6, Math.floor(width / WIDE_TILE)) : KANJI_GRID_COLUMNS;
}

interface KanjiGridCardProps {
  kanji: KanjiSummary;
  onPress: (kanji: KanjiSummary) => void;
  onLongPress?: (kanji: KanjiSummary) => void;
  /** In multi-select mode: whether this card is selected (undefined outside select mode). */
  selected?: boolean;
  /** The grid's column count (`useKanjiGridColumns`), to size the cell. */
  columns?: number;
}

/**
 * A grid tile: the glyph, its first meaning and one reading (on, else kun, as said), with a dot in the writing status's
 * colour once it is started. No frame. Squishes a little when pressed.
 */
export const KanjiGridCard = memo(function KanjiGridCard({
  kanji,
  onPress,
  onLongPress,
  selected,
  columns = KANJI_GRID_COLUMNS,
}: KanjiGridCardProps) {
  const { colors } = useTheme();
  const meaning = kanji.meanings[0] ?? '';
  const { on, kun } = shownReadings(kanji);
  const spoken = [on, kun].flatMap((r) => (r ? [spokenReading(r)] : []));

  return (
    <View style={[styles.cell, { width: `${100 / columns}%` }]}>
      <SquishPressable
        onPress={() => onPress(kanji)}
        onLongPress={onLongPress ? () => onLongPress(kanji) : undefined}
        accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
        accessibilityState={selected === undefined ? undefined : { checked: selected }}
        accessibilityLabel={`${kanji.literal}, ${meaning}, ${spoken.join(' · ')}, ${leitnerLabel(kanji.leitnerBox)}`}
        style={[styles.card, { backgroundColor: selected ? colors.indigoSoft : colors.surface }]}
      >
        {/* A ring drawn over the card, so selecting it does not nudge the glyph. */}
        {selected ? <View pointerEvents="none" style={[styles.selectedRing, { borderColor: colors.indigo }]} /> : null}
        {selected !== undefined ? (
          <View
            style={[
              styles.check,
              { borderColor: selected ? colors.indigo : colors.textSecondary },
              selected && { backgroundColor: colors.indigo },
            ]}
          >
            {selected ? <Check color={colors.onSolid} size={12} strokeWidth={3} /> : null}
          </View>
        ) : null}
        <View style={styles.badge}>
          <LeitnerBadge status={kanji.leitnerBox} />
        </View>
        <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
          {kanji.literal}
        </Text>
        <Text style={[styles.meaning, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>
          {meaning}
        </Text>
        <Text style={[styles.reading, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
          {spoken[0] ?? ''}
        </Text>
      </SquishPressable>
    </View>
  );
});

const styles = StyleSheet.create({
  // A fixed fraction, so an incomplete last row keeps the same tile width.
  cell: {
    padding: Spacing.xs,
  },
  // Fills its cell, so the tiles of a row stay level when one has a longer meaning.
  card: {
    flexGrow: 1,
    minHeight: KANJI_CARD_HEIGHT,
    borderRadius: Radius.sm,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  selectedRing: {
    ...StyleSheet.absoluteFill,
    borderWidth: 2,
    borderRadius: Radius.sm,
  },
  check: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
    lineHeight: 56,
  },
  meaning: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    textAlign: 'center',
    marginTop: 2,
  },
});
