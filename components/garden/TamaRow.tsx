import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { GardenData } from '@/services/db';
import { catState, tamaLine, tamaPose } from '@/utils/journey';

import { TamaBasket } from './Tama';

/** Tama at the bottom of the Today card (docs/garden.md): the basket, one line, and a way into the garden. */
export function TamaRow({ garden }: { garden: GardenData }) {
  const router = useRouter();
  const { colors } = useTheme();
  const state = catState(garden.journey);
  const thirsty = garden.plants.filter((p) => p.thirsty).length;
  const line = tamaLine(state, garden.journey.leftToday, thirsty);
  return (
    <Pressable
      onPress={() =>
        // Back from a trip: straight to the postcard; otherwise the garden.
        state.kind === 'back'
          ? router.push({
              pathname: '/garden/postcard/[station]',
              // `from: today` gives the postcard a way on into the garden.
              params: { station: String(state.place.station.index), road: state.place.road.id, from: 'today' },
            })
          : router.push('/garden')
      }
      style={({ pressed }) => [styles.row, { borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${line} ${state.kind === 'back' ? 'See the postcard' : 'Open your garden'}`}
    >
      <TamaBasket pose={tamaPose(state)} width={68} compact />
      <Text style={[styles.line, { color: colors.textSecondary }]}>{line}</Text>
      <ChevronRight color={colors.indigo} size={18} />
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
    fontSize: 14,
    lineHeight: 19,
  },
});
