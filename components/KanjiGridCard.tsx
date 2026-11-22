import { Bookmark, Check } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, jlptColor, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { KanjiSummary } from '@/types/kanji';
import { shownReadings } from '@/utils/kanjiReadings';

import { LeitnerBadge, leitnerLabel } from './LeitnerBadge';

export const KANJI_CARD_HEIGHT = 132;
export const KANJI_GRID_COLUMNS = 3;

interface KanjiGridCardProps {
  kanji: KanjiSummary;
  onPress: (kanji: KanjiSummary) => void;
  onLongPress?: (kanji: KanjiSummary) => void;
  /** In multi-select mode: whether this card is selected (undefined outside select mode). */
  selected?: boolean;
  /** Whether the kanji is in at least one list (a bookmark in the bottom corner). */
  inList?: boolean;
}

/**
 * Fixed-height grid cell: literal, primary meaning, primary on'yomi / kun'yomi and writing status, with
 * a strip in its JLPT level's colour. Squishes a little when pressed.
 */
export const KanjiGridCard = memo(function KanjiGridCard({
  kanji,
  onPress,
  onLongPress,
  selected,
  inList,
}: KanjiGridCardProps) {
  const { colors, isDark } = useTheme();
  const meaning = kanji.meanings[0] ?? '';
  const { on, kun } = shownReadings(kanji);
  const reading = [on, kun].filter(Boolean).join(' · ');

  return (
    <View style={styles.cell}>
      <SquishPressable
        onPress={() => onPress(kanji)}
        onLongPress={onLongPress ? () => onLongPress(kanji) : undefined}
        accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
        accessibilityState={selected === undefined ? undefined : { checked: selected }}
        accessibilityLabel={`${kanji.literal}, ${meaning}, ${reading}, ${leitnerLabel(kanji.leitnerBox)}${inList ? ', in a list' : ''}`}
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {/* A ring drawn over the card, so selecting it does not thicken its border and nudge the glyph. */}
        {selected ? <View pointerEvents="none" style={[styles.selectedRing, { borderColor: colors.indigo }]} /> : null}
        {kanji.jlpt ? <View style={[styles.strip, { backgroundColor: jlptColor(kanji.jlpt, isDark) }]} /> : null}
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
        {inList ? (
          <View style={styles.listMark}>
            <Bookmark color={colors.indigo} fill={colors.indigo} size={12} />
          </View>
        ) : null}
        <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
          {kanji.literal}
        </Text>
        <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
          {meaning}
        </Text>
        <Text
          style={[styles.reading, { color: colors.textSecondary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={MaxScale.label}
        >
          {reading}
        </Text>
      </SquishPressable>
    </View>
  );
});

const styles = StyleSheet.create({
  // Fixed fraction so an incomplete last row keeps the same card width.
  cell: {
    width: `${100 / KANJI_GRID_COLUMNS}%`,
    padding: Spacing.xs,
  },
  card: {
    height: KANJI_CARD_HEIGHT,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    overflow: 'hidden',
  },
  strip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  selectedRing: {
    ...StyleSheet.absoluteFill,
    borderWidth: 2,
    borderRadius: Radius.md,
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
    top: 6,
    right: 6,
  },
  listMark: {
    position: 'absolute',
    bottom: 6,
    right: 6,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: 44,
    lineHeight: 56,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '500',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    marginTop: 2,
  },
});
