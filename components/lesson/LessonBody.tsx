import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { GrammarSheet } from '@/components/GrammarSheet';
import { GrammarPart } from '@/components/lesson/GrammarPart';
import { KanjiPart } from '@/components/lesson/KanjiPart';
import { LessonChooser } from '@/components/lesson/LessonChooser';
import { LessonHead } from '@/components/lesson/LessonHead';
import { LinesPart } from '@/components/lesson/LinesPart';
import { useLessonData } from '@/components/lesson/useLessonData';
import { WordsPart } from '@/components/lesson/WordsPart';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { ReadingColumn, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { MNN_LESSONS } from '@/utils/grammarPatterns';
import { LESSON_PAGE_PARTS, type LessonPagePart } from '@/utils/lessonPage';

/** The control's widest on iPad: four parts side by side, not stretched across the whole page. */
const PARTS_MAX_WIDTH = 480;

interface LessonBodyProps {
  /** The lesson asked for. */
  lesson: number;
  part: LessonPagePart;
  onPart: (part: LessonPagePart) => void;
  /** Show another lesson (the chooser); never writes the learner's lesson. */
  onChoose: (lesson: number) => void;
  /** The learner's lesson; undefined until the settings are read. */
  mine: number | null | undefined;
  onSetLesson: (lesson: number) => void;
}

/**
 * One Minna no Nihongo lesson (docs/lesson-and-speaking.md 2), for the Lessons tab and `/lessons/[n]`: its head, then
 * four parts, one shown at a time under tabs that stick to the top: Grammar, Words, Kanji and Lines. Words come from
 * the course preset, the learner's lesson notes and the lesson's list. While another lesson loads, the one on screen
 * stays, dimmed, and everything on it acts on that lesson.
 */
export function LessonBody({ lesson, part, onPart, onChoose, mine, onSetLesson }: LessonBodyProps) {
  const { colors } = useTheme();
  const valid = Number.isInteger(lesson) && lesson >= 1 && lesson <= MNN_LESSONS;
  const data = useLessonData(lesson, part, valid);
  const [open, setOpen] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  // The "Show all" of a line group the learner opened, keyed `lesson:group`, so another lesson starts from its
  // defaults; kept while the screen is open, not a setting.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const scroll = useRef<ScrollViewInstance>(null);
  // Where the page is scrolled and where the tabs sit in it: a new part starts at its top, under them.
  const scrollY = useRef(0);
  const partsY = useRef(0);

  // A new lesson arrived: back to the top.
  const arrived = data.current ? lesson : undefined;
  useEffect(() => {
    if (arrived !== undefined) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [arrived]);

  if (!valid) return <EmptyView text="This lesson could not be found." />;
  if (data.error) return <ErrorView text={`This lesson didn’t load. ${data.error}`} onRetry={data.retry} />;
  const view = data.view;
  if (!view) return <LoadingView />;

  const choosePart = (next: LessonPagePart) => {
    // Scrolled past the tabs: the new part starts at its top, the tabs still at the top of the screen.
    if (scrollY.current > partsY.current) scroll.current?.scrollTo({ y: partsY.current, animated: false });
    onPart(next);
  };

  return (
    <>
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: colors.background, opacity: data.current ? 1 : 0.5 }}
        contentContainerStyle={styles.content}
        // The tabs (the second child) stick to the top once the head has scrolled away.
        stickyHeaderIndices={[1]}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={64}
      >
        <LessonHead lesson={view.lesson} mine={mine} onChoose={() => setChoosing(true)} onSetLesson={() => onSetLesson(view.lesson)} />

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

        {/* The grammar rows carry their own space under the tabs; the other parts open with a heading. */}
        <View style={part !== 'grammar' && styles.opening}>
          {part === 'grammar' ? (
            <GrammarPart lesson={view.lesson} patterns={view.patterns} onOpen={setOpen} />
          ) : part === 'words' ? (
            <WordsPart view={view} />
          ) : part === 'kanji' ? (
            <KanjiPart view={view} />
          ) : (
            <LinesPart
              view={view}
              loaded={data.linesLoaded}
              lines={data.lines}
              songLines={data.songLines}
              failed={data.linesFailed}
              retrying={data.linesRetrying}
              onRetry={data.retryLines}
              isOpen={(group) => toggled[`${view.lesson}:${group}`] ?? false}
              toggle={(group) => setToggled((t) => ({ ...t, [`${view.lesson}:${group}`]: !t[`${view.lesson}:${group}`] }))}
            />
          )}
        </View>
      </ScrollView>
      <GrammarSheet patternId={open} onClose={() => setOpen(null)} />
      <LessonChooser visible={choosing} shown={lesson} mine={mine} onPick={onChoose} onClose={() => setChoosing(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  parts: {
    marginHorizontal: -Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  opening: {
    paddingTop: Spacing.sm,
  },
  partsControl: {
    maxWidth: PARTS_MAX_WIDTH,
  },
});
