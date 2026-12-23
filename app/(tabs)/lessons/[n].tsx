import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpenCheck, Languages, Pencil, ScanText, Shapes, TextCursorInput } from 'lucide-react-native';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { ExampleBlock } from '@/components/ExampleBlock';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { ShowAllToggle } from '@/components/lesson/ShowAllToggle';
import { SongLineRow } from '@/components/lesson/SongLineRow';
import { StepButton } from '@/components/lesson/StepButton';
import { FadeIn } from '@/components/Motion';
import { Section } from '@/components/Section';
import { RubyNote } from '@/components/RubyNote';
import { SegmentedControl } from '@/components/SegmentedControl';
import { WordListRow } from '@/components/WordListRow';
import { encodeSiblings } from '@/components/WordSwiper';
import {
  Fonts,
  leitnerTextColor,
  MaxScale,
  PRESSED_OPACITY,
  SECTION_TITLE_STYLE,
  Spacing,
  Type,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getLessonLines, getLessonPage, type LessonLine, type LessonPage } from '@/services/db';
import { getGrammarDrillReady } from '@/services/db/grammarDrill';
import { getSongPatternLines } from '@/services/db/songPatternLines';
import { hasNativeInput } from '@/services/nativeInput';
import type { Word } from '@/types/kanji';
import { formsCode } from '@/utils/conjugation';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import { MNN_LESSONS, getPattern, lessonPatterns, patternTitleParts } from '@/utils/grammarPatterns';
import {
  LESSON_LINES_SHOWN,
  LESSON_PAGE_PARTS,
  lessonGroupCount,
  lessonLineGroups,
  lessonListName,
  lessonPagePart,
  lessonWordGroups,
  type LessonPagePart,
} from '@/utils/lessonPage';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import type { SongPatternLine } from '@/utils/songPatternLines';

const PRESET = COURSE_PRESETS[0];

/** The control's widest on iPad: four parts side by side, not stretched across the whole page. */
const PARTS_MAX_WIDTH = 480;

/**
 * A Minna no Nihongo lesson on one page (docs/lesson-and-speaking.md 2): the title, the summary and ‹ ›, then four
 * parts, one shown at a time under a control that sticks to the top (the route's `?part=`, so ‹ › keeps the part and a
 * link can open one): Grammar (each pattern with its refresher points; a tap opens the refresher), Words (by kind,
 * `lessonWordGroups`, the notes words in their kind with their example line under them; review them), Kanji (the
 * kanji of those words the learner has started, with their writing status; practise them) and Lines (the notes lines,
 * the lesson's grammar in the learner's songs, then lines per pattern; loaded after the rest: they take a moment). Words come from the course preset, from the
 * learner's lesson notes and from the lesson's list, which is linked when its word table is added from a photo.
 */
export default function LessonPageScreen() {
  const { n, part: partParam } = useLocalSearchParams<{ n: string; part?: string }>();
  const lesson = Number(n);
  const part = lessonPagePart(partParam);
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [page, setPage] = useState<LessonPage | null>(null);
  // The lines take longest (a corpus search per pattern), so the page shows first and they follow.
  const [lineSet, setLineSet] = useState<{ lesson: number; lines: LessonLine[] } | null>(null);
  // The lesson's grammar in the learner's songs, read when Lines is first open: it takes a moment too.
  const [songSet, setSongSet] = useState<{ lesson: number; lines: SongPatternLine[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // Whether the lesson has a grammar drill (Practise grammar), per lesson; unknown until checked.
  const [drillReady, setDrillReady] = useState<{ lesson: number; ready: boolean } | null>(null);
  // The "Show all" of a line group the learner opened, keyed `lesson:what`, so ‹ › to another lesson starts from its
  // defaults; kept while the screen is open, not a setting.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const scroll = useRef<ScrollViewInstance>(null);
  // Where the page is scrolled and where the parts control sits in it: a new part starts at its top, under the control.
  const scrollY = useRef(0);
  const partsY = useRef(0);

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
  useEffect(() => {
    if (!valid || !hasPage || part !== 'lines' || songSet?.lesson === lesson) return;
    let active = true;
    getSongPatternLines(
      lessonPatterns(lesson).map((p) => p.id),
      lesson,
    )
      .catch(() => [])
      .then((lines) => {
        if (active) setSongSet({ lesson, lines });
      });
    return () => {
      active = false;
    };
  }, [valid, hasPage, part, lesson, songSet?.lesson]);
  const linesLoaded = lineSet?.lesson === viewLesson && songSet?.lesson === viewLesson;
  // Once per lesson too: whether the drill has anything to ask.
  useEffect(() => {
    if (!valid || drillReady?.lesson === lesson) return;
    let active = true;
    getGrammarDrillReady(lesson, PRESET)
      .then((ready) => {
        if (active) setDrillReady({ lesson, ready });
      })
      .catch(() => {
        if (active) setDrillReady({ lesson, ready: false });
      });
    return () => {
      active = false;
    };
  }, [valid, lesson, drillReady?.lesson]);
  const drillKnown = drillReady?.lesson === viewLesson;
  const canDrill = drillKnown && drillReady.ready;
  const wordIds = useMemo(() => (view?.words ?? []).map((w) => w.word.id), [view]);
  // The words by kind, every group open. The word rows show "✓ known" from the word's own `knowledge`, and the
  // notes' example line under the word.
  const wordGroups = useMemo(
    () =>
      lessonWordGroups(view?.words ?? []).map((group) => ({
        ...group,
        rows: group.words.map((w) => ({
          word: { ...w.word, knowledge: w.knowledge } as Word,
          example: w.example === null ? null : rubyPlainText(parseRubyText(w.example)),
        })),
      })),
    [view],
  );
  // A line is shown once, though two of the lesson's patterns may both use it: the notes lines, then per pattern its
  // saved lines and corpus sentences, the first few of each group shown.
  const lineGroups = useMemo(
    () => lessonLineGroups(linesLoaded ? (lineSet?.lines ?? []) : [], (view?.patterns ?? []).map((p) => p.id)),
    [linesLoaded, lineSet, view],
  );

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
  const choosePart = (next: LessonPagePart) => {
    // Scrolled past the control: the new part starts at its top, the control still at the top of the screen.
    if (scrollY.current > partsY.current) scroll.current?.scrollTo({ y: partsY.current, animated: false });
    router.setParams({ part: next });
  };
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
    return pattern ? (patternTitleParts(stripRuby(pattern.title)).pattern ?? patternTitleParts(stripRuby(pattern.title)).gloss) : '';
  };

  const isOpen = (what: string, byDefault: boolean) => toggled[`${viewLesson}:${what}`] ?? byDefault;
  const toggle = (what: string, byDefault: boolean) =>
    setToggled((t) => ({ ...t, [`${viewLesson}:${what}`]: !(t[`${viewLesson}:${what}`] ?? byDefault) }));

  const hasWords = view.words.length > 0;
  const hasKanji = view.kanji.length > 0;
  const hasForms = view.words.some((w) => formsCode(w.word) !== null);

  const grammar =
    view.patterns.length === 0 ? (
      <Text style={[styles.empty, { color: colors.textSecondary }]}>This lesson has no grammar points in the app.</Text>
    ) : (
      <View style={styles.grammarPart}>
        <View style={styles.actionStack}>
          {drillKnown && !canDrill ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>Nothing to practise here yet.</Text>
          ) : null}
          <FilledButton
            label="Practise grammar"
            icon={TextCursorInput}
            color={colors.amber}
            disabled={!canDrill}
            onPress={() => router.push({ pathname: '/grammar-drill', params: { lesson: String(viewLesson) } })}
          />
        </View>
        <View>
          {view.patterns.map((pattern, i) => {
            const { pattern: japanese, gloss } = patternTitleParts(stripRuby(pattern.title));
            return (
              <Pressable
                key={pattern.id}
                onPress={() => setOpen(pattern.id)}
                accessibilityRole="button"
                accessibilityLabel={`${stripRuby(pattern.title)}: ${stripRuby(pattern.meaning)}`}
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
                    {stripRuby(japanese && gloss ? `${gloss} · ${pattern.meaning}` : pattern.meaning)}
                  </Text>
                </View>
                {pattern.points.map((point) => (
                  <RubyNote key={point} text={`· ${point}`} style={[styles.point, { color: colors.textSecondary }]} />
                ))}
              </Pressable>
            );
          })}
        </View>
      </View>
    );

  const words = (
    <>
      {hasWords ? (
        <View style={styles.actionStack}>
          <FilledButton
            label="Review these words"
            icon={BookOpenCheck}
            color={colors.sage}
            onPress={() => reviewWords('meaning')}
          />
          {hasForms ? (
            <View style={styles.actions}>
              <FilledButton
                label="English to Japanese"
                icon={Languages}
                variant="outline"
                size="small"
                color={colors.sage}
                onPress={() => reviewWords('produce')}
                style={styles.action}
              />
              <FilledButton
                label="Forms"
                icon={Shapes}
                variant="outline"
                size="small"
                color={colors.sage}
                onPress={() => reviewWords('forms')}
                style={styles.action}
              />
            </View>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          {view.linkedListName && !view.list
            ? `The list “${view.linkedListName}” is not in your lists any more.`
            : 'No words for this lesson yet.'}
          {hasNativeInput ? ' Add its word table from a photo to collect them here.' : ''}
        </Text>
      )}
      {wordGroups.map((group) => (
        <Section
          key={group.key}
          title={group.title}
          action={
            <Text style={[styles.groupCount, { color: colors.textSecondary }]} numberOfLines={1}>
              {lessonGroupCount(group.words.length, group.toLearn)}
            </Text>
          }
        >
          <View>
            {group.rows.map(({ word, example }) => (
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
        </Section>
      ))}
      {view.missing.length > 0 || hasNativeInput || view.list ? (
        <View style={styles.actionStack}>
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
        </View>
      ) : null}
    </>
  );

  const kanji = hasKanji ? (
    <View style={styles.kanjiPart}>
      <FilledButton
        label="Practise writing"
        icon={Pencil}
        onPress={() => router.push({ pathname: '/session', params: { source: `lesson:${viewLesson}` } })}
      />
      <View>
        {view.kanji.map(({ kanji: k, status, statusName }, i) => (
          <Pressable
            key={k.literal}
            onPress={() => router.push({ pathname: '/kanji/[literal]', params: { literal: k.literal } }, { withAnchor: true })}
            accessibilityRole="button"
            accessibilityLabel={`${k.literal}, ${k.meanings[0] ?? ''}, ${statusName}`}
            style={({ pressed }) => [
              styles.kanjiRow,
              i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
              { opacity: pressed ? PRESSED_OPACITY : 1 },
            ]}
          >
            <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
              {k.literal}
            </Text>
            <Text style={[styles.kanjiMeaning, { color: colors.text }]} numberOfLines={1}>
              {k.meanings[0] ?? ''}
            </Text>
            <Text style={[styles.status, { color: leitnerTextColor(status, isDark) }]}>{statusName}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  ) : (
    <Text style={[styles.empty, { color: colors.textSecondary }]}>
      {view.counts.kanjiTotal > 0
        ? // Words with kanji in them, but none the learner has started.
          'Kanji from the words of this lesson appear here once you have started them.'
        : 'No kanji in this lesson’s words.'}
    </Text>
  );

  const songLines = linesLoaded ? (songSet?.lines ?? []) : [];
  const allSongs = isOpen('lines:songs', false);
  const hasNotes = lineGroups[0]?.patternId === null;
  const inYourSongs =
    songLines.length > 0 ? (
      <View style={[styles.lineGroup, hasNotes && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
        <Text style={[styles.lineGroupTitle, { color: colors.text }]}>In your songs</Text>
        {songLines.slice(0, allSongs ? undefined : LESSON_LINES_SHOWN).map((line, j) => {
          const row = (
            <SongLineRow
              line={line}
              onPress={() => router.push({ pathname: '/reels', params: { songId: line.slug, line: String(line.line) } })}
            />
          );
          return j < LESSON_LINES_SHOWN ? <View key={line.key}>{row}</View> : <FadeIn key={line.key}>{row}</FadeIn>;
        })}
        {songLines.length > LESSON_LINES_SHOWN ? (
          <ShowAllToggle expanded={allSongs} onToggle={() => toggle('lines:songs', false)} more={`Show all ${songLines.length}`} />
        ) : null}
      </View>
    ) : null;

  const lines = !linesLoaded ? (
    <ActivityIndicator color={colors.indigo} style={styles.linesLoading} />
  ) : lineGroups.length === 0 && !inYourSongs ? (
    <Text style={[styles.empty, { color: colors.textSecondary }]}>No lines for this lesson yet.</Text>
  ) : (
    <View>
      {hasNotes ? null : inYourSongs}
      {lineGroups.map((group, i) => {
        const all = isOpen(`lines:${group.key}`, false);
        const shown: LessonLine[] = all ? group.lines : group.lines.slice(0, LESSON_LINES_SHOWN);
        const block = (
          <View
            key={group.key}
            style={[styles.lineGroup, (i > 0 || (!hasNotes && inYourSongs !== null)) && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
          >
            <Text style={[styles.lineGroupTitle, { color: colors.text }]}>
              {group.patternId === null ? 'From your notes' : patternJapanese(group.patternId)}
            </Text>
            {shown.map((line, j) => {
              const row = (
                <View style={styles.line}>
                  {line.source === 'saved' ? (
                    <Text style={[styles.lineLabel, { color: colors.textSecondary }]}>Your saved line</Text>
                  ) : null}
                  {/* Every line, the notes' too (they are not saved lines), opens its breakdown. */}
                  <ExampleBlock example={line.example} onOpen={openSentence} />
                </View>
              );
              // Lines past the first few fade in as "Show all" opens them (at once with Reduce Motion).
              return j < LESSON_LINES_SHOWN ? (
                <View key={line.example.breakdown.text}>{row}</View>
              ) : (
                <FadeIn key={line.example.breakdown.text}>{row}</FadeIn>
              );
            })}
            {group.lines.length > LESSON_LINES_SHOWN ? (
              <ShowAllToggle
                expanded={all}
                onToggle={() => toggle(`lines:${group.key}`, false)}
                more={`Show all ${group.lines.length}`}
              />
            ) : null}
          </View>
        );
        // The learner's own lines first: the notes', then the songs'.
        return group.patternId === null ? (
          <Fragment key={group.key}>
            {block}
            {inYourSongs}
          </Fragment>
        ) : (
          block
        );
      })}
    </View>
  );

  const content = { grammar, words, kanji, lines }[part];

  return (
    <>
      <Stack.Screen options={{ title: `Lesson ${viewLesson}` }} />
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: colors.background, opacity: current ? 1 : 0.5 }}
        contentContainerStyle={styles.content}
        // The parts control (the second child) sticks to the top once the title has scrolled away.
        stickyHeaderIndices={[1]}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={64}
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

        {/* Opaque and edge to edge, so the part scrolling under it never shows through. */}
        <View
          style={[styles.parts, { backgroundColor: colors.background }]}
          onLayout={(e) => {
            partsY.current = e.nativeEvent.layout.y;
          }}
        >
          <SegmentedControl
            segments={LESSON_PAGE_PARTS}
            selected={part}
            onSelect={choosePart}
            accessibilityLabel="Lesson parts"
            style={styles.partsControl}
          />
        </View>

        <View style={styles.part}>{content}</View>
      </ScrollView>
      <GrammarSheet patternId={open} onClose={() => setOpen(null)} />
    </>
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
    gap: Spacing.md,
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
    gap: Spacing.sm,
  },
  parts: {
    marginHorizontal: -Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  partsControl: {
    maxWidth: PARTS_MAX_WIDTH,
  },
  part: {
    gap: Spacing.xl,
  },
  grammarPart: {
    gap: Spacing.md,
  },
  kanjiPart: {
    gap: Spacing.md,
  },
  actionStack: {
    gap: Spacing.sm,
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
  groupCount: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontVariant: ['tabular-nums'],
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
  lineGroup: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  lineGroupTitle: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 24,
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
