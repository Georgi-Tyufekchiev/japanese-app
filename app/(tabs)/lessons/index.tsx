import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { GrammarSheet } from '@/components/GrammarSheet';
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
import { getGrammarSettings, updateGrammarSettings, type GrammarSettings } from '@/services/db';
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

const LESSONS = Array.from({ length: MNN_LESSONS }, (_, i) => i + 1);
/** The lesson grid: rows of seven, the last padded so every cell keeps its width. */
const GRID_COLUMNS = 7;
const LESSON_ROWS = Array.from({ length: Math.ceil(MNN_LESSONS / GRID_COLUMNS) }, (_, r) =>
  Array.from({ length: GRID_COLUMNS }, (_, c) => r * GRID_COLUMNS + c + 1),
);
const LESSON_COUNTS = new Map(LESSONS.map((n) => [n, lessonPatterns(n).length]));
const NOT_IN_BOOK = patternsNotInBook().length;

const bookOf = (lesson: number) => `Minna no Nihongo ${lesson <= 25 ? 'I' : 'II'}`;

/** The next lesson after `lesson` that teaches something, if any. */
function nextTaught(lesson: number): number | null {
  for (let n = lesson + 1; n <= MNN_LESSONS; n++) if ((LESSON_COUNTS.get(n) ?? 0) > 0) return n;
  return null;
}

/**
 * Words → Grammar, built around the learner's lesson (Minna no Nihongo): the lesson's patterns first, what comes next,
 * every lesson at a glance, the levels, and the reference pages. ‹ › and the lesson grid only browse; the lesson the
 * learner is at changes only through "My lesson" (or "Set as my lesson"). A tap on a pattern opens its refresher.
 */
export default function GrammarHomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [settings, setSettings] = useState<GrammarSettings | null>(null);
  const [browsing, setBrowsing] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getGrammarSettings().then((s) => active && setSettings(s));
      return () => {
        active = false;
      };
    }, []),
  );
  const setLesson = (lesson: number | null) => {
    setSettings((s) => (s ? { ...s, lesson } : s));
    void updateGrammarSettings({ lesson }).then(setSettings);
  };

  const myLesson = settings?.lesson ?? null;
  const shown = browsing ?? myLesson ?? 1;
  const patterns = useMemo(() => lessonPatterns(shown), [shown]);
  const next = nextTaught(shown);
  const nextPatterns = useMemo(() => (next ? lessonPatterns(next) : []), [next]);
  const isMine = myLesson === shown;
  const later = myLesson !== null && shown > myLesson;
  // The grid is far below the lesson card: picking a lesson there scrolls back up to show it.
  const browseFromGrid = (lesson: number) => {
    setBrowsing(lesson);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <>
      <ScrollView ref={scroll} style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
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
            <Text style={[styles.heroSub, { color: colors.textSecondary }]}>
              {bookOf(shown)} · {patterns.length === 1 ? '1 pattern' : `${patterns.length} patterns`}
            </Text>
          </View>
          <View style={styles.heroButtons}>
            <StepButton direction="previous" disabled={shown <= 1} onPress={() => setBrowsing(shown - 1)} />
            <StepButton direction="next" disabled={shown >= MNN_LESSONS} onPress={() => setBrowsing(shown + 1)} />
          </View>
        </View>

        {!isMine && settings ? (
          <Pressable onPress={() => setLesson(shown)} accessibilityRole="button" hitSlop={8} style={styles.setLesson}>
            <Text style={[styles.link, { color: colors.indigoText }]}>
              {myLesson === null ? `I’m at lesson ${shown}` : `Set as my lesson (now ${myLesson})`}
            </Text>
          </Pressable>
        ) : null}

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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

        <Pressable
          onPress={() => router.push({ pathname: '/words/lesson/[n]', params: { n: String(shown) } })}
          accessibilityRole="button"
          hitSlop={8}
          accessibilityLabel={`Lesson ${shown} page: words, kanji, grammar and lines`}
          style={({ pressed }) => [styles.lessonPage, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.link, { color: colors.indigoText }]}>Lesson {shown} page</Text>
          <ChevronRight color={colors.indigoText} size={IconSize.sm} />
        </Pressable>

        {next ? (
          <View style={styles.block}>
            <View style={styles.blockHead}>
              <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>
                {isMine ? 'Coming up' : 'Next'} · Lesson {next}
              </Text>
              <Pressable onPress={() => setBrowsing(next)} accessibilityRole="button" hitSlop={8}>
                <Text style={[styles.link, { color: colors.indigoText }]}>Show</Text>
              </Pressable>
            </View>
            <View style={styles.chips}>
              {nextPatterns.map((pattern) => {
                const { pattern: japanese, gloss } = patternTitleParts(pattern.title);
                return (
                  <Pressable
                    key={pattern.id}
                    onPress={() => setOpen(pattern.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${pattern.title}: ${pattern.meaning}`}
                    style={({ pressed }) => [styles.chip, { borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
                  >
                    <Text style={[japanese ? styles.chipJapanese : styles.chipLatin, { color: colors.textSecondary }]}>
                      {japanese ?? gloss}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.block}>
          <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>Reference</Text>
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
        </View>

        <View style={styles.block}>
          <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>By JLPT level</Text>
          <View style={styles.levels}>
            {PATTERN_LEVELS.map((level) => (
              <Pressable
                key={level}
                onPress={() => router.push({ pathname: '/words/grammar/level/[level]', params: { level: String(level) } })}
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
              onPress={() => router.push({ pathname: '/words/grammar/level/[level]', params: { level: 'other' } })}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={[styles.link, { color: colors.indigoText }]}>Not in the book: songs, shows, N3 ({NOT_IN_BOOK})</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.block}>
          <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>All lessons</Text>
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
                      shown={shown === n}
                      empty={(LESSON_COUNTS.get(n) ?? 0) === 0}
                      onPress={() => browseFromGrid(n)}
                    />
                  ),
                )}
              </View>
            ))}
          </View>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Green: lessons you’ve had. Patterns from later lessons are marked “not yet”.
          </Text>
        </View>

        <View style={[styles.settingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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
        </View>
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
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.border : 'transparent' }]}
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
  shown,
  empty,
  onPress,
}: {
  lesson: number;
  had: boolean;
  mine: boolean;
  shown: boolean;
  empty: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const amber = accentFill(colors, 'amber');
  const fill = mine ? amber.fill : had ? colors.sageSoft : 'transparent';
  const text = mine ? amber.foreground : had ? colors.sageText : colors.textSecondary;
  return (
    <Pressable
      onPress={onPress}
      disabled={empty}
      accessibilityRole="button"
      accessibilityLabel={`Lesson ${lesson}${mine ? ', your lesson' : had ? ', had' : ''}${empty ? ', no grammar points' : ''}`}
      accessibilityState={{ selected: shown, disabled: empty }}
      style={({ pressed }) => [
        styles.cell,
        {
          backgroundColor: fill,
          borderColor: shown ? colors.indigo : mine || had ? fill : colors.border,
          borderWidth: shown ? 2 : StyleSheet.hairlineWidth,
          opacity: empty ? 0.35 : pressed ? PRESSED_OPACITY : 1,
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
    gap: Spacing.lg,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-end',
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
    marginTop: -Spacing.md,
    alignSelf: 'flex-start',
  },
  lessonPage: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    marginTop: -Spacing.xs,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  empty: {
    padding: Spacing.md,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 6,
  },
  separator: {
    position: 'absolute',
    top: 0,
    left: Spacing.md,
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
  block: {
    gap: Spacing.sm + 2,
  },
  blockHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 3,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipJapanese: {
    fontFamily: Fonts.kanji,
    fontSize: Type.md,
  },
  chipLatin: {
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
    borderRadius: Radius.sm + 2,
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
  settingCard: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
