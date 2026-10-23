import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { Fonts, jlptColor, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { GRAMMAR_PATTERNS, PATTERN_LEVELS, type GrammarPattern } from '@/utils/grammarPatterns';

const LEVEL_TITLES: Record<number, string> = {
  5: 'N5 · first steps',
  4: 'N4 · everyday grammar',
  3: 'N3 · going further',
};

/** Grammar patterns in course order: N5 first, grouped by topic within each level. */
export default function GrammarListScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const sections = PATTERN_LEVELS.map((level) => ({
    level,
    title: LEVEL_TITLES[level],
    data: GRAMMAR_PATTERNS.filter((p) => p.level === level),
  }));

  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          Patterns in the order a course usually teaches them. Each shows how it is built, real example
          sentences, and the sentences you broke down that use it.
        </Text>
      }
      renderSectionHeader={({ section }) => (
        <Text style={[styles.level, { color: jlptColor(section.level, isDark) }]}>{section.title}</Text>
      )}
      renderItem={({ item, index, section }) => {
        const previous = section.data[index - 1] as GrammarPattern | undefined;
        return (
          <View>
            {previous?.group !== item.group ? (
              <Text style={[styles.group, { color: colors.textSecondary }]}>{item.group}</Text>
            ) : null}
            <Pressable
              onPress={() => router.push({ pathname: '/words/grammar/[id]', params: { id: item.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}: ${item.meaning}`}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? colors.border : colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowText}>
                <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
                <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={1}>
                  {item.meaning}
                </Text>
              </View>
              <ChevronRight color={colors.textSecondary} size={18} />
            </Pressable>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.xs + 2,
  },
  intro: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: Spacing.sm,
  },
  level: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '700',
    marginTop: Spacing.md,
  },
  group: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.ui,
    fontSize: 16,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
});
