import { recordFeatureOpen } from '@/services/learningActivity';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChangeSentence } from '@/components/ChangeSentence';
import { transformations } from '@/utils/transformations';
import { ActionBar } from '@/components/ActionBar';
import { AudioButton } from '@/components/AudioButton';
import { BilingualRow } from '@/components/BilingualRow';
import { TextLink } from '@/components/drills/drillPieces';
import { ExampleBlock } from '@/components/ExampleBlock';
import { FilledButton } from '@/components/FilledButton';
import { GrammarDiagram } from '@/components/GrammarDiagram';
import { GrammarPractice } from '@/components/GrammarPractice';
import { ListRow } from '@/components/ListRow';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { EmptyView } from '@/components/StateView';
import { Fonts, IconSize, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useMyLesson } from '@/hooks/useMyLesson';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getPatternExamples, getPatternInHistory, getPatternInSavedLines, type PatternExample } from '@/services/db';
import { diagramFor } from '@/utils/grammarDiagrams';
import { patternPracticeLesson } from '@/utils/grammarDrillView';
import { getPattern, patternNeighbours, type GrammarPattern } from '@/utils/grammarPatterns';
import { patternHeading, type PatternHeading } from '@/utils/patternHeadings';
import { referencePageFor } from '@/utils/referencePages';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { workbook } from '@/utils/workbook';

/** Past this many characters a heading is drawn a size down, so it keeps to two lines or so. */
const LONG_HEADING = 10;

interface Loaded {
  id: string;
  corpus: PatternExample[];
  mine: PatternExample[];
  saved: PatternExample[];
}

/**
 * One grammar pattern, reading first: its heading in Japanese with the English under it, the example, how it is built,
 * what to keep in mind, the lines the learner saved and broke down, corpus sentences, and the patterns before and after
 * it in the course. Its workbook exercises start from the bar at the bottom.
 */
export default function GrammarPatternScreen() {
  const { id: routeId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const pattern = getPattern(routeId);
  const id = pattern?.id ?? routeId;
  const mine = useMyLesson();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [practising, setPractising] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const practiceOpen = practising === id;
  const reading = !practiceOpen && changing !== id;

  useEffect(() => {
    if (!pattern) return;
    let active = true;
    Promise.all([
      getPatternExamples(pattern, 12).catch(() => []),
      getPatternInHistory(pattern).catch(() => []),
      getPatternInSavedLines(pattern).catch(() => []),
    ])
      .then(([corpus, mine, saved]) => {
        if (active) setLoaded({ id: pattern.id, corpus, mine, saved });
      });
    return () => {
      active = false;
    };
  }, [pattern]);

  if (!pattern) return <EmptyView text="This pattern could not be found." />;

  const examples = loaded?.id === pattern.id ? loaded : null;
  const exampleText = rubyPlainText(parseRubyText(pattern.example.ja));
  const openSentence = (text: string) => router.push(routes.breakdown(text));
  const heading = patternHeading(pattern);
  // The meaning, unless the heading's English already says it.
  const meaning = stripRuby(pattern.meaning).toLowerCase() === heading.english.toLowerCase() ? null : pattern.meaning;
  const reference = referencePageFor(pattern.id);
  const diagram = diagramFor(pattern.id);
  const { previous, next } = patternNeighbours(pattern.id);
  // Previous / Next replace this page, so stepping through a lesson doesn't pile up the stack.
  const go = (to: GrammarPattern) => router.replace(routes.pattern(to.id));
  const lesson = pattern.mnn;
  // The sheet's rule, at the learner's lesson when that is later.
  const practise = patternPracticeLesson(pattern.id, lesson, mine, workbook);

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: lesson !== null ? `Lesson ${lesson}` : `N${pattern.level}` }} />
      {/* A new pattern (Previous, Next) starts at its own top. */}
      <ScrollView key={pattern.id} contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <Heading heading={heading} label={stripRuby(pattern.title)} />
          {meaning ? <RubyNote text={meaning} style={[styles.secondary, { color: colors.textSecondary }]} /> : null}
          <Text style={[styles.place, { color: colors.textSecondary }]}>{`N${pattern.level} · ${pattern.group}`}</Text>
        </View>

        <View style={[styles.example, styles.rule, { borderTopColor: colors.border }]}>
          <View style={styles.exampleRow}>
            <RubyText text={pattern.example.ja} fontSize={Type.xl} style={styles.exampleText} />
            <AudioButton text={exampleText} size={IconSize.md} label="Read the example aloud" box={44} />
          </View>
          <Text style={[styles.secondary, { color: colors.textSecondary }]}>{pattern.example.en}</Text>
          <TextLink label="Break it down" onPress={() => openSentence(exampleText)} />
        </View>

        <View style={[styles.rule, { borderTopColor: colors.border }]}>
          <Section title="How it works">
            <RubyNote text={pattern.formation} style={[styles.body, { color: colors.text }]} />
            <RubyNote text={pattern.note} style={[styles.secondary, { color: colors.textSecondary }]} />
          </Section>
        </View>

        {diagram ? (
          <Section title={diagram.title}>
            <GrammarDiagram diagram={diagram} highlight={pattern.id} />
          </Section>
        ) : null}

        {pattern.points.length > 0 ? (
          <Section title="Notes">
            {pattern.points.map((point) => (
              <RubyNote key={point} text={point} style={[styles.body, { color: colors.text }]} />
            ))}
          </Section>
        ) : null}

        {pattern.notes.length > 0 ? (
          <Section title="Good to know">
            {pattern.notes.map((note) => (
              <RubyNote key={note} text={note} style={[styles.body, { color: colors.text }]} />
            ))}
          </Section>
        ) : null}

        {reference ? (
          <Section title="See also">
            <ListRow title={reference.title} last onPress={() => router.push(routes.reference(reference))} />
          </Section>
        ) : null}

        {!examples ? <ActivityIndicator style={styles.loading} color={colors.indigo} /> : null}

        {!practiceOpen && transformations[pattern.id] ? (
          <ChangeSentence
            key={`changes-${pattern.id}`}
            items={transformations[pattern.id]!}
            onOpenChange={(open) => {
              if (open) recordFeatureOpen('sentenceChanges');
              setChanging(open ? pattern.id : null);
            }}
            onBreakdown={openSentence}
          />
        ) : null}

        {examples && changing !== id ? (
          <GrammarPractice
            key={`examples-${pattern.id}`}
            examples={examples.corpus.filter((e) => e.breakdown.text !== exampleText)}
            open={practiceOpen}
            onOpenChange={(open) => {
              if (open) recordFeatureOpen('examples');
              setPractising(open ? pattern.id : null);
            }}
            onBreakdown={openSentence}
          />
        ) : null}

        {examples && reading && examples.saved.length > 0 ? (
          <Section title="Saved">
            {examples.saved.map((example) => (
              <ExampleBlock key={example.savedKey ?? example.breakdown.text} example={example} onOpen={openSentence} />
            ))}
          </Section>
        ) : null}

        {examples && reading && examples.mine.length > 0 ? (
          <Section title="Your sentences">
            {examples.mine.map((example) => (
              <ExampleBlock key={example.savedKey ?? example.breakdown.text} example={example} onOpen={openSentence} />
            ))}
          </Section>
        ) : null}

        {examples && examples.corpus.length > 0 && reading ? (
          <Section title="Real sentences">
            {examples.corpus.slice(0, expanded === id ? undefined : 5).map((example) => (
              <ExampleBlock key={example.savedKey ?? example.breakdown.text} example={example} onOpen={openSentence} />
            ))}
            {examples.corpus.length > 5 ? (
              <TextLink label={expanded === id ? 'Show fewer examples' : 'Show more examples'} onPress={() => setExpanded(expanded === id ? null : id)} />
            ) : null}
            <Text style={[styles.attribution, { color: colors.textSecondary }]}>
              Tanaka Corpus / Tatoeba (CC BY). Highlighted: where the pattern appears.
            </Text>
          </Section>
        ) : null}

        {previous || next ? (
          <View style={[styles.neighbours, { borderTopColor: colors.border }]}>
            {previous ? <Neighbour pattern={previous} side="Previous" current={pattern} onPress={go} last={!next} /> : null}
            {next ? <Neighbour pattern={next} side="Next" current={pattern} onPress={go} last /> : null}
          </View>
        ) : null}
      </ScrollView>
      {practise !== null ? (
        <ActionBar>
          <FilledButton
            label="Practise this pattern"
            onPress={() => router.push({ pathname: '/grammar-drill', params: { lesson: practise, mode: 'pattern', pattern: pattern.id } })}
          />
        </ActionBar>
      ) : null}
    </View>
  );
}

/**
 * The pattern's Japanese, large, with its English under it (a title in English alone is the heading itself). The
 * alternatives wrap whole, so a word isn't split while there is room for it on the next line.
 */
function Heading({ heading, label }: { heading: PatternHeading; label: string }) {
  const { colors } = useTheme();
  const { japanese, english } = heading;
  const size = japanese && rubyPlainText(parseRubyText(japanese)).length > LONG_HEADING ? Type.xxl : TextStyles.jpLead.fontSize;
  const parts = japanese?.split('・') ?? [];
  return (
    <View style={styles.title} accessible accessibilityRole="header" accessibilityLabel={label}>
      {japanese ? (
        <>
          <View style={styles.parts}>
            {parts.map((part, index) => (
              <RubyText key={part} text={index < parts.length - 1 ? `${part}・` : part} fontSize={size} />
            ))}
          </View>
          <RubyNote text={english} style={[styles.english, { color: colors.text }]} />
        </>
      ) : (
        <Text style={[styles.plainTitle, { color: colors.text }]}>{english}</Text>
      )}
    </View>
  );
}

/** A plain row to the pattern before or after, its new lesson named where it changes. */
function Neighbour({
  pattern,
  side,
  current,
  onPress,
  last,
}: {
  pattern: GrammarPattern;
  side: 'Previous' | 'Next';
  current: GrammarPattern;
  onPress: (pattern: GrammarPattern) => void;
  last: boolean;
}) {
  const { japanese, english } = patternHeading(pattern);
  const lesson = pattern.mnn !== null && pattern.mnn !== current.mnn ? `Lesson ${pattern.mnn}` : null;
  const line = [side, lesson, english].filter(Boolean).join(' · ');
  return (
    <BilingualRow
      japanese={japanese}
      english={line}
      onPress={() => onPress(pattern)}
      last={last}
      accessibilityLabel={`${side}: ${stripRuby(pattern.title)}`}
    />
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  heading: {
    gap: Spacing.xs,
  },
  title: {
    gap: Spacing.xs,
    alignItems: 'flex-start',
  },
  parts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  plainTitle: {
    ...TextStyles.title,
  },
  english: {
    ...TextStyles.sectionTitle,
  },
  place: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  rule: {
    paddingTop: Spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  example: {
    gap: Spacing.xs,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  exampleText: {
    flex: 1,
  },
  body: {
    ...TextStyles.body,
  },
  secondary: {
    ...TextStyles.body,
  },
  loading: {
    paddingVertical: Spacing.md,
  },
  attribution: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  neighbours: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
