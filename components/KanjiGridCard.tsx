import { Bookmark, Check } from 'lucide-react-native';
import { memo, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, jlptColor, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { KanjiSummary } from '@/types/kanji';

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

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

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
  const reading = [kanji.onyomi[0], kanji.kunyomi[0]].filter(Boolean).join(' · ');
  const [scale] = useState(() => new Animated.Value(1));
  const springTo = (toValue: number) =>
    Animated.spring(scale, { toValue, friction: 5, tension: 300, useNativeDriver: true }).start();

  return (
    <View style={styles.cell}>
      <AnimatedPressable
        onPress={() => onPress(kanji)}
        onPressIn={() => springTo(0.94)}
        onPressOut={() => springTo(1)}
        onLongPress={onLongPress ? () => onLongPress(kanji) : undefined}
        accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
        accessibilityState={selected === undefined ? undefined : { checked: selected }}
        accessibilityLabel={`${kanji.literal}, ${meaning}, ${reading}, ${leitnerLabel(kanji.leitnerBox)}${inList ? ', in a list' : ''}`}
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border, transform: [{ scale }] },
          selected && [styles.selected, { borderColor: colors.indigo }],
        ]}
      >
        {kanji.jlpt ? <View style={[styles.strip, { backgroundColor: jlptColor(kanji.jlpt, isDark) }]} /> : null}
        {selected !== undefined ? (
          <View
            style={[
              styles.check,
              { borderColor: selected ? colors.indigo : colors.textSecondary },
              selected && { backgroundColor: colors.indigo },
            ]}
          >
            {selected ? <Check color="#FFFFFF" size={12} strokeWidth={3} /> : null}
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
        <Text style={[styles.literal, { color: colors.text }]}>{kanji.literal}</Text>
        <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={1}>
          {meaning}
        </Text>
        <Text style={[styles.reading, { color: colors.textSecondary }]} numberOfLines={1}>
          {reading}
        </Text>
      </AnimatedPressable>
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
    borderRadius: 12,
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
  selected: {
    borderWidth: 2,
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
    fontSize: 13,
    fontWeight: '500',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: 11,
    marginTop: 2,
  },
});
