import { StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';

import { journeyColors } from '@/constants/journeyColors';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { TamaPose } from '@/utils/journey';

import { GiftIcon } from './Gifts';
import { TamaBasket } from './Tama';
import { YukiAsleep } from './Traveller';

/** The basket's widest: Tama stays small beside the card's text, as in the Today card's row but bigger. */
const MAX_BASKET = 200;

/** Yuki's sleeping drawing is a loaf about 62 wide and 28 tall around the origin. */
const ASLEEP_BOX = { x: -28, y: -29, width: 62, height: 31 };

/**
 * Tama's basket with Yuki beside it once Yuki has come home (station 3, docs/journey.md). Yuki dozes when Tama
 * does and sits up otherwise. Until the Japanese house exists this is where Tama and Yuki live.
 */
export function TamaWithYuki({ pose, yuki, width }: { pose: TamaPose; yuki: boolean; width: number }) {
  const { isDark } = useTheme();
  const p = journeyColors(isDark);
  // Half the row with Yuki (a sitting Yuki is about 0.45 of the basket's width, a dozing one about 0.6), 60% alone, and never
  // bigger than a basket on the shelf was: on a 358 pt iPhone the row is 179 + 4 + 81 (Yuki sitting) or 112 (dozing).
  const basketWidth = Math.min(MAX_BASKET, Math.round(width * (yuki ? 0.5 : 0.6)));
  const yukiHeight = Math.round(basketWidth * 0.62);
  return (
    <View style={styles.row} accessible accessibilityLabel={yuki ? 'Tama and Yuki' : 'Tama'}>
      <TamaBasket pose={pose} width={basketWidth} />
      {yuki ? (
        pose === 'asleep' ? (
          <Svg
            width={Math.round(yukiHeight * 0.5) * 2}
            height={Math.round(yukiHeight * 0.5)}
            viewBox={`${ASLEEP_BOX.x} ${ASLEEP_BOX.y} ${ASLEEP_BOX.width} ${ASLEEP_BOX.height}`}
            accessibilityLabel="Yuki asleep"
          >
            <YukiAsleep p={p} />
          </Svg>
        ) : (
          <GiftIcon gift="yuki" height={yukiHeight} />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
});
