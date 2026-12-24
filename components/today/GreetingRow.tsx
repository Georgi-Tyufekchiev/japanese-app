import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { GiftIcon } from '@/components/journey/Gifts';
import { TamaWithYuki } from '@/components/journey/TamaWithYuki';
import { Fonts, MaxScale, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { JourneyData } from '@/services/db';
import { darumaEyes, giftsFor } from '@/utils/gifts';
import { catState, legsWalked, tamaLine, tamaPose } from '@/utils/journey';

/** Tama's scene beside the greeting; narrower on the smallest phones so the greeting stays on one line. */
const SCENE_WIDTH = 140;
const SCENE_WIDTH_NARROW = 104;

/**
 * The greeting with Tama's basket beside it (the way into the journey, or to a postcard Tama is waiting with), then
 * what Tama is up to in one line, with the gifts that live on Today small at its end (docs/journey.md).
 */
export function GreetingRow({ greeting, subtitle, journey }: { greeting: string; subtitle: string; journey: JourneyData | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const state = journey ? catState(journey.journey) : null;
  const line = journey && state ? tamaLine(state, journey.journey.leftToday) : null;
  const legs = journey ? legsWalked(journey.journey.studyDaysBefore) : 0;
  const gifts = journey ? giftsFor(legs) : [];
  const onToday = (['daruma', 'sensu', 'furin'] as const).filter((gift) => gifts.includes(gift));
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text style={[styles.hello, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {greeting}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
        {journey && state ? (
          <Pressable
            onPress={() =>
              // Back from a trip: straight to the postcard; otherwise Tama's journey.
              state.kind === 'back'
                ? router.push({
                    pathname: '/journey/postcard/[station]',
                    params: { station: String(state.place.station.index), road: state.place.road.id, from: 'today' },
                  })
                : router.push('/journey')
            }
            accessibilityRole="button"
            accessibilityLabel={`${line} ${state.kind === 'back' ? 'See the postcard' : "Open Tama's journey"}`}
            style={({ pressed }) => [styles.scene, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <TamaWithYuki pose={tamaPose(state)} yuki={gifts.includes('yuki')} width={width < 360 ? SCENE_WIDTH_NARROW : SCENE_WIDTH} />
          </Pressable>
        ) : null}
      </View>
      {line ? (
        <View style={styles.statusRow}>
          {/* Read aloud as part of Tama's button above. */}
          <Text style={[styles.status, { color: colors.textSecondary }]} accessibilityElementsHidden importantForAccessibility="no">
            {line}
          </Text>
          {onToday.map((gift) => (
            <GiftIcon
              key={gift}
              gift={gift}
              height={gift === 'furin' ? 40 : 24}
              darumaEyes={gift === 'daruma' ? darumaEyes(legs) : undefined}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  hello: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    lineHeight: 40,
  },
  subtitle: {
    ...TextStyles.rowDetail,
  },
  scene: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'flex-end',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  status: {
    ...TextStyles.meta,
    flex: 1,
  },
});
