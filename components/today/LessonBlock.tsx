import { useRouter } from 'expo-router';
import { BookOpenCheck, ChevronRight, Pencil } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Section } from '@/components/Section';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { LessonSummary } from '@/services/db';

/** Minna no Nihongo I is lessons 1-25, II 26-50. */
const bookOf = (lesson: number) => `Minna no Nihongo ${lesson <= 25 ? 'I' : 'II'}`;

/**
 * Today's "Your lesson" (docs/navigation-redesign.md 3.2): the lesson the learner is at, how ready they are for it, and
 * the two things to do about it: review its words and practise its kanji. The row opens the lesson page. The buttons
 * are quiet (outline): Study above is Today's one filled button. With no lesson set, a line to set it.
 */
export function LessonBlock({ lesson, summary }: { lesson: number | null; summary: LessonSummary | null }) {
  const router = useRouter();
  const { colors } = useTheme();

  if (lesson === null) {
    return (
      <Section title="Your lesson">
        <Text style={[styles.detail, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
          Say which lesson you are at in Minna no Nihongo, and it leads Today.
        </Text>
        <Pressable onPress={() => router.push('/lessons')} accessibilityRole="button" hitSlop={8} style={styles.link}>
          <Text style={[styles.linkText, { color: colors.indigoText }]}>Set your lesson</Text>
        </Pressable>
      </Section>
    );
  }

  const hasWords = (summary?.counts.wordsTotal ?? 0) > 0;
  const hasKanji = (summary?.counts.kanjiStarted ?? 0) > 0;
  return (
    <Section title="Your lesson">
      <Pressable
        onPress={() => router.push({ pathname: '/lessons/[n]', params: { n: String(lesson) } })}
        accessibilityRole="button"
        accessibilityLabel={`Lesson ${lesson}${summary ? `: ${summary.summary}` : ''}`}
        accessibilityHint="Opens the lesson page"
        style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
          第{lesson}課
        </Text>
        <View style={styles.text}>
          <Text style={[styles.book, { color: colors.textSecondary }]}>{bookOf(lesson)}</Text>
          {summary ? <Text style={[styles.summary, { color: colors.text }]}>{summary.summary}</Text> : null}
        </View>
        <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
      </Pressable>
      {hasWords || hasKanji ? (
        <View style={styles.actions}>
          {hasWords ? (
            <FilledButton
              label="Review these words"
              icon={BookOpenCheck}
              variant="outline"
              size="small"
              onPress={() => router.push({ pathname: '/drills/words', params: { lesson: String(lesson), mode: 'meaning' } })}
              style={styles.action}
            />
          ) : null}
          {hasKanji ? (
            <FilledButton
              label="Practise writing"
              icon={Pencil}
              variant="outline"
              size="small"
              onPress={() => router.push({ pathname: '/session', params: { source: `lesson:${lesson}` } })}
              style={styles.action}
            />
          ) : null}
        </View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
  },
  title: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.xxl,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  book: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  summary: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  link: {
    minHeight: 44,
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 150,
  },
});
