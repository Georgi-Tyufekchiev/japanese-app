import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { GiftIcon, giftHeight } from '@/components/journey/Gifts';
import { RubyNote } from '@/components/RubyNote';
import { Fonts, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { darumaEyes, type GiftInfo } from '@/utils/gifts';
import { roadById } from '@/utils/roads';

import { GIFT_RUBY, giftStory, stationRuby } from './ruby';

const COLUMNS = 3;
/** The box every souvenir is drawn in, so names line up across a row. */
const ART_HEIGHT = 68;

interface SouvenirGridProps {
  gifts: GiftInfo[];
  earned: readonly string[];
  /** The legs walked, for the daruma's second eye. */
  legs: number;
  /** The grid's width. */
  width: number;
}

/**
 * Souvenirs as a three-column gallery straight on the page: each drawing with its name under it; a tap opens its story.
 * One not brought home yet is an empty outline with only the station that brings it, so nothing is given away.
 */
export function SouvenirGrid({ gifts, earned, legs, width }: SouvenirGridProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState<GiftInfo | null>(null);
  // The sheet keeps its content while it slides away.
  const [shown, setShown] = useState<GiftInfo | null>(null);
  const tile = Math.floor((width - (COLUMNS - 1) * Spacing.ms) / COLUMNS);

  return (
    <>
      <View style={styles.grid}>
        {gifts.map((gift) => {
          const station = roadById(gift.road).stations[gift.station];
          if (!earned.includes(gift.gift)) {
            return (
              <View
                key={gift.gift}
                style={{ width: tile }}
                accessible
                accessibilityLabel={`A souvenir not yet brought home, from station ${gift.station}, ${station.romaji}`}
              >
                <View style={[styles.art, styles.locked, { borderColor: colors.border }]} />
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  Station {gift.station} · {station.romaji}
                </Text>
              </View>
            );
          }
          return (
            <Pressable
              key={gift.gift}
              onPress={() => {
                setShown(gift);
                setOpen(gift);
              }}
              style={({ pressed }) => [{ width: tile, opacity: pressed ? PRESSED_OPACITY : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={`${gift.name}, ${gift.english}`}
            >
              <View style={styles.art}>
                <GiftIcon gift={gift.gift} height={giftHeight(gift.gift, tile, ART_HEIGHT - Spacing.xs)} darumaEyes={darumaEyes(legs)} />
              </View>
              <RubyNote text={GIFT_RUBY[gift.gift]} style={[styles.name, { color: colors.text }]} />
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{gift.english}</Text>
            </Pressable>
          );
        })}
      </View>
      <BottomSheet visible={open !== null} title={shown?.english ?? ''} onClose={() => setOpen(null)}>
        {shown ? <SouvenirDetail gift={shown} legs={legs} /> : null}
      </BottomSheet>
    </>
  );
}

/** One souvenir's story: the drawing, its name, where it came from and where it is now. */
function SouvenirDetail({ gift, legs }: { gift: GiftInfo; legs: number }) {
  const { colors } = useTheme();
  const station = roadById(gift.road).stations[gift.station];
  return (
    <View style={styles.detail}>
      <View style={styles.detailArt}>
        <GiftIcon gift={gift.gift} height={giftHeight(gift.gift, 260, 120)} darumaEyes={darumaEyes(legs)} />
      </View>
      <RubyNote text={GIFT_RUBY[gift.gift]} style={[styles.detailName, { color: colors.text }]} />
      <RubyNote text={`From ${stationRuby(station)} (${station.romaji})`} style={[styles.from, { color: colors.textSecondary }]} />
      <RubyNote text={`${giftStory(gift)} Now ${gift.where}.`} style={[styles.story, { color: colors.text }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.ms,
    rowGap: Spacing.lg,
  },
  art: {
    height: ART_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: Spacing.sm,
  },
  locked: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 2,
  },
  name: {
    fontFamily: Fonts.kanji,
    fontSize: Type.body,
    lineHeight: 22,
    justifyContent: 'center',
    textAlign: 'center',
  },
  meta: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
  detail: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
  detailArt: {
    minHeight: 120,
    justifyContent: 'flex-end',
    marginBottom: Spacing.sm,
  },
  detailName: {
    fontFamily: Fonts.kanji,
    fontSize: Type.title,
    lineHeight: 34,
    justifyContent: 'center',
  },
  from: {
    ...TextStyles.rowDetail,
    justifyContent: 'center',
  },
  story: {
    ...TextStyles.body,
    alignSelf: 'stretch',
  },
});
