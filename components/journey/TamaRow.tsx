import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { JourneyData } from '@/services/db';
import { catState, tamaLine, tamaPose } from '@/utils/journey';

import { TamaBasket } from './Tama';

/** Tama at the bottom of the Today card (docs/journey.md): the basket, one line, and a way into the journey. */
export function TamaRow({ journey }: { journey: JourneyData }) {
  const router = useRouter();
  const { colors } = useTheme();
  const state = catState(journey.journey);
  const line = tamaLine(state, journey.journey.leftToday);
  return (
    <Pressable
      onPress={() =>
        // Back from a trip: straight to the postcard; otherwise Tama's journey.
        state.kind === 'back'
          ? router.push({
              pathname: '/journey/postcard/[station]',
              // `from: today` gives the postcard a way on into the journey.
              params: { station: String(state.place.station.index), road: state.place.road.id, from: 'today' },
            })
          : router.push('/journey')
      }
      style={({ pressed }) => [styles.row, { borderTopColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${line} ${state.kind === 'back' ? 'See the postcard' : "Open Tama's journey"}`}
    >
      <TamaBasket pose={tamaPose(state)} width={68} compact />
      <Text style={[styles.line, { color: colors.textSecondary }]}>{line}</Text>
      <ChevronRight color={colors.indigo} size={IconSize.md} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.sm,
    minHeight: 52,
  },
  line: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 20,
  },
});
