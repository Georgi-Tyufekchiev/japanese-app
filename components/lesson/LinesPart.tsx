import { useRouter } from 'expo-router';
import { Fragment, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ExampleBlock } from '@/components/ExampleBlock';
import { FilledButton } from '@/components/FilledButton';
import type { LineKinds } from '@/components/lesson/useLessonData';
import { ShowAllToggle } from '@/components/lesson/ShowAllToggle';
import { SongLineRow } from '@/components/lesson/SongLineRow';
import { FadeIn } from '@/components/Motion';
import { RubyText } from '@/components/RubyText';
import { SectionTitle } from '@/components/SectionTitle';
import { Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import type { LessonLine, LessonPage } from '@/services/db';
import { getPattern } from '@/utils/grammarPatterns';
import { LESSON_LINES_SHOWN, lessonLineGroups } from '@/utils/lessonPage';
import { patternHeading } from '@/utils/patternHeadings';
import { stripRuby } from '@/utils/ruby';
import type { SongPatternLine } from '@/utils/songPatternLines';

interface LinesPartProps {
  view: LessonPage;
  loaded: boolean;
  lines: readonly LessonLine[];
  songLines: readonly SongPatternLine[];
  /** Which kind of line the last read failed for; what was read before stays. */
  failed: LineKinds;
  /** A kind with nothing to show is being read again. */
  retrying: boolean;
  onRetry: () => void;
  /** Whether a group's "Show all" is open, and opening or closing it. */
  isOpen: (group: string) => boolean;
  toggle: (group: string) => void;
}

/** A group's heading: the pattern it shows, with its readings. */
function PatternTitle({ id }: { id: string }) {
  const { colors } = useTheme();
  const pattern = getPattern(id);
  if (!pattern) return null;
  const { japanese, english } = patternHeading(pattern);
  return japanese ? (
    <View accessibilityRole="header" accessible accessibilityLabel={`${stripRuby(japanese)}, ${english}`}>
      <RubyText text={japanese} fontSize={Type.xl} />
      <Text style={[styles.note, { color: colors.textSecondary }]}>{english}</Text>
    </View>
  ) : (
    <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
      {english}
    </Text>
  );
}

/** The lines past the first few fade in as "Show all" opens them (at once with Reduce Motion). */
const revealed = (index: number, key: string, row: React.ReactNode) =>
  index < LESSON_LINES_SHOWN ? <View key={key}>{row}</View> : <FadeIn key={key}>{row}</FadeIn>;

/**
 * A lesson's lines: the learner's notes, then their songs, then saved lines and corpus sentences under each pattern,
 * the first few of each group shown. A line is shown once, though two patterns may both use it (`lessonLineGroups`).
 */
export function LinesPart({ view, loaded, lines, songLines, failed, retrying, onRetry, isOpen, toggle }: LinesPartProps) {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const groups = useMemo(() => lessonLineGroups(lines, view.patterns.map((p) => p.id)), [lines, view]);

  const spinner = <ActivityIndicator color={colors.indigo} style={styles.loading} accessibilityLabel="Loading" />;
  if (!loaded) return spinner;
  const failure =
    failed.lines || failed.songs ? (
      <View style={styles.failure}>
        <Text style={[styles.note, { color: colors.text }]} accessibilityLiveRegion="polite">
          {!failed.lines ? 'The lines from your songs didn’t load.' : failed.songs ? 'The lines didn’t load.' : 'Lines outside your songs didn’t load.'}
        </Text>
        <FilledButton label="Try again" variant="outline" size="small" onPress={onRetry} />
      </View>
    ) : retrying ? (
      spinner
    ) : null;
  if (groups.length === 0 && songLines.length === 0) {
    return failure ?? <Text style={[styles.note, { color: colors.textSecondary }]}>No lines for this lesson yet.</Text>;
  }

  const openSentence = (text: string) => router.push(routes.breakdown(text));
  const toggleRow = (key: string, total: number) =>
    total > LESSON_LINES_SHOWN ? (
      <ShowAllToggle expanded={isOpen(key)} onToggle={() => toggle(key)} more={`Show all ${total}`} />
    ) : null;

  const songs =
    songLines.length > 0 ? (
      <View>
        <SectionTitle>In your songs</SectionTitle>
        {songLines.slice(0, isOpen('songs') ? undefined : LESSON_LINES_SHOWN).map((line, i) =>
          revealed(
            i,
            line.key,
            <SongLineRow line={line} onPress={() => router.push({ pathname: '/reels', params: { songId: line.slug, line: String(line.line) } })} />,
          ),
        )}
        {toggleRow('songs', songLines.length)}
      </View>
    ) : null;
  const hasNotes = groups[0]?.patternId === null;

  return (
    <View style={styles.part}>
      {failure}
      {hasNotes ? null : songs}
      {groups.map((group) => {
        const block = (
          <View>
            {group.patternId === null ? <SectionTitle>From your notes</SectionTitle> : <PatternTitle id={group.patternId} />}
            {group.lines.slice(0, isOpen(group.key) ? undefined : LESSON_LINES_SHOWN).map((line, i) =>
              revealed(
                i,
                line.example.breakdown.text,
                <>
                  {line.source === 'saved' && !line.example.savedKey ? <Text style={[styles.source, { color: colors.textSecondary }]}>Your saved line</Text> : null}
                  {/* Every line, the notes' too (they are not saved lines), opens its breakdown. */}
                  <ExampleBlock example={line.example} onOpen={openSentence} />
                </>,
              ),
            )}
            {toggleRow(group.key, group.lines.length)}
          </View>
        );
        // The learner's own lines first: the notes', then the songs'.
        return (
          <Fragment key={group.key}>
            {block}
            {group.patternId === null ? songs : null}
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  part: {
    gap: Spacing.lg,
  },
  failure: {
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  loading: {
    alignSelf: 'flex-start',
  },
  note: {
    ...TextStyles.rowDetail,
  },
  title: {
    ...TextStyles.sectionTitle,
  },
  source: {
    ...TextStyles.meta,
    marginTop: Spacing.sm,
  },
});
