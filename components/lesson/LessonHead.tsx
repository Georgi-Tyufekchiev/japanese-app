import { ChevronDown } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { hasLessonMotif, LessonMotif } from '@/components/lesson/LessonMotif';
import { IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { lessonBook, lessonHeading } from '@/utils/lessonHeadings';

interface LessonHeadProps {
  lesson: number;
  /** The learner's lesson; undefined until the settings are read. */
  mine: number | null | undefined;
  onChoose: () => void;
  onSetLesson: () => void;
}

/** A drawing of 88 pt at most takes this much of a narrow phone's line. */
const NARROW = 360;
/** Past this text size the drawing goes rather than squeeze the heading. */
const LARGE_TEXT = 1.35;

/**
 * The top of a lesson: the lesson chooser, the heading and the lesson's drawing in the margin, and "Set as my lesson"
 * while this is not the learner's. A lesson with no heading says its number as the heading and its book in the chooser,
 * so the number is shown once.
 */
export function LessonHead({ lesson, mine, onChoose, onSetLesson }: LessonHeadProps) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const heading = lessonHeading(lesson);
  const motif = hasLessonMotif(lesson) && fontScale <= LARGE_TEXT;

  return (
    <View>
      <View style={styles.row}>
        <View style={styles.text}>
          <Pressable
            onPress={onChoose}
            accessibilityRole="button"
            accessibilityLabel={heading ? `Lesson ${lesson}, choose a lesson` : `${lessonBook(lesson)}, choose a lesson`}
            style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.linkLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
              {heading ? `Lesson ${lesson}` : lessonBook(lesson)}
            </Text>
            <ChevronDown color={colors.indigoText} size={IconSize.sm} />
          </Pressable>
          <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header" maxFontSizeMultiplier={MaxScale.display}>
            {heading ?? `Lesson ${lesson}`}
          </Text>
        </View>
        {motif ? <LessonMotif lesson={lesson} size={width < NARROW ? 64 : 88} /> : null}
      </View>
      {mine !== undefined && mine !== lesson ? (
        <Pressable
          onPress={onSetLesson}
          accessibilityRole="button"
          accessibilityLabel={`Set lesson ${lesson} as my lesson`}
          style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.linkLabel, { color: colors.indigoText }]}>Set as my lesson</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
  },
  text: {
    flex: 1,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    minHeight: 44,
  },
  linkLabel: {
    ...TextStyles.rowTitle,
    fontWeight: '600',
  },
  // Tucked under the chooser, whose 44 pt target already holds the space.
  heading: {
    ...TextStyles.title,
    marginTop: -Spacing.xs,
  },
});
