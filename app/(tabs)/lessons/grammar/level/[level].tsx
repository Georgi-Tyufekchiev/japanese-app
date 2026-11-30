import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { GrammarSheet } from '@/components/GrammarSheet';
import {
  Fonts,
  jlptColor,
  jlptTextColor,
  PRESSED_OPACITY,
  SECTION_TITLE_STYLE,
  Spacing,
  Type,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarSettings } from '@/services/db';
import {
  GRAMMAR_PATTERNS,
  patternsNotInBook,
  patternTitleParts,
  type GrammarPattern,
  type PatternLevel,
} from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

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
 * One JLPT level's patterns (or those the book doesn't teach) as an index: topic headings and plain rows, the Japanese
 * in Mincho, the lesson that teaches it at the right, later lessons than the learner's marked "not yet".
 */
export default function GrammarLevelScreen() {
  const { level: param } = useLocalSearchParams<{ level: string }>();
  const { colors, isDark } = useTheme();
  const [lesson, setLesson] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getGrammarSettings().then((s) => active && setLesson(s.lesson));
      return () => {
        active = false;
      };
    }, []),
  );

  const level = param === '5' || param === '4' || param === '3' ? (Number(param) as PatternLevel) : null;
  const patterns = useMemo(
    () => (level ? GRAMMAR_PATTERNS.filter((p) => p.level === level) : patternsNotInBook()),
    [level],
  );
  const sections = useMemo(() => topicSections(patterns), [patterns]);
  const notYet = (p: GrammarPattern) => lesson !== null && p.mnn !== null && p.mnn > lesson;

  return (
    <>
      <SectionList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            {/* // large text: 28 pt, so the level colour may stay */}
            <Text style={[styles.mark, { color: level ? jlptColor(level, isDark) : colors.text }]}>
              {level ? `N${level}` : 'Not in the book'}
            </Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              {level ? LEVEL_TITLES[level] : 'Songs, shows, N3'} · {patterns.length} patterns
            </Text>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[styles.topic, { color: colors.textSecondary }]}>{section.title}</Text>
        )}
        renderItem={({ item }) => {
          const { pattern, gloss } = patternTitleParts(stripRuby(item.title));
          const later = notYet(item);
          return (
            <Pressable
              onPress={() => setOpen(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${stripRuby(item.title)}: ${stripRuby(item.meaning)}${later ? ', a later lesson' : ''}`}
              style={({ pressed }) => [styles.row, { borderTopColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <View style={[styles.rowText, later && styles.later]}>
                <Text style={[pattern ? styles.japanese : styles.latin, { color: colors.text }]}>{pattern ?? gloss}</Text>
                <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
                  {stripRuby(pattern && gloss ? `${gloss} · ${item.meaning}` : item.meaning)}
                </Text>
              </View>
              <View style={styles.tags}>
                {level === null ? (
                  <Text style={[styles.tag, { color: jlptTextColor(item.level, isDark) }]}>N{item.level}</Text>
                ) : item.mnn !== null ? (
                  <Text style={[styles.tag, { color: colors.textSecondary }]}>L{item.mnn}</Text>
                ) : null}
                {later ? <Text style={[styles.tag, { color: colors.textSecondary }]}>not yet</Text> : null}
              </View>
            </Pressable>
          );
        }}
      />
      <GrammarSheet patternId={open} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md + 4,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  header: {
    gap: 2,
    marginBottom: Spacing.sm,
  },
  mark: {
    fontFamily: Fonts.latin,
    fontSize: Type.xxl,
    fontWeight: '700',
  },
  sub: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  topic: {
    ...SECTION_TITLE_STYLE,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs + 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 3,
  },
  later: {
    opacity: 0.45,
  },
  japanese: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 27,
  },
  latin: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  tags: {
    alignItems: 'flex-end',
    gap: 2,
  },
  tag: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
});
