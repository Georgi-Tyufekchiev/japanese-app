import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Card } from '@/components/Card';
import { ReferenceItem, type ExampleSet } from '@/components/ReferenceItem';
import { RubyText } from '@/components/RubyText';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getPatternExamples, getPatternInSavedLines, getProbeExamples, getProbeInSavedLines } from '@/services/db';
import { getPattern } from '@/utils/grammarPatterns';
import { QUESTION_WORDS, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import type { TextProbe } from '@/utils/referenceProbe';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

const forProbe = (probe: TextProbe) => async (): Promise<ExampleSet> => {
  const [corpus, saved] = await Promise.all([getProbeExamples(probe, 3), getProbeInSavedLines(probe, 2)]);
  return { corpus, saved };
};

const forPattern = (patternId: string) => async (): Promise<ExampleSet> => {
  const pattern = getPattern(patternId);
  if (!pattern) return { corpus: [], saved: [] };
  const [corpus, saved] = await Promise.all([getPatternExamples(pattern, 3), getPatternInSavedLines(pattern, 2)]);
  return { corpus, saved };
};

/**
 * Making questions: the question words, the ways to ask and how a statement becomes a question, as reminders (like
 * こそあど). Tap an item for its note, an example and real sentences; each way to ask opens its grammar point.
 */
export default function QuestionsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push({ pathname: '/words/grammar/[id]', params: { id } });
  const openSentence = (text: string) => router.push({ pathname: '/words/breakdown', params: { text } });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        A reminder of how to ask. Put a question word where the answer would be, or end the sentence with か. Tap an
        item to hear it and see real sentences, including the lines you saved.
      </Text>

      <Card title="Question words">
        {QUESTION_WORDS.map((word, index) => (
          <ReferenceItem
            key={word.text}
            first={index === 0}
            head={word.text}
            reading={word.reading}
            meaning={word.meaning}
            note={word.note}
            example={word.example}
            load={forProbe(word.probe)}
            open={open === `word:${word.text}`}
            onToggle={() => toggle(`word:${word.text}`)}
            onSentence={openSentence}
          />
        ))}
      </Card>

      <Card title="Ways to ask">
        {WAYS_TO_ASK.map((way, index) => (
          <ReferenceItem
            key={way.head}
            first={index === 0}
            head={way.head}
            meaning={way.meaning}
            note={way.note}
            example={way.example}
            patternId={way.patternId}
            onPattern={openPattern}
            load={forPattern(way.patternId)}
            open={open === `way:${way.head}`}
            onToggle={() => toggle(`way:${way.head}`)}
            onSentence={openSentence}
          />
        ))}
      </Card>

      <Card title="A statement into a question">
        {STATEMENT_TO_QUESTION.map((pair, index) => (
          <View key={pair.question} style={[styles.pair, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <RubyText text={pair.statement} fontSize={17} />
            <View style={styles.questionRow}>
              <Text style={[styles.arrow, { color: colors.indigo }]}>→</Text>
              <RubyText text={pair.question} fontSize={20} style={styles.question} />
              <AudioButton text={rubyPlainText(parseRubyText(pair.question))} size={18} label="Read the question aloud" />
            </View>
            <Text style={[styles.how, { color: colors.textSecondary }]}>{pair.how}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  intro: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  pair: {
    gap: 4,
    paddingVertical: Spacing.sm + 2,
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  arrow: {
    fontFamily: Fonts.uiBold,
    fontSize: 18,
  },
  question: {
    flex: 1,
  },
  how: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    lineHeight: 18,
  },
});
