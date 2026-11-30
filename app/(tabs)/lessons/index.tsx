import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { StepButton } from '@/components/lesson/StepButton';
import { Section } from '@/components/Section';
import { QuietRows } from '@/components/today/QuietRows';
import {
  accentFill,
  Fonts,
  IconSize,
  MaxScale,
  PRESSED_OPACITY,
  Radius,
  SECTION_TITLE_STYLE,
  Spacing,
  Type,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarSettings, getLessonSummary, updateGrammarSettings, type GrammarSettings } from '@/services/db';
import {
  GRAMMAR_PATTERNS,
  lessonPatterns,
  MNN_LESSONS,
  PATTERN_LEVELS,
  patternsNotInBook,
  patternTitleParts,
  type GrammarPattern,
} from '@/utils/grammarPatterns';
import { REFERENCE_PAGES } from '@/utils/referencePages';
import { stripRuby } from '@/utils/ruby';

/** The lesson grid: rows of seven, the last padded so every cell keeps its width. */
const GRID_COLUMNS = 7;
const LESSON_ROWS = Array.from({ length: Math.ceil(MNN_LESSONS / GRID_COLUMNS) }, (_, r) =>
  Array.from({ length: GRID_COLUMNS }, (_, c) => r * GRID_COLUMNS + c + 1),
);

/** The grammar rows: each JLPT level, then the patterns the book doesn't teach (the level page's `other`). */
const GRAMMAR_ROWS: readonly { level: string; label: string; count: number; a11y: string }[] = [
  ...PATTERN_LEVELS.map((level) => ({
    level: String(level),
    label: `N${level}`,
    count: GRAMMAR_PATTERNS.filter((p) => p.level === level).length,
    a11y: `N${level} grammar`,
  })),
  { level: 'other', label: 'Not in the book', count: patternsNotInBook().length, a11y: 'Grammar not in the book' },
].filter((row) => row.count > 0);

const bookOf = (lesson: number) => `Minna no Nihongo ${lesson <= 25 ? 'I' : 'II'}`;

/**
 * The Lessons tab (docs/navigation-redesign.md 3.1), a compact hub built around the learner's lesson (Minna no
 * Nihongo): their lesson (the summary, Open lesson, its patterns; Lesson 1 with "Set as my lesson" when none is set),
 * one row opening every lesson in a sheet, grammar by level and the reference pages. ‹ › only browse; the learner's
 * lesson changes only through "Set as my lesson". A tap on a pattern opens its refresher; the lesson page is
 * `/lessons/[n]`.
 */
export default function LessonsHomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [settings, setSettings] = useState<GrammarSettings | null>(null);
  const [browsing, setBrowsing] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  // The lesson picked in the grid, opened once its sheet has finished closing (never while it is open).
  const pendingLesson = useRef<number | null>(null);
  // The shown lesson's summary line ("9 of 14 words known · 3 kanji started · 4 patterns"), loaded after the page.
  const [summary, setSummary] = useState<{ lesson: number; text: string } | null>(null);

  const myLesson = settings?.lesson ?? null;
  // Nothing until the settings are read, so the hero doesn't flash Lesson 1 before the learner's lesson.
  const shown = settings ? (browsing ?? myLesson ?? 1) : null;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getGrammarSettings().then((s) => active && setSettings(s));
      return () => {
        active = false;
      };
    }, []),
  );
  // Again on focus: words marked known and kanji written change the summary.
  useFocusEffect(
    useCallback(() => {
      if (shown === null) return;
      let active = true;
      getLessonSummary(shown)
        .then((page) => {
          if (active) setSummary({ lesson: shown, text: page.summary });
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [shown]),
  );
  const setLesson = (lesson: number) => {
    void Haptics.selectionAsync();
    setSettings((s) => (s ? { ...s, lesson } : s));
    setBrowsing(null);
    void updateGrammarSettings({ lesson }).then(setSettings);
  };
  const openLesson = (lesson: number) => router.push({ pathname: '/lessons/[n]', params: { n: String(lesson) } });

  const patterns = useMemo(() => (shown !== null ? lessonPatterns(shown) : []), [shown]);
  const isMine = shown !== null && myLesson === shown;
  const later = myLesson !== null && shown !== null && shown > myLesson;
  // The last summary stays (dimmed) while the next lesson's arrives, so the hero does not change height on ‹ ›.
  const summaryText = summary?.text ?? null;
  const summaryStale = summary !== null && summary.lesson !== shown;

  return (
    <>
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
        {shown !== null ? (
          <Section>
            <View style={styles.hero}>
              <View style={styles.heroText}>
                <Text style={[styles.label, { color: isMine ? colors.amberText : colors.textSecondary }]}>
                  {isMine ? 'Your lesson' : myLesson !== null && shown < myLesson ? 'Had' : 'Lesson'}
                </Text>
                <Text
                  style={[styles.heroTitle, { color: colors.text }]}
                  accessibilityLabel={`Lesson ${shown}`}
                  maxFontSizeMultiplier={MaxScale.display}
                >
                  第{shown}課
                </Text>
                <Text
                  style={[styles.heroSub, { color: colors.textSecondary }, summaryStale && styles.stale]}
                  lineBreakStrategyIOS="push-out"
                >
                  {bookOf(shown)}
                  {summaryText ? ` · ${summaryText}` : ''}
                </Text>
              </View>
              <View style={styles.heroButtons}>
                <StepButton direction="previous" disabled={shown <= 1} onPress={() => setBrowsing(shown - 1)} />
                <StepButton direction="next" disabled={shown >= MNN_LESSONS} onPress={() => setBrowsing(shown + 1)} />
              </View>
            </View>

            <FilledButton label={`Open lesson ${shown}`} onPress={() => openLesson(shown)} chevron />

            {!isMine ? (
              <Pressable
                onPress={() => setLesson(shown)}
                accessibilityRole="button"
                accessibilityLabel={`Set lesson ${shown} as my lesson`}
                hitSlop={8}
                style={styles.setLesson}
              >
                <Text style={[styles.link, { color: colors.indigoText }]}>Set as my lesson</Text>
              </Pressable>
            ) : null}

            <View>
              {patterns.length === 0 ? (
                <Text style={[styles.empty, { color: colors.textSecondary }]}>No grammar points here</Text>
              ) : (
                patterns.map((pattern, i) => (
                  <PatternRow
                    key={pattern.id}
                    pattern={pattern}
                    first={i === 0}
                    later={later}
                    onPress={() => setOpen(pattern.id)}
                  />
                ))
              )}
            </View>
          </Section>
        ) : null}

        <NavRow
          label={myLesson !== null ? `Lesson ${myLesson} of ${MNN_LESSONS}` : `${MNN_LESSONS} lessons`}
          accessibilityLabel={`All lessons${myLesson !== null ? `, lesson ${myLesson} of ${MNN_LESSONS}` : ''}`}
          onPress={() => setGridOpen(true)}
        />

        <Section title="Grammar">
          <QuietRows>
            {GRAMMAR_ROWS.map((row) => (
              <NavRow
                key={row.level}
                label={row.label}
                value={String(row.count)}
                numeric
                accessibilityLabel={`${row.a11y}, ${row.count} patterns`}
                onPress={() => router.push({ pathname: '/lessons/grammar/level/[level]', params: { level: row.level } })}
              />
            ))}
          </QuietRows>
        </Section>

        <Section title="Reference">
          <QuietRows>
            {REFERENCE_PAGES.map((page) => (
              <NavRow
                key={page.key}
                label={page.title}
                value={page.examples}
                accessibilityLabel={page.title}
                onPress={() => router.push(page.route)}
              />
            ))}
          </QuietRows>
        </Section>
      </ScrollView>
      <GrammarSheet patternId={open} onClose={() => setOpen(null)} />
      <BottomSheet
        visible={gridOpen}
        title="All lessons"
        onClose={() => setGridOpen(false)}
        onDismiss={() => {
          const lesson = pendingLesson.current;
          pendingLesson.current = null;
          if (lesson !== null) openLesson(lesson);
        }}
      >
        <View style={styles.grid}>
          {LESSON_ROWS.map((row) => (
            <View key={row[0]} style={styles.gridRow}>
              {row.map((n) =>
                n > MNN_LESSONS ? (
                  <View key={n} style={styles.cellSpace} />
                ) : (
                  <LessonCell
                    key={n}
                    lesson={n}
                    had={myLesson !== null && n < myLesson}
                    mine={myLesson === n}
                    onPress={() => {
                      pendingLesson.current = n;
                      setGridOpen(false);
                    }}
                  />
                ),
              )}
            </View>
          ))}
        </View>
      </BottomSheet>
    </>
  );
}

/** A plain navigation row of the hub: a label, an optional quiet value at the right, a chevron. */
function NavRow({
  label,
  value,
  numeric = false,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  value?: string;
  /** A count: tabular figures, so the column lines up. */
  numeric?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.navRow, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.navLabel, { color: colors.text }, !value && styles.grow]} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={[styles.navValue, numeric && styles.numeric, { color: colors.textSecondary }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
    </Pressable>
  );
}

/** A pattern of the shown lesson: the Japanese in Mincho on the left, its gloss and meaning beside it. */
function PatternRow({
  pattern,
  first,
  later,
  onPress,
}: {
  pattern: GrammarPattern;
  first: boolean;
  /** From a lesson after the learner's: dimmed and marked "not yet". */
  later: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { pattern: japanese, gloss } = patternTitleParts(stripRuby(pattern.title));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${stripRuby(pattern.title)}: ${stripRuby(pattern.meaning)}${later ? ', a later lesson' : ''}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {!first ? <View style={[styles.separator, { backgroundColor: colors.border }]} /> : null}
      <Text style={[japanese ? styles.rowJapanese : styles.rowLatin, { color: colors.text }, later && styles.later]}>
        {japanese ?? gloss}
      </Text>
      <View style={[styles.rowText, later && styles.later]}>
        {japanese && gloss ? <Text style={[styles.rowGloss, { color: colors.text }]}>{gloss}</Text> : null}
        <Text style={[styles.rowMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
          {stripRuby(later ? `Not yet · ${pattern.meaning}` : pattern.meaning)}
        </Text>
      </View>
    </Pressable>
  );
}

/** A lesson in the All lessons sheet: amber for the learner's, sage for one they've had. */
function LessonCell({
  lesson,
  had,
  mine,
  onPress,
}: {
  lesson: number;
  had: boolean;
  mine: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const amber = accentFill(colors, 'amber');
  const fill = mine ? amber.fill : had ? colors.sageSoft : 'transparent';
  const text = mine ? amber.foreground : had ? colors.sageText : colors.textSecondary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Lesson ${lesson}${mine ? ', your lesson' : had ? ', had' : ''}`}
      style={({ pressed }) => [
        styles.cell,
        {
          backgroundColor: fill,
          borderColor: mine || had ? fill : colors.border,
          borderWidth: StyleSheet.hairlineWidth,
          opacity: pressed ? PRESSED_OPACITY : 1,
        },
      ]}
    >
      <Text style={[styles.cellText, { color: text }]} maxFontSizeMultiplier={MaxScale.label}>
        {lesson}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.xl,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...SECTION_TITLE_STYLE,
  },
  heroTitle: {
    fontFamily: Fonts.kanjiBold,
    fontSize: 44,
    lineHeight: 54,
  },
  heroSub: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  stale: {
    opacity: 0.5,
  },
  heroButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  setLesson: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  empty: {
    paddingVertical: Spacing.md,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm + Spacing.xs,
  },
  separator: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  rowJapanese: {
    width: '42%',
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 30,
  },
  rowLatin: {
    width: '42%',
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  later: {
    opacity: 0.5,
  },
  rowGloss: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  rowMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingVertical: Spacing.sm,
  },
  navLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  grow: {
    flex: 1,
  },
  navValue: {
    flex: 1,
    textAlign: 'right',
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  numeric: {
    fontFamily: Fonts.latin,
    fontVariant: ['tabular-nums'],
  },
  grid: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
  },
  gridRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  cell: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  cellSpace: {
    flex: 1,
  },
  cellText: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
