import { Target } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { KanjiDetails, KanjiSummary } from '@/types/kanji';

/** Why this kanji is tricky, and the kanji it is easily confused with, to compare. */
export function TrickyNote({ details, onCompare }: { details: KanjiDetails; onCompare: (other: KanjiSummary) => void }) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={styles.header}>
        <Target color={colors.amber} size={IconSize.sm} />
        <Text style={[styles.title, { color: colors.amberText }]}>Tricky kanji · missed {details.misses} times</Text>
      </View>
      {details.lookalikes.length > 0 ? (
        <View style={styles.compare}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Compare</Text>
          {details.lookalikes.slice(0, 4).map((k) => (
            <Pressable
              key={k.id}
              onPress={() => onCompare(k)}
              accessibilityRole="button"
              accessibilityLabel={`Compare with ${k.literal}`}
              style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.pair, { color: colors.indigoText }]}>
                {details.literal} / {k.literal}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    flex: 1,
    ...TextStyles.sectionTitle,
  },
  compare: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.ms,
  },
  label: {
    ...TextStyles.rowDetail,
  },
  link: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
  },
  pair: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
  },
});
