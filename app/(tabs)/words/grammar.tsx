import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { GrammarSheet } from '@/components/GrammarSheet';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { Fonts, jlptColor, Radius, SECTION_TITLE_STYLE, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarSettings, updateGrammarSettings, type GrammarSettings } from '@/services/db';
import { GRAMMAR_PATTERNS, PATTERN_LEVELS, type GrammarPattern } from '@/utils/grammarPatterns';
import { REFERENCE_PAGES } from '@/utils/referencePages';

const LEVEL_TITLES: Record<number, string> = {
  5: 'N5 · first steps',
  4: 'N4 · everyday grammar',
  3: 'N3 · going further',
};

interface Section {
  key: string;
  title: string;
  /** The JLPT level whose colour the title takes, when the section is one. */
  level: GrammarPattern['level'] | null;
  /** Topic headings between rows (By level only). */
  groups: boolean;
  data: GrammarPattern[];
}

/** Patterns in the order of their topic's first appearance, so each topic's patterns sit together. */
function byGroup(patterns: GrammarPattern[]): GrammarPattern[] {
  const order = new Map<string, number>();
  patterns.forEach((p) => order.has(p.group) || order.set(p.group, order.size));
  return [...patterns].sort((a, b) => order.get(a.group)! - order.get(b.group)!);
}

function levelSections(): Section[] {
  return PATTERN_LEVELS.map((level) => ({
    key: `n${level}`,
    title: LEVEL_TITLES[level],
    level,
    groups: true,
    data: byGroup(GRAMMAR_PATTERNS.filter((p) => p.level === level)),
  }));
}

function lessonSections(): Section[] {
  const lessons = [...new Set(GRAMMAR_PATTERNS.map((p) => p.mnn).filter((n): n is number => n !== null))].sort((a, b) => a - b);
  const sections: Section[] = lessons.map((lesson) => ({
    key: `mnn${lesson}`,
    title: `Lesson ${lesson} · Minna no Nihongo ${lesson <= 25 ? 'I' : 'II'}`,
    level: null,
    groups: false,
    data: GRAMMAR_PATTERNS.filter((p) => p.mnn === lesson),
  }));
  const rest = GRAMMAR_PATTERNS.filter((p) => p.mnn === null).sort((a, b) => b.level - a.level);
  if (rest.length > 0) sections.push({ key: 'other', title: 'Not in the book (songs, shows, N3)', level: null, groups: false, data: rest });
  return sections;
}

/**
 * Grammar patterns as reminders of what the learner has had in class: by JLPT level and topic, or by the lesson of
 * their course (Minna no Nihongo). A tap opens the short refresher; the full page is one more tap. Patterns from
 * lessons after the learner's are dimmed as "not yet".
 */
export default function GrammarListScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [settings, setSettings] = useState<GrammarSettings | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getGrammarSettings().then((s) => active && setSettings(s));
      return () => {
        active = false;
      };
    }, []),
  );
  const change = (changes: Partial<GrammarSettings>) => {
    setSettings((s) => (s ? { ...s, ...changes } : s));
    void updateGrammarSettings(changes).then(setSettings);
  };

  const view = settings?.view ?? 'level';
  const sections = useMemo(() => (view === 'lesson' ? lessonSections() : levelSections()), [view]);
  const lesson = settings?.lesson ?? null;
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
            <Text style={[styles.intro, { color: colors.textSecondary }]}>
              Short reminders of the grammar from your lessons: what it means, how it is built and what to keep in mind.
              Each opens a full page with real sentences and the lines you saved.
            </Text>
            <View style={styles.reminders}>
              {REFERENCE_PAGES.map((page) => (
                <Pressable
                  key={page.key}
                  onPress={() => router.push(page.route)}
                  accessibilityRole="button"
                  accessibilityLabel={`${page.title}: ${page.blurb}`}
                  style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.border : colors.surface, borderColor: colors.border }]}
                >
                  <View style={styles.rowText}>
                    <Text style={[styles.title, { color: colors.text }]}>{page.title}</Text>
                    <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
                      {page.blurb}
                    </Text>
                  </View>
                  <Text style={[styles.chevron, { color: colors.indigo }]}>›</Text>
                </Pressable>
              ))}
            </View>
            <View style={[styles.segments, { borderColor: colors.border }]} accessibilityRole="tablist">
              {(['level', 'lesson'] as const).map((v) => (
                <Pressable
                  key={v}
                  onPress={() => change({ view: v })}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: view === v }}
                  style={[styles.segment, view === v && { backgroundColor: colors.indigo }]}
                >
                  <Text style={[styles.segmentText, { color: view === v ? colors.onAccent : colors.text }]}>
                    {v === 'level' ? 'By level' : 'By lesson'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={[styles.lessonRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <SettingRow name="My lesson" note="Minna no Nihongo: later lessons show as not yet">
                {/* 0 is "not set": nothing is dimmed (the stepper needs a number to step from). */}
                <Stepper
                  value={settings ? (lesson ?? 0) : null}
                  min={0}
                  max={50}
                  format={(v) => (v === 0 ? 'Not set' : String(v))}
                  onChange={(n) => change({ lesson: n === 0 ? null : n })}
                  label="lesson you are at"
                />
              </SettingRow>
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[styles.level, { color: section.level ? jlptColor(section.level, isDark) : colors.text }]}>{section.title}</Text>
        )}
        renderItem={({ item, index, section }) => {
          const previous = section.data[index - 1] as GrammarPattern | undefined;
          const later = notYet(item);
          return (
            <View>
              {section.groups && previous?.group !== item.group ? (
                <Text style={[styles.group, { color: colors.textSecondary }]}>{item.group}</Text>
              ) : null}
              <Pressable
                onPress={() => setOpen(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}: ${item.meaning}${later ? ', a later lesson' : ''}`}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: pressed ? colors.border : colors.surface, borderColor: colors.border, opacity: later ? 0.5 : 1 },
                ]}
              >
                <View style={styles.rowText}>
                  <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
                  <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={1}>
                    {later ? `Not yet · ${item.meaning}` : item.meaning}
                  </Text>
                </View>
                <View style={styles.tags}>
                  <Text style={[styles.tag, { color: jlptColor(item.level, isDark) }]}>N{item.level}</Text>
                  {item.mnn !== null ? <Text style={[styles.tag, { color: colors.textSecondary }]}>MNN {item.mnn}</Text> : null}
                </View>
              </Pressable>
            </View>
          );
        }}
      />
      <GrammarSheet patternId={open} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.xs + 2,
  },
  header: {
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  intro: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  reminders: {
    gap: Spacing.xs + 2,
  },
  chevron: {
    fontFamily: Fonts.uiBold,
    fontSize: 22,
  },
  segments: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  segment: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  segmentText: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  lessonRow: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  level: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '700',
    marginTop: Spacing.md,
  },
  group: {
    ...SECTION_TITLE_STYLE,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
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
  tags: {
    alignItems: 'flex-end',
    gap: 2,
  },
  tag: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontWeight: '600',
  },
});
