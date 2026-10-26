import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { GROVE_FOREST, GROVE_WOOD, groveKanji, type Gift, type Season } from '@/utils/garden';

import { Yard } from './Yard';

/** How far the tree has grown, in words. */
export function groveLine(mastered: number): string {
  if (mastered === 0) return 'Master a kanji and it becomes a leaf on your tree.';
  if (mastered < GROVE_WOOD) return `${mastered} mastered · a leaf for each`;
  if (mastered < GROVE_FOREST) return `${mastered} mastered · 林, a wood`;
  return `${mastered} mastered · 森, a forest`;
}

/**
 * The grove as one tree in its yard (docs/garden.md 3.6, 3.7): every mastered kanji a leaf, the season's scene, the
 * yard gifts and Pochi around it. Opens the grove's page.
 */
export function TreeCard({ kanjiIds, season, gifts }: { kanjiIds: number[]; season: Season; gifts: Gift[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const mastered = kanjiIds.length;
  return (
    <Pressable
      onPress={() => router.push('/garden/grove')}
      disabled={mastered === 0}
      style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.8 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`Your kanji tree: ${groveLine(mastered)}`}
    >
      <View style={styles.header}>
        <Text style={[styles.kanji, { color: mastered > 0 ? colors.text : colors.textSecondary }]}>{groveKanji(mastered) ?? '木'}</Text>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: colors.text }]}>Your kanji tree</Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{groveLine(mastered)}</Text>
        </View>
        {mastered > 0 ? <ChevronRight color={colors.indigo} size={18} /> : null}
      </View>
      <View style={styles.tree} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? <Yard kanjiIds={kanjiIds} season={season} gifts={gifts} width={Math.min(width, 640)} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: 36,
  },
  flex: {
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
  tree: {
    alignItems: 'center',
  },
});
