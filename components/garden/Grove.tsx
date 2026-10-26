import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { G } from 'react-native-svg';

import { Fonts, gardenColors, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { GROVE_FOREST, GROVE_WOOD, groveKanji, type Season } from '@/utils/garden';

import { PlantShape } from './Plant';

/** Trees drawn in the card's strip; the count says the rest. */
const MAX_TREES = 9;

/** How far the grove has grown, in words. */
function groveLine(mastered: number): string {
  if (mastered === 0) return 'Mastered kanji leave the shelf and are planted here.';
  if (mastered < GROVE_WOOD) return `${mastered} mastered · a wood at ${GROVE_WOOD}`;
  if (mastered < GROVE_FOREST) return `${mastered} mastered · a forest at ${GROVE_FOREST}`;
  return `${mastered} mastered`;
}

/** The grove (docs/garden.md 3.6): every mastered kanji as a tree; it grows 木 → 林 → 森. Opens the grove's page. */
export function GroveCard({ mastered, season }: { mastered: number; season: Season }) {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const palette = gardenColors(isDark);
  const kanji = groveKanji(mastered) ?? '木';
  const trees = Math.min(mastered, MAX_TREES);
  return (
    <Pressable
      onPress={() => router.push('/garden/grove')}
      disabled={mastered === 0}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`The grove, ${kanji}: ${groveLine(mastered)}`}
    >
      <Text style={[styles.kanji, { color: mastered > 0 ? colors.text : colors.textSecondary }]}>{kanji}</Text>
      <View style={styles.middle}>
        <Text style={[styles.title, { color: colors.text }]}>The grove</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{groveLine(mastered)}</Text>
        {trees > 0 ? (
          <Svg width={trees * 22} height={30} viewBox={`0 -32 ${trees * 22} 34`} accessible={false}>
            {Array.from({ length: trees }, (_, i) => (
              <G key={i} transform={`translate(${11 + i * 22} 0) scale(${i % 2 === 0 ? 0.85 : 0.72})`}>
                <PlantShape stage="tree" season={season} palette={palette} />
              </G>
            ))}
          </Svg>
        ) : null}
      </View>
      {mastered > 0 ? <ChevronRight color={colors.indigo} size={18} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: 40,
  },
  middle: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '700',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
});
