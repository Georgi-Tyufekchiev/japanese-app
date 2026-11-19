import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import {
  accentFill,
  Fonts,
  IconSize,
  jlptTextColor,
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

/** The lesson grid: rows of seven, the last padded so every cell keeps its width. */
const GRID_COLUMNS = 7;
const LESSON_ROWS = Array.from({ length: Math.ceil(MNN_LESSONS / GRID_COLUMNS) }, (_, r) =>
  Array.from({ length: GRID_COLUMNS }, (_, c) => r * GRID_COLUMNS + c + 1),
);
const NOT_IN_BOOK = patternsNotInBook().length;

const bookOf = (lesson: number) => `Minna no Nihongo ${lesson <= 25 ? 'I' : 'II'}`;

/**
 * The Lessons tab (docs/navigation-redesign.md 3.1), built around the learner's lesson (Minna no Nihongo): their lesson
 * first (the summary, Open lesson, its patterns), every lesson at a glance, grammar by level, the reference pages and
 * "My lesson". ‹ › only browse; the lesson the learner is at changes only through "My lesson" (or "Set as my lesson").
 * A tap on a pattern opens its refresher; the lesson page is `/lessons/[n]`.
 */
export default function LessonsHomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [settings, setSettings] = useState<GrammarSettings | null>(null);
  const [browsing, setBrowsing] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // The shown lesson's summary line ("9 of 14 words known · 3 of 5 kanji started · 4 patterns"), loaded after the page.
  const [summary, setSummary] = useState<{ lesson: number; text: string } | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const myLesson = settings?.lesson ?? null;
  const shown = browsing ?? myLesson;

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
  const setLesson = (lesson: number | null) => {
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
      <ScrollView ref={scroll} style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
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

            {!isMine && settings ? (
              <Pressable onPress={() => setLesson(shown)} accessibilityRole="button" hitSlop={8} style={styles.setLesson}>
                <Text style={[styles.link, { color: colors.indigoText }]}>
                  {myLesson === null ? `I’m at lesson ${shown}` : `Set as my lesson (now ${myLesson})`}
                </Text>
              </Pressable>
            ) : null}

            <View>
              {patterns.length === 0 ? (
                <Text style={[styles.empty, { color: colors.textSecondary }]}>
                  This lesson has no grammar points in the app.
                </Text>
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
        ) : settings ? (
          <Section title="Your lesson">
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              Say which lesson you are at in Minna no Nihongo, and it leads this page.
            </Text>
            <Pressable
              onPress={() => scroll.current?.scrollToEnd({ animated: true })}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.setLesson}
            >
              <Text style={[styles.link, { color: colors.indigoText }]}>Which lesson are you at?</Text>
            </Pressable>
          </Section>
        ) : null}

        <Section title="All lessons">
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
                      onPress={() => openLesson(n)}
                    />
                  ),
                )}
              </View>
            ))}
          </View>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>Green: lessons you’ve had.</Text>
        </Section>

        <Section title="Grammar by level">
          <View style={styles.levels}>
            {PATTERN_LEVELS.map((level) => (
              <Pressable
                key={level}
                onPress={() => router.push({ pathname: '/lessons/grammar/level/[level]', params: { level: String(level) } })}
                accessibilityRole="button"
                accessibilityLabel={`N${level} grammar`}
                style={({ pressed }) => [
                  styles.level,
                  { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
                ]}
              >
                <Text style={[styles.levelMark, { color: jlptTextColor(level, isDark) }]}>N{level}</Text>
                <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
                  {GRAMMAR_PATTERNS.filter((p) => p.level === level).length} patterns
                </Text>
              </Pressable>
            ))}
          </View>
          {NOT_IN_BOOK > 0 ? (
            <Pressable
              onPress={() => router.push({ pathname: '/lessons/grammar/level/[level]', params: { level: 'other' } })}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.setLesson}
            >
              <Text style={[styles.link, { color: colors.indigoText }]}>Not in the book: songs, shows, N3 ({NOT_IN_BOOK})</Text>
            </Pressable>
          ) : null}
        </Section>

        <Section title="Reference">
          <View style={styles.tiles}>
            {REFERENCE_PAGES.map((page) => (
              <Pressable
                key={page.key}
                onPress={() => router.push(page.route)}
                accessibilityRole="button"
                accessibilityLabel={`${page.title}: ${page.blurb}`}
                style={({ pressed }) => [
                  styles.tile,
                  { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
                ]}
              >
                <Text style={[styles.tileTitle, { color: colors.text }]} numberOfLines={1}>
                  {page.title}
                </Text>
                <Text style={[styles.tileDetail, { color: colors.textSecondary }]} numberOfLines={1}>
                  {page.examples}
                </Text>
              </Pressable>
            ))}
          </View>
        </Section>

        <Section title="My lesson">
          <SettingRow name="My lesson" note="Where you are in Minna no Nihongo">
            {/* 0 is "not set": nothing is marked "not yet" (the stepper needs a number to step from). */}
            <Stepper
              value={settings ? (myLesson ?? 0) : null}
              min={0}
              max={MNN_LESSONS}
              format={(v) => (v === 0 ? 'Not set' : String(v))}
              onChange={(n) => setLesson(n === 0 ? null : n)}
              label="lesson you are at"
            />
          </SettingRow>
        </Section>
      </ScrollView>
      <GrammarSheet patternId={open} onClose={() => setOpen(null)} />
    </>
  );
}

function StepButton({ direction, disabled, onPress }: { direction: 'previous' | 'next'; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const Icon = direction === 'previous' ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={direction === 'previous' ? 'Previous lesson' : 'Next lesson'}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: disabled ? 0.35 : pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Icon color={colors.text} size={IconSize.md} />
    </Pressable>
  );
}

/** A pattern in a lesson's card: the Japanese in Mincho on the left, its gloss and meaning beside it. */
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
  const { pattern: japanese, gloss } = patternTitleParts(pattern.title);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${pattern.title}: ${pattern.meaning}${later ? ', a later lesson' : ''}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {!first ? <View style={[styles.separator, { backgroundColor: colors.border }]} /> : null}
      <Text style={[japanese ? styles.rowJapanese : styles.rowLatin, { color: colors.text }, later && styles.later]}>
        {japanese ?? gloss}
      </Text>
      <View style={[styles.rowText, later && styles.later]}>
        {japanese && gloss ? <Text style={[styles.rowGloss, { color: colors.text }]}>{gloss}</Text> : null}
        <Text style={[styles.rowMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
          {later ? `Not yet · ${pattern.meaning}` : pattern.meaning}
        </Text>
      </View>
    </Pressable>
  );
}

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
      <Text style={[styles.cellText, { color: text }]}>{lesson}</Text>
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
    fontVariant: ['tabular-nums'],
  },
  stale: {
    opacity: 0.5,
  },
  heroButtons: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
  },
  stepButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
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
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm + 6,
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
    lineHeight: 28,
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
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: 2,
    paddingHorizontal: Spacing.md - 2,
    paddingVertical: Spacing.sm + 4,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tileTitle: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  tileDetail: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  levels: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  level: {
    flex: 1,
    gap: 2,
    padding: Spacing.sm + 4,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  levelMark: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '700',
  },
  grid: {
    gap: Spacing.xs + 2,
  },
  gridRow: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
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
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
