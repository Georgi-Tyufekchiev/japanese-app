import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { StepButton } from '@/components/lesson/StepButton';
import { ListRow } from '@/components/ListRow';
import { SectionTitle } from '@/components/SectionTitle';
import { Radius, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { MNN_LESSONS } from '@/utils/grammarPatterns';
import { lessonBook, lessonHeading } from '@/utils/lessonHeadings';

interface LessonChooserProps {
  visible: boolean;
  /** The lesson on screen. */
  shown: number;
  mine: number | null | undefined;
  onPick: (lesson: number) => void;
  onClose: () => void;
}

const LESSONS = Array.from({ length: MNN_LESSONS }, (_, i) => i + 1);

/** How far below the top of the list the lesson on screen sits, so the one before it shows too. */
const ABOVE = 72;

/**
 * The sheet behind "Lesson 11 ⌄": previous and next for stepping (the sheet stays, the page follows), then every
 * lesson as a row under its book. It opens scrolled to the lesson on screen. Choosing a lesson only shows it.
 */
export function LessonChooser({ visible, shown, mine, onPick, onClose }: LessonChooserProps) {
  const { colors } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  // Where each row landed; the sheet's rows mount again each time it opens.
  const rows = useRef<Record<number, number>>({});
  const show = (y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - ABOVE), animated: false });

  useEffect(() => {
    const y = rows.current[shown];
    if (visible && y !== undefined) show(y);
  }, [visible, shown]);

  return (
    <BottomSheet visible={visible} title="Lessons" onClose={onClose}>
      <View style={styles.steps}>
        <StepButton direction="previous" disabled={shown <= 1} onPress={() => onPick(shown - 1)} />
        <Text style={[styles.step, { color: colors.text }]} accessibilityLiveRegion="polite">
          Lesson {shown}
        </Text>
        <StepButton direction="next" disabled={shown >= MNN_LESSONS} onPress={() => onPick(shown + 1)} />
      </View>
      <ScrollView ref={scroll} style={styles.list}>
        {LESSONS.map((lesson) => {
          const book = lessonBook(lesson);
          const selected = lesson === shown;
          return (
            <View
              key={lesson}
              style={styles.inset}
              onLayout={(e) => {
                rows.current[lesson] = e.nativeEvent.layout.y;
                if (selected) show(e.nativeEvent.layout.y);
              }}
            >
              {lesson === 1 || book !== lessonBook(lesson - 1) ? <SectionTitle style={styles.book}>{book}</SectionTitle> : null}
              <ListRow
                title={`Lesson ${lesson}`}
                detail={lessonHeading(lesson) ?? undefined}
                value={lesson === mine ? 'My lesson' : undefined}
                selected={selected}
                last={lesson === MNN_LESSONS || book !== lessonBook(lesson + 1)}
                onPress={() => {
                  onPick(lesson);
                  onClose();
                }}
                style={selected && [styles.selected, { backgroundColor: colors.indigoSoft }]}
              />
            </View>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  steps: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  step: {
    ...TextStyles.rowTitle,
    fontVariant: ['tabular-nums'],
  },
  // Takes what the sheet's height leaves and scrolls inside it.
  list: {
    flexGrow: 0,
    flexShrink: 1,
  },
  book: {
    paddingTop: Spacing.ms,
    paddingBottom: Spacing.xs,
  },
  inset: {
    paddingHorizontal: Spacing.md,
  },
  // The fill reaches past the text, which stays on the margin.
  selected: {
    marginHorizontal: -Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.sm,
  },
});
