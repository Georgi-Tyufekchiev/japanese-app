/**
 * Tama's and the souvenirs' colours on the phone: the shared `gardenColors`, with the few dark ones lifted that would
 * sink into the phone's deep indigo page (Tama's dark patch, the lantern's caps, the noren's indigo cloth). The shared
 * set stays as it is for the PC.
 */
import { gardenColors, type GardenColors } from './colors';

const DARK_ON_INDIGO: GardenColors = {
  ...gardenColors(true),
  catDark: '#4D443B',
  lanternCap: '#7A6C5C',
  cloth: '#3D57A6',
};

export function journeyColors(isDark: boolean): GardenColors {
  return isDark ? DARK_ON_INDIGO : gardenColors(false);
}
