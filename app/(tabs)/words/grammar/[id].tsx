import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Card } from '@/components/Card';
import { RubyText } from '@/components/RubyText';
import { SentencePieces } from '@/components/SentencePieces';
import { Fonts, jlptColor, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { patternPlace } from '@/components/GrammarSheet';
import { getPatternExamples, getPatternInHistory, getPatternInSavedLines, type PatternExample } from '@/services/db';
import { getPattern } from '@/utils/grammarPatterns';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

interface Loaded {
  id: string;
  corpus: PatternExample[];
  mine: PatternExample[];
  saved: PatternExample[];
}

/** One grammar pattern: how it is built, what to keep in mind, its example, corpus sentences, the lines the learner saved and broke down. */
export default function GrammarPatternScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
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
        <Text style={{ color: colors.vermilion, fontFamily: Fonts.latin }}>This pattern could not be found.</Text>
      </View>
    );
  }

  const examples = loaded?.id === pattern.id ? loaded : null;
  const exampleText = rubyPlainText(parseRubyText(pattern.example.ja));
  const openSentence = (text: string) => router.push({ pathname: '/words/breakdown', params: { text } });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.level, { color: jlptColor(pattern.level, isDark) }]}>
        {patternPlace(pattern)}
      </Text>
      <Text style={[styles.title, { color: colors.text }]}>{pattern.title}</Text>
      <Text style={[styles.meaning, { color: colors.text }]}>{pattern.meaning}</Text>

      <Card title="How to build it">
        <Text style={[styles.formation, { color: colors.text }]}>{pattern.formation}</Text>
        <Text style={[styles.note, { color: colors.textSecondary }]}>{pattern.note}</Text>
      </Card>

      <Card title="Keep in mind">
        {pattern.points.map((point) => (
          <Text key={point} style={[styles.note, { color: colors.text }]}>
            • {point}
          </Text>
        ))}
      </Card>

      <Card title="Example">
        <View style={styles.exampleRow}>
          <RubyText text={pattern.example.ja} fontSize={22} style={styles.exampleText} />
          <AudioButton text={exampleText} size={20} label="Read the example aloud" />
        </View>
        <Text style={[styles.english, { color: colors.textSecondary }]}>{pattern.example.en}</Text>
        <Pressable onPress={() => openSentence(exampleText)} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.link, { color: colors.indigo }]}>Break it down →</Text>
        </Pressable>
      </Card>

      {!examples ? <ActivityIndicator color={colors.indigo} /> : null}

      {examples && examples.saved.length > 0 ? (
        <Card title="In your saved lines">
          {examples.saved.map((example) => (
            <ExampleBlock key={example.breakdown.text} example={example} onOpen={openSentence} />
          ))}
        </Card>
      ) : null}

      {examples && examples.mine.length > 0 ? (
        <Card title="In your sentences">
          {examples.mine.map((example) => (
            <ExampleBlock key={example.breakdown.text} example={example} onOpen={openSentence} />
          ))}
        </Card>
      ) : null}

      {examples && examples.corpus.length > 0 ? (
        <Card title="Real sentences">
          {examples.corpus.map((example) => (
            <ExampleBlock key={example.breakdown.text} example={example} onOpen={openSentence} />
          ))}
          <Text style={[styles.attribution, { color: colors.textSecondary }]}>
            Tanaka Corpus / Tatoeba (CC BY). Highlighted: where the pattern appears.
          </Text>
        </Card>
      ) : null}
    </ScrollView>
  );
}

function ExampleBlock({ example, onOpen }: { example: PatternExample; onOpen: (text: string) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onOpen(example.breakdown.text)}
      accessibilityRole="button"
      accessibilityHint="Opens the full breakdown"
      style={({ pressed }) => [styles.example, { borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 }]}
    >
      <SentencePieces pieces={example.breakdown.pieces} fontSize={18} highlight={example.highlight} />
      {example.english ? (
        <Text style={[styles.english, { color: colors.textSecondary }]}>{example.english}</Text>
      ) : null}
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
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  level: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
  },
  title: {
    fontFamily: Fonts.uiBold,
    fontSize: 26,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: 17,
  },
  formation: {
    fontFamily: Fonts.ui,
    fontSize: 16,
    lineHeight: 24,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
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
    fontSize: 14,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  example: {
    gap: 4,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  attribution: {
    fontFamily: Fonts.latin,
    fontSize: 11,
  },
});
