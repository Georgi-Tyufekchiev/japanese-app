import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SectionTitle } from '@/components/SectionTitle';
import { Fonts, leitnerTextColor, MaxScale, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import type { LessonPage } from '@/services/db';

/** Tiles to a row: three, two once the text is large. */
const COLUMNS = 3;
const LARGE_TEXT = 1.35;

/** The kanji of the lesson's words that the learner has started, as tiles with their writing status, and their practice. */
export function KanjiPart({ view }: { view: LessonPage }) {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors, isDark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const columns = fontScale > LARGE_TEXT ? COLUMNS - 1 : COLUMNS;

  if (view.kanji.length === 0) {
    return (
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        {view.counts.kanjiTotal > 0
          ? // Words with kanji in them, but none the learner has started.
            'Kanji from the words of this lesson appear here once you have started them.'
          : 'No kanji in this lesson’s words.'}
      </Text>
    );
  }

  const rows = Array.from({ length: Math.ceil(view.kanji.length / columns) }, (_, r) => view.kanji.slice(r * columns, (r + 1) * columns));

  return (
    <View style={styles.part}>
      <SectionTitle style={styles.tabular}>{`${view.kanji.length} started`}</SectionTitle>
      <FilledButton label="Practise writing" onPress={() => router.push({ pathname: '/session', params: { source: `lesson:${view.lesson}` } })} />
      <View style={styles.grid}>
        {rows.map((row) => (
          <View key={row[0].kanji.literal} style={styles.row}>
            {row.map(({ kanji, status, statusName }) => (
              <Pressable
                key={kanji.literal}
                onPress={() => router.push(routes.kanji.page(kanji.literal))}
                accessibilityRole="button"
                accessibilityLabel={`${kanji.literal}, ${kanji.meanings[0] ?? ''}, ${statusName}`}
                style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface, opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                  {kanji.literal}
                </Text>
                <Text style={[styles.meaning, { color: colors.text }]}>{kanji.meanings[0] ?? ''}</Text>
                <Text style={[styles.status, { color: leitnerTextColor(status, isDark) }]}>{statusName}</Text>
              </Pressable>
            ))}
            {Array.from({ length: columns - row.length }, (_, i) => (
              <View key={i} style={styles.space} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  part: {
    gap: Spacing.sm,
  },
  note: {
    ...TextStyles.rowDetail,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  // Kept a phone's width on iPad, so three tiles don't grow into three billboards.
  grid: {
    gap: Spacing.sm,
    maxWidth: 480,
    marginTop: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.ms,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.md,
  },
  space: {
    flex: 1,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
    lineHeight: 52,
  },
  meaning: {
    ...TextStyles.rowDetail,
    textAlign: 'center',
  },
  status: {
    ...TextStyles.meta,
    fontSize: Type.xs,
    textAlign: 'center',
  },
});
