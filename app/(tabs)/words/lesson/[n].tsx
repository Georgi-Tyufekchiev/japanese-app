import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpenCheck, ChevronLeft, ChevronRight, Languages, Pencil, ScanText, Shapes } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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
import { getLessonPage, type LessonPage } from '@/services/db';
import { hasNativeInput } from '@/services/nativeInput';
import type { Word } from '@/types/kanji';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import { MNN_LESSONS, getPattern, patternTitleParts } from '@/utils/grammarPatterns';
import { lessonListName } from '@/utils/lessonPage';

const PRESET = COURSE_PRESETS[0];

/**
 * A Minna no Nihongo lesson on one page (docs/lesson-and-speaking.md 2): the summary, its grammar (a tap opens the
 * refresher), its words with what is known, its kanji with their writing status, and lines that use its grammar.
 * Words come from the course preset and from the lesson's list, which is linked when its word table is added from a
 * photo. Starts things: review the words, practise the kanji, add the word table.
 */
export default function LessonPageScreen() {
  const { n } = useLocalSearchParams<{ n: string }>();
  const lesson = Number(n);
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [page, setPage] = useState<LessonPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const valid = Number.isInteger(lesson) && lesson >= 1 && lesson <= MNN_LESSONS;

  // Again on focus: the word table added from a photo, words marked known and kanji written all change the page.
  useFocusEffect(
    useCallback(() => {
      if (!valid) return;
      let active = true;
      getLessonPage(lesson)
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
  const wordIds = useMemo(() => (current?.words ?? []).map((w) => w.word.id), [current]);
  // The word rows show "✓ known" from the word's own `knowledge`.
  const rows = useMemo<Word[]>(() => (current?.words ?? []).map((w) => ({ ...w.word, knowledge: w.knowledge })), [current]);
  // A line is shown once, though two of the lesson's patterns may both use it; the learner's own lines come first.
  const lines = useMemo(() => {
    const seen = new Set<string>();
    const out: NonNullable<typeof current>['lines'] = [];
    for (const line of [...(current?.lines ?? [])].sort((a, b) => Number(b.source === 'saved') - Number(a.source === 'saved'))) {
      if (seen.has(line.example.breakdown.text)) continue;
      seen.add(line.example.breakdown.text);
      out.push(line);
    }
    return out;
  }, [current]);

  if (!valid) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.body, { color: colors.vermilionText }]}>This lesson could not be found.</Text>
      </View>
    );
  }
  if (!current) {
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

  const go = (to: number) => router.replace({ pathname: '/words/lesson/[n]', params: { n: String(to) } });
  const openWord = (word: Word) =>
    router.push({ pathname: '/words/[id]', params: { id: String(word.id), siblings: encodeSiblings(wordIds) } });
  const openSentence = (text: string) => router.push({ pathname: '/words/breakdown', params: { text } });
  const reviewWords = (mode: 'meaning' | 'produce' | 'forms') =>
    router.push({ pathname: '/drills/words', params: { lesson: String(lesson), mode } });
  const addTable = () =>
    router.push({
      pathname: '/words/photo-words',
      params: { lesson: String(lesson), listName: current.linkedListName ?? lessonListName(PRESET, lesson) },
    });
  const patternJapanese = (id: string) => {
    const pattern = getPattern(id);
    return pattern ? (patternTitleParts(pattern.title).pattern ?? patternTitleParts(pattern.title).gloss) : '';
  };

  const hasWords = current.words.length > 0;
  const hasKanji = current.kanji.length > 0;
  const hasForms = current.words.some((w) => w.word.conjugation !== null);

  return (
    <>
      <Stack.Screen options={{ title: `Lesson ${lesson}` }} />
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Text style={[styles.heroTitle, { color: colors.text }]} accessibilityLabel={`Lesson ${lesson}`} maxFontSizeMultiplier={MaxScale.display}>
              第{lesson}課
            </Text>
            <Text style={[styles.summary, { color: colors.textSecondary }]}>{current.summary}</Text>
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
                onPress={() => router.push({ pathname: '/session', params: { source: `lesson:${lesson}` } })}
                style={styles.action}
              />
            ) : null}
          </View>
        ) : null}

        <Section title="Grammar">
          {current.patterns.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>This lesson has no grammar points in the app.</Text>
          ) : (
            current.patterns.map((pattern, i) => {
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

        <Section title={hasWords ? `Words · ${current.words.length}` : 'Words'}>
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
                {rows.map((word) => (
                  <WordListRow key={word.id} word={word} onPress={openWord} flat />
                ))}
              </View>
            </>
          ) : (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              {current.linkedListName && !current.list
                ? `The list “${current.linkedListName}” is not in your lists any more.`
                : 'No words for this lesson yet.'}
              {hasNativeInput ? ' Add its word table from a photo to collect them here.' : ''}
            </Text>
          )}
          {current.missing.length > 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              Not in the dictionary: {current.missing.join(', ')}
            </Text>
          ) : null}
          {hasNativeInput ? (
            <FilledButton
              label={current.list ? 'Add words from a photo' : 'Add the lesson’s word table'}
              icon={ScanText}
              variant="outline"
              onPress={addTable}
            />
          ) : null}
          {current.list ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Also from your list “{current.list.name}” ({current.list.wordCount}).
            </Text>
          ) : null}
        </Section>

        {hasKanji ? (
          <Section title={`Kanji · ${current.kanji.length}`}>
            <View>
              {current.kanji.map(({ kanji, status, statusName }, i) => (
                <Pressable
                  key={kanji.literal}
                  onPress={() => router.push({ pathname: '/kanji/[literal]', params: { literal: kanji.literal } })}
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

        {lines.length > 0 ? (
          <Section title="Lines">
            {lines.map((line) => (
              <View key={line.example.breakdown.text} style={styles.line}>
                <Text style={[styles.lineLabel, { color: colors.textSecondary }]}>
                  {patternJapanese(line.patternId)}
                  {line.source === 'saved' ? ' · your saved line' : ''}
                </Text>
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
  lineLabel: {
    ...SECTION_TITLE_STYLE,
  },
});
