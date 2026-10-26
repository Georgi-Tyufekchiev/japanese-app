import { StyleSheet, View } from 'react-native';

import { gardenColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Plant, Season } from '@/utils/garden';

import { shelfColumns } from './GardenShelf';
import { Pot } from './Plant';

const MAX_POT_WIDTH = 84;

/** Pots per row and their size for a page `width` wide, as on the garden's shelf. */
export function potLayout(width: number): { columns: number; slot: number; potWidth: number } {
  const columns = shelfColumns(width);
  const slot = width / columns;
  return { columns, slot, potWidth: Math.min(slot - 4, MAX_POT_WIDTH) };
}

/** Splits plants into rows of `columns`. */
export function toPotRows(plants: Plant[], columns: number): Plant[][] {
  const rows: Plant[][] = [];
  for (let i = 0; i < plants.length; i += columns) rows.push(plants.slice(i, i + columns));
  return rows;
}

interface PotRowProps {
  plants: Plant[];
  season: Season;
  slot: number;
  potWidth: number;
  onPress: (plant: Plant) => void;
}

/** One row of pots standing on a plank (a bed's page, the grove). */
export function PotRow({ plants, season, slot, potWidth, onPress }: PotRowProps) {
  const { isDark } = useTheme();
  const palette = gardenColors(isDark);
  return (
    <View>
      <View style={styles.row}>
        {plants.map((plant) => (
          <View key={plant.kanjiId} style={[styles.slot, { width: slot }]}>
            <Pot plant={plant} season={season} width={potWidth} onPress={onPress} />
          </View>
        ))}
      </View>
      <View style={[styles.plank, { backgroundColor: palette.shelf, borderBottomColor: palette.shelfEdge }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  slot: {
    alignItems: 'center',
  },
  plank: {
    height: 10,
    borderBottomWidth: 3,
    borderRadius: 2,
    marginTop: -3,
  },
});
