import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';

import { BilingualRow } from '@/components/BilingualRow';
import { GrammarSheet } from '@/components/GrammarSheet';
import { SectionTitle } from '@/components/SectionTitle';
import { jlptColor, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { GRAMMAR_PATTERNS, patternsNotInBook, type GrammarPattern, type PatternLevel } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';

const LEVEL_TITLES: Record<PatternLevel, string> = {
  5: 'First steps',
  4: 'Everyday grammar',
  3: 'Going further',
};

/** Patterns grouped by topic, the topics in the order of their first pattern. */
function topicSections(patterns: GrammarPattern[]): { title: string; data: GrammarPattern[] }[] {
  const topics = new Map<string, GrammarPattern[]>();
  for (const p of patterns) topics.set(p.group, [...(topics.get(p.group) ?? []), p]);
  return [...topics].map(([title, data]) => ({ title, data }));
}

/**
 * One JLPT level's patterns (or those the book doesn't teach) as an index: topic headings and bilingual rows, the
 * lesson that teaches each at the right (the level, for one the book doesn't). A tap opens the refresher.
 */
export default function GrammarLevelScreen() {
  const { level: param } = useLocalSearchParams<{ level: string }>();
  const { colors, isDark } = useTheme();
  const [open, setOpen] = useState<string | null>(null);

  const level = param === '5' || param === '4' || param === '3' ? (Number(param) as PatternLevel) : null;
  const patterns = useMemo(
    () => (level ? GRAMMAR_PATTERNS.filter((p) => p.level === level) : patternsNotInBook()),
    [level],
  );
  const sections = useMemo(() => topicSections(patterns), [patterns]);

  return (
    <>
      <SectionList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View>
            {/* // large text: 24 pt, so the level colour may stay */}
            <Text style={[styles.mark, { color: level ? jlptColor(level, isDark) : colors.text }]} accessibilityRole="header">
              {level ? `N${level}` : 'Not in the book'}
            </Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              {level ? LEVEL_TITLES[level] : 'Songs, shows, N3'} · {patterns.length} patterns
            </Text>
          </View>
        }
        renderSectionHeader={({ section }) => <SectionTitle style={styles.topic}>{section.title}</SectionTitle>}
        renderItem={({ item, index, section }) => {
          const { japanese, english } = patternHeading(item);
          return (
            <BilingualRow
              japanese={japanese}
              english={english}
              value={level === null ? `N${item.level}` : item.mnn === null ? undefined : `Lesson ${item.mnn}`}
              onPress={() => setOpen(item.id)}
              last={index === section.data.length - 1}
            />
          );
        }}
      />
      <GrammarSheet patternId={open} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  mark: {
    ...TextStyles.title,
  },
  sub: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
  },
  topic: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
});
