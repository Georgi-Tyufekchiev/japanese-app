import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BilingualRow } from '@/components/BilingualRow';
import { FilledButton } from '@/components/FilledButton';
import { useLessonChoice } from '@/components/lesson/useLessonChoice';
import { ListRow } from '@/components/ListRow';
import { SearchField } from '@/components/SearchField';
import { Section } from '@/components/Section';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { GRAMMAR_PATTERNS, lessonPatterns, PATTERN_LEVELS, patternsNotInBook, type GrammarPattern } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import { REFERENCE_PAGES } from '@/utils/referencePages';
import { searchPatterns } from '@/utils/referenceSearch';

/** Each JLPT level, then the patterns the book doesn't teach (the level page's `other`). */
const LEVEL_ROWS = [
  ...PATTERN_LEVELS.map((level) => ({
    level: String(level),
    label: `N${level}`,
    count: GRAMMAR_PATTERNS.filter((p) => p.level === level).length,
  })),
  { level: 'other', label: 'Not in the book', count: patternsNotInBook().length },
].filter((row) => row.count > 0);

/**
 * Looking grammar up: a search over every pattern, and while it is empty the learner's lesson, the eight topic pages
 * and the lists by level. The query stays while a result is open.
 */
export default function ReferenceScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [mine] = useLessonChoice();
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchPatterns(query), [query]);
  const searching = query.trim() !== '';
  const openPattern = (id: string) => router.push(routes.pattern(id));
  const lesson = mine ? lessonPatterns(mine) : [];

  const row = (pattern: GrammarPattern, props: { number?: number; value?: string; last?: boolean }) => {
    const { japanese, english } = patternHeading(pattern);
    return (
      <BilingualRow
        key={pattern.id}
        japanese={japanese}
        english={english}
        onPress={() => openPattern(pattern.id)}
        {...props}
      />
    );
  };

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <View style={ReadingColumn}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Pattern or meaning" label="Search grammar" style={styles.search} />
      </View>
      {searching ? (
        <FlatList
          data={found}
          keyExtractor={(pattern) => pattern.id}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          renderItem={({ item }) => row(item, { value: item.mnn === null ? `N${item.level}` : `Lesson ${item.mnn}` })}
          ListEmptyComponent={
            <View style={styles.none}>
              <Text style={[styles.note, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
                No pattern matches.
              </Text>
              <FilledButton label="Clear" variant="plain" onPress={() => setQuery('')} style={styles.clear} />
            </View>
          }
        />
      ) : (
        <ScrollView contentContainerStyle={[styles.content, styles.sections]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {lesson.length > 0 ? (
            <Section title={`Lesson ${mine}`}>
              <View>{lesson.map((pattern, i) => row(pattern, { number: i + 1, last: i === lesson.length - 1 }))}</View>
            </Section>
          ) : null}
          <Section title="Topics">
            <View>
              {REFERENCE_PAGES.map((page, i) => (
                <ListRow
                  key={page.key}
                  title={page.title}
                  detail={page.examples}
                  last={i === REFERENCE_PAGES.length - 1}
                  onPress={() => router.push(routes.reference(page))}
                />
              ))}
            </View>
          </Section>
          <Section title="By level">
            <View>
              {LEVEL_ROWS.map((level, i) => (
                <ListRow
                  key={level.level}
                  title={level.label}
                  value={`${level.count} patterns`}
                  last={i === LEVEL_ROWS.length - 1}
                  onPress={() => router.push(routes.grammarLevel(level.level))}
                />
              ))}
            </View>
          </Section>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  search: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  sections: {
    gap: Spacing.lg,
  },
  none: {
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  // A text link's own padding, taken back so its word starts on the margin.
  clear: {
    marginLeft: -Spacing.sm,
  },
  note: {
    ...TextStyles.rowDetail,
  },
});
