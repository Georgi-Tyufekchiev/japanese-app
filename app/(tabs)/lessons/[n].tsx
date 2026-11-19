import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpenCheck, ChevronLeft, ChevronRight, Languages, Pencil, ScanText, Shapes } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { ExampleBlock } from '@/components/ExampleBlock';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { Section } from '@/components/Section';
import { WordListRow } from '@/components/WordListRow';
import { encodeSiblings } from '@/components/WordSwiper';
import {
  Fonts,
  IconSize,
  leitnerTextColor,
  MaxScale,
  PRESSED_OPACITY,
  Radius,
  SECTION_TITLE_STYLE,
  Spacing,
  Type,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getLessonLines, getLessonPage, type LessonLine, type LessonPage } from '@/services/db';
import { hasNativeInput } from '@/services/nativeInput';
import type { Word } from '@/types/kanji';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import { MNN_LESSONS, getPattern, lessonPatterns, patternTitleParts } from '@/utils/grammarPatterns';
import { lessonListName } from '@/utils/lessonPage';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

const PRESET = COURSE_PRESETS[0];

/**
 * A Minna no Nihongo lesson on one page (docs/lesson-and-speaking.md 2): the summary, its grammar (a tap opens the
 * refresher), its words with what is known, the kanji of those words the learner has started (with their writing
 * status), and lines that use its grammar (loaded after the rest: they take a moment), the learner's notes lines first. Words come from the course
 * preset, from the learner's lesson notes (each with its example line under it) and from the lesson's list, which is linked when its word table is added from a photo. Starts things: review the words, practise the kanji, add the word table.
 */
export default function LessonPageScreen() {
  const { n } = useLocalSearchParams<{ n: string }>();
  const lesson = Number(n);
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [page, setPage] = useState<LessonPage | null>(null);
  // The lines take longest (a corpus search per pattern), so the page shows first and they follow.
  const [lineSet, setLineSet] = useState<{ lesson: number; lines: LessonLine[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const valid = Number.isInteger(lesson) && lesson >= 1 && lesson <= MNN_LESSONS;

  // Again on focus: the word table added from a photo, words marked known and kanji written all change the page.
  useFocusEffect(
    useCallback(() => {
      if (!valid) return;
      let active = true;
      getLessonPage(lesson, undefined, { lines: false })
        .then((loaded) => {
          if (!active) return;
          setPage(loaded);
          setError(null);
        })
        .catch((e: unknown) => {
          if (active) setError(e instanceof Error ? e.message : String(e));
        });
      return () => {
        active = false;
      };
    }, [lesson, valid]),
  );

  const current = page?.lesson === lesson ? page : null;
  const hasPage = current !== null;
  // ‹ › step in place: the previous page stays (dimmed) until the next one arrives.
  const view = current ?? page;
  const viewLesson = view?.lesson ?? lesson;
  // The new page arrived: back to the top.
  const arrivedLesson = current?.lesson;
  useEffect(() => {
    if (arrivedLesson !== undefined) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [arrivedLesson]);
  // Once per lesson, not on every focus: they take a moment and don't change with what the learner just did.
  useEffect(() => {
    if (!valid || !hasPage || lineSet?.lesson === lesson) return;
    let active = true;
    getLessonLines(lessonPatterns(lesson), lesson)
      .then((lines) => {
        if (active) setLineSet({ lesson, lines });
      })
      .catch(() => {
        if (active) setLineSet({ lesson, lines: [] });
      });
    return () => {
      active = false;
    };
  }, [valid, hasPage, lesson, lineSet?.lesson]);
  const linesLoaded = lineSet?.lesson === viewLesson;
  const wordIds = useMemo(() => (view?.words ?? []).map((w) => w.word.id), [view]);
  // The word rows show "✓ known" from the word's own `knowledge`, and the notes' example line under the word.
  const rows = useMemo(
    () =>
      (view?.words ?? []).map((w) => ({
        word: { ...w.word, knowledge: w.knowledge } as Word,
        example: w.example === null ? null : rubyPlainText(parseRubyText(w.example)),
      })),
    [view],
  );
  // A line is shown once, though two of the lesson's patterns may both use it; the learner's notes lines come first, then their saved lines.
  const lines = useMemo(() => {
    const seen = new Set<string>();
    const out: LessonLine[] = [];
    const rank = (line: LessonLine) => (line.source === 'notes' ? 0 : line.source === 'saved' ? 1 : 2);
    for (const line of [...(linesLoaded ? (lineSet?.lines ?? []) : [])].sort((a, b) => rank(a) - rank(b))) {
      if (seen.has(line.example.breakdown.text)) continue;
      seen.add(line.example.breakdown.text);
      out.push(line);
    }
    return out;
  }, [linesLoaded, lineSet]);

  if (!valid) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.body, { color: colors.vermilionText }]}>This lesson could not be found.</Text>
      </View>
    );
  }
  if (!view) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: `Lesson ${lesson}` }} />
        {error ? (
          <Text style={[styles.body, { color: colors.vermilionText }]}>{error}</Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  const go = (to: number) => router.setParams({ n: String(to) });
  const openWord = (word: Word) =>
    router.push({ pathname: '/lessons/word/[id]', params: { id: String(word.id), siblings: encodeSiblings(wordIds) } });
  const openSentence = (text: string) => router.push({ pathname: '/lessons/breakdown', params: { text } });
  const reviewWords = (mode: 'meaning' | 'produce' | 'forms') =>
    router.push({ pathname: '/drills/words', params: { lesson: String(viewLesson), mode } });
  const addTable = () =>
    router.push({
      pathname: '/lessons/photo-words',
      params: { lesson: String(viewLesson), listName: view.linkedListName ?? lessonListName(PRESET, viewLesson) },
    });
  const patternJapanese = (id: string) => {
    const pattern = getPattern(id);
    return pattern ? (patternTitleParts(pattern.title).pattern ?? patternTitleParts(pattern.title).gloss) : '';
  };

  const hasWords = view.words.length > 0;
  const hasKanji = view.kanji.length > 0;
  // Words with kanji in them, but none the learner has started: a quiet line instead of an empty section.
  const waitingForKanji = !hasKanji && view.counts.kanjiTotal > 0;
  const hasForms = view.words.some((w) => w.word.conjugation !== null);

  return (
    <>
      <Stack.Screen options={{ title: `Lesson ${viewLesson}` }} />
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: colors.background, opacity: current ? 1 : 0.5 }}
        contentContainerStyle={styles.content}
      >
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Text style={[styles.heroTitle, { color: colors.text }]} accessibilityLabel={`Lesson ${viewLesson}`} maxFontSizeMultiplier={MaxScale.display}>
              第{viewLesson}課
            </Text>
            <Text style={[styles.summary, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
              {view.summary}
            </Text>
          </View>
          <View style={styles.heroButtons}>
            <StepButton direction="previous" disabled={lesson <= 1} onPress={() => go(lesson - 1)} />
            <StepButton direction="next" disabled={lesson >= MNN_LESSONS} onPress={() => go(lesson + 1)} />
          </View>
        </View>

        {hasWords || hasKanji ? (
          <View style={styles.actions}>
            {hasWords ? (
              <FilledButton
                label="Review these words"
                icon={BookOpenCheck}
                variant="outline"
                onPress={() => reviewWords('meaning')}
                style={styles.action}
              />
            ) : null}
            {hasKanji ? (
              <FilledButton
                label="Practise writing"
                icon={Pencil}
                variant="outline"
                onPress={() => router.push({ pathname: '/session', params: { source: `lesson:${viewLesson}` } })}
                style={styles.action}
              />
            ) : null}
          </View>
        ) : null}

        <Section title="Grammar">
          {view.patterns.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>This lesson has no grammar points in the app.</Text>
          ) : (
            view.patterns.map((pattern, i) => {
              const { pattern: japanese, gloss } = patternTitleParts(pattern.title);
              return (
                <Pressable
                  key={pattern.id}
                  onPress={() => setOpen(pattern.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${pattern.title}: ${pattern.meaning}`}
                  style={({ pressed }) => [
                    styles.pattern,
                    i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
                    { opacity: pressed ? PRESSED_OPACITY : 1 },
                  ]}
                >
                  <View style={styles.patternHead}>
                    <Text style={[japanese ? styles.patternJapanese : styles.patternLatin, { color: colors.text }]}>
                      {japanese ?? gloss}
                    </Text>
                    <Text style={[styles.patternMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
                      {japanese && gloss ? `${gloss} · ${pattern.meaning}` : pattern.meaning}
                    </Text>
                  </View>
                  {pattern.points.map((point) => (
                    <Text key={point} style={[styles.point, { color: colors.textSecondary }]}>
                      {`· ${point}`}
                    </Text>
                  ))}
                </Pressable>
              );
            })
          )}
        </Section>

        <Section title={hasWords ? `Words · ${view.words.length}` : 'Words'}>
          {hasWords ? (
            <>
              {hasForms ? (
                <View style={styles.actions}>
                  <FilledButton
                    label="English to Japanese"
                    icon={Languages}
                    variant="outline"
                    size="small"
                    onPress={() => reviewWords('produce')}
                    style={styles.action}
                  />
                  <FilledButton
                    label="Forms"
                    icon={Shapes}
                    variant="outline"
                    size="small"
                    onPress={() => reviewWords('forms')}
                    style={styles.action}
                  />
                </View>
              ) : null}
              <View>
                {rows.map(({ word, example }) => (
                  <WordListRow
                    key={word.id}
                    word={word}
                    onPress={openWord}
                    flat
                    footer={
                      example ? (
                        // The notes' example for the word: quiet, a tap breaks it down like a notes line (as written: its spaces help the breakdown).
                        <Pressable
                          onPress={() => openSentence(example)}
                          accessibilityRole="button"
                          accessibilityLabel={`Example from your notes: ${example}`}
                          accessibilityHint="Opens its breakdown"
                          style={({ pressed }) => [styles.wordExample, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                        >
                          <Text style={[styles.wordExampleText, { color: colors.textSecondary }]}>{example}</Text>
                        </Pressable>
                      ) : undefined
                    }
                  />
                ))}
              </View>
            </>
          ) : (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              {view.linkedListName && !view.list
                ? `The list “${view.linkedListName}” is not in your lists any more.`
                : 'No words for this lesson yet.'}
              {hasNativeInput ? ' Add its word table from a photo to collect them here.' : ''}
            </Text>
          )}
          {view.missing.length > 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              Not in the dictionary: {view.missing.join(', ')}
            </Text>
          ) : null}
          {hasNativeInput ? (
            <FilledButton
              label={view.list ? 'Add words from a photo' : 'Add the lesson’s word table'}
              icon={ScanText}
              variant="outline"
              onPress={addTable}
            />
          ) : null}
          {view.list ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Also from your list “{view.list.name}” ({view.list.wordCount}).
            </Text>
          ) : null}
        </Section>

        {waitingForKanji ? (
          <Section title="Kanji">
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              Kanji from the words of this lesson appear here once you have started them.
            </Text>
          </Section>
        ) : null}

        {hasKanji ? (
          <Section title={`Kanji · ${view.kanji.length}`}>
            <View>
              {view.kanji.map(({ kanji, status, statusName }, i) => (
                <Pressable
                  key={kanji.literal}
                  onPress={() => router.push({ pathname: '/kanji/[literal]', params: { literal: kanji.literal } }, { withAnchor: true })}
                  accessibilityRole="button"
                  accessibilityLabel={`${kanji.literal}, ${kanji.meanings[0] ?? ''}, ${statusName}`}
                  style={({ pressed }) => [
                    styles.kanjiRow,
                    i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
                    { opacity: pressed ? PRESSED_OPACITY : 1 },
                  ]}
                >
                  <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                    {kanji.literal}
                  </Text>
                  <Text style={[styles.kanjiMeaning, { color: colors.text }]} numberOfLines={1}>
                    {kanji.meanings[0] ?? ''}
                  </Text>
                  <Text style={[styles.status, { color: leitnerTextColor(status, isDark) }]}>{statusName}</Text>
                </Pressable>
              ))}
            </View>
          </Section>
        ) : null}

        {!linesLoaded && view.patterns.length > 0 ? (
          <Section title="Lines">
            <ActivityIndicator color={colors.indigo} style={styles.linesLoading} />
          </Section>
        ) : null}

        {lines.length > 0 ? (
          <Section title="Lines">
            {lines.map((line) => (
              <View key={line.example.breakdown.text} style={styles.line}>
                <Text style={[styles.lineLabel, { color: colors.textSecondary }]}>
                  {line.source === 'notes' ? 'From your notes' : patternJapanese(line.patternId)}
                  {line.source === 'saved' ? ' · your saved line' : ''}
                </Text>
                {/* Every line, the notes' too (they are not saved lines), opens its breakdown. */}
                <ExampleBlock example={line.example} onOpen={openSentence} />
              </View>
            ))}
          </Section>
        ) : null}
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

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.xl,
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
  heroTitle: {
    fontFamily: Fonts.kanjiBold,
    fontSize: 44,
    lineHeight: 54,
  },
  summary: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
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
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: '45%',
  },
  linesLoading: {
    alignSelf: 'flex-start',
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 18,
  },
  pattern: {
    gap: Spacing.xs,
    paddingVertical: Spacing.sm + 2,
  },
  patternHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.md,
  },
  patternJapanese: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 28,
    flexShrink: 0,
    maxWidth: '45%',
  },
  patternLatin: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    maxWidth: '45%',
  },
  patternMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  point: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  kanjiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  literal: {
    width: 48,
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    lineHeight: 40,
    textAlign: 'center',
  },
  kanjiMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  status: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  line: {
    gap: 2,
  },
  wordExample: {
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm + 4,
  },
  wordExampleText: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  lineLabel: {
    ...SECTION_TITLE_STYLE,
  },
});
