import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { ExampleBlock } from '@/components/ExampleBlock';
import { GrammarDiagram } from '@/components/GrammarDiagram';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import {
  Fonts,
  IconSize,
  jlptTextColor,
  PRESSED_OPACITY,
  SECTION_TITLE_STYLE,
  Spacing,
  Type,
} from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getPatternExamples, getPatternInHistory, getPatternInSavedLines, type PatternExample } from '@/services/db';
import { diagramFor } from '@/utils/grammarDiagrams';
import { getPattern, patternNeighbours, patternTitleParts, type GrammarPattern } from '@/utils/grammarPatterns';
import { referencePageFor } from '@/utils/referencePages';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';

interface Loaded {
  id: string;
  corpus: PatternExample[];
  mine: PatternExample[];
  saved: PatternExample[];
}

/**
 * One grammar pattern, reading first: its example sentence on top, then labelled rows (the pattern, how it is built,
 * what to keep in mind), the lines the learner saved and broke down, corpus sentences, and the patterns before and
 * after it in the course.
 */
export default function GrammarPatternScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors, isDark } = useTheme();
  const pattern = getPattern(id);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!pattern) return;
    let active = true;
    Promise.all([getPatternExamples(pattern), getPatternInHistory(pattern), getPatternInSavedLines(pattern)])
      .then(([corpus, mine, saved]) => {
        if (active) setLoaded({ id: pattern.id, corpus, mine, saved });
      })
      .catch(() => {
        if (active) setLoaded({ id: pattern.id, corpus: [], mine: [], saved: [] });
      });
    return () => {
      active = false;
    };
  }, [pattern]);

  if (!pattern) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.vermilionText, fontFamily: Fonts.latin }}>This pattern could not be found.</Text>
      </View>
    );
  }

  const examples = loaded?.id === pattern.id ? loaded : null;
  const exampleText = rubyPlainText(parseRubyText(pattern.example.ja));
  const openSentence = (text: string) => router.push(routes.breakdown(text));
  const { pattern: japanese, gloss } = patternTitleParts(stripRuby(pattern.title));
  const reference = referencePageFor(pattern.id);
  const diagram = diagramFor(pattern.id);
  const { previous, next } = patternNeighbours(pattern.id);
  // Previous / Next replace this page, so stepping through a lesson doesn't pile up the stack.
  const go = (to: GrammarPattern) => router.replace(routes.pattern(to.id));

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.place, { color: colors.textSecondary }]}>
        {pattern.mnn !== null ? `第${pattern.mnn}課 · ` : ''}
        <Text style={{ color: jlptTextColor(pattern.level, isDark), fontWeight: '700' }}>N{pattern.level}</Text>
        {` · ${pattern.group}`}
      </Text>

      <View style={styles.hero}>
        <View style={styles.exampleRow}>
          <RubyText text={pattern.example.ja} fontSize={Type.xxl} style={styles.exampleText} />
          <AudioButton text={exampleText} size={IconSize.md} label="Read the example aloud" />
        </View>
        <Text style={[styles.english, { color: colors.textSecondary }]}>{pattern.example.en}</Text>
        <Pressable onPress={() => openSentence(exampleText)} accessibilityRole="button" hitSlop={8} style={styles.inlineLink}>
          <Text style={[styles.link, { color: colors.indigoText }]}>Break it down</Text>
          <ChevronRight color={colors.indigoText} size={IconSize.sm} />
        </Pressable>
      </View>

      <View>
        <Section label="Pattern">
          <Text style={[japanese ? styles.patternJapanese : styles.patternLatin, { color: colors.text }]}>
            {japanese ?? gloss}
          </Text>
          {japanese && gloss ? <Text style={[styles.body, { color: colors.text }]}>{gloss}</Text> : null}
          <RubyNote text={pattern.meaning} style={[styles.secondary, { color: colors.textSecondary }]} />
        </Section>

        <Section label="Build">
          <RubyNote text={pattern.formation} style={[styles.formation, { color: colors.text }]} />
          <RubyNote text={pattern.note} style={[styles.secondary, { color: colors.textSecondary }]} />
        </Section>

        {diagram ? (
          <Section label={diagram.title} stacked>
            <GrammarDiagram diagram={diagram} highlight={pattern.id} />
          </Section>
        ) : null}

        {pattern.points.length > 0 ? (
          <Section label="Notes">
            {pattern.points.map((point) => (
              <RubyNote key={point} text={point} style={[styles.body, { color: colors.text }]} />
            ))}
          </Section>
        ) : null}

        {pattern.notes.length > 0 ? (
          <Section label="Good to know">
            {pattern.notes.map((note) => (
              <RubyNote key={note} text={note} style={[styles.body, { color: colors.text }]} />
            ))}
          </Section>
        ) : null}

        {reference ? (
          <Section label="See also">
            <Pressable
              onPress={() => router.push(reference.route, { withAnchor: true })}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.inlineLink}
            >
              <Text style={[styles.link, { color: colors.indigoText }]}>{reference.title}</Text>
              <ChevronRight color={colors.indigoText} size={IconSize.sm} />
            </Pressable>
          </Section>
        ) : null}

        {!examples ? <ActivityIndicator style={styles.loading} color={colors.indigo} /> : null}

        {examples && examples.saved.length > 0 ? (
          <Section label="Saved" stacked>
            {examples.saved.map((example) => (
              <ExampleBlock key={example.breakdown.text} example={example} onOpen={openSentence} />
            ))}
          </Section>
        ) : null}

        {examples && examples.mine.length > 0 ? (
          <Section label="Your sentences" stacked>
            {examples.mine.map((example) => (
              <ExampleBlock key={example.breakdown.text} example={example} onOpen={openSentence} />
            ))}
          </Section>
        ) : null}

        {examples && examples.corpus.length > 0 ? (
          <Section label="Real sentences" stacked>
            {examples.corpus.map((example) => (
              <ExampleBlock key={example.breakdown.text} example={example} onOpen={openSentence} />
            ))}
            <Text style={[styles.attribution, { color: colors.textSecondary }]}>
              Tanaka Corpus / Tatoeba (CC BY). Highlighted: where the pattern appears.
            </Text>
          </Section>
        ) : null}

        {previous || next ? (
          <View style={[styles.neighbours, { borderTopColor: colors.border }]}>
            <Neighbour pattern={previous} side="previous" current={pattern} onPress={go} />
            <Neighbour pattern={next} side="next" current={pattern} onPress={go} />
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

/** A labelled row: the label at the left (or above, for sentences, which need the width), a hairline over it. */
function Section({ label, stacked, children }: { label: string; stacked?: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.section, stacked && styles.sectionStacked, { borderTopColor: colors.border }]}>
      <Text style={[styles.label, !stacked && styles.sideLabel, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Neighbour({
  pattern,
  side,
  current,
  onPress,
}: {
  pattern: GrammarPattern | null;
  side: 'previous' | 'next';
  current: GrammarPattern;
  onPress: (pattern: GrammarPattern) => void;
}) {
  const { colors } = useTheme();
  if (!pattern) return <View style={styles.neighbour} />;
  const { pattern: japanese, gloss } = patternTitleParts(stripRuby(pattern.title));
  const newLesson = pattern.mnn !== null && pattern.mnn !== current.mnn ? ` · 第${pattern.mnn}課` : '';
  return (
    <Pressable
      onPress={() => onPress(pattern)}
      accessibilityRole="button"
      accessibilityLabel={`${side === 'previous' ? 'Previous' : 'Next'}: ${stripRuby(pattern.title)}`}
      style={({ pressed }) => [styles.neighbour, side === 'next' && styles.neighbourNext, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.neighbourLabel, { color: colors.textSecondary }]}>
        {side === 'previous' ? `‹ Previous${newLesson}` : `Next${newLesson} ›`}
      </Text>
      <Text
        style={[japanese ? styles.neighbourJapanese : styles.body, { color: colors.text }, side === 'next' && styles.right]}
        numberOfLines={2}
      >
        {japanese ?? gloss}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.md + 4,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  place: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  hero: {
    gap: Spacing.sm,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  exampleText: {
    flex: 1,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  inlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  section: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionStacked: {
    flexDirection: 'column',
    gap: Spacing.sm + 2,
  },
  label: {
    ...SECTION_TITLE_STYLE,
    fontSize: Type.xs,
  },
  sideLabel: {
    width: 64,
    paddingTop: 3,
  },
  sectionBody: {
    flex: 1,
    gap: Spacing.sm,
  },
  patternJapanese: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.xxl,
    lineHeight: 36,
  },
  patternLatin: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    fontWeight: '600',
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 22,
  },
  secondary: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 19,
  },
  formation: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 23,
  },
  loading: {
    paddingVertical: Spacing.md,
  },
  attribution: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  neighbours: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  neighbour: {
    flex: 1,
    gap: 2,
  },
  neighbourNext: {
    alignItems: 'flex-end',
  },
  neighbourLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  neighbourJapanese: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 25,
  },
  right: {
    textAlign: 'right',
  },
});
