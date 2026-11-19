import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferenceItem } from '@/components/ReferenceItem';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { QUESTION_WORDS, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

/**
 * Making questions: the question words, the ways to ask and how a statement becomes a question, as reminders (like
 * こそあど). Tap an item for its note, an example and real sentences; each way to ask opens its grammar point.
 */
export default function QuestionsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push({ pathname: '/lessons/grammar/[id]', params: { id } });
  const openSentence = (text: string) => router.push({ pathname: '/lessons/breakdown', params: { text } });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        A reminder of how to ask. Put a question word where the answer would be, or end the sentence with か. Tap an
        item to hear it and see real sentences, including the lines you saved.
      </Text>

      <Section title="Question words">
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
      </Section>

      <Section title="Ways to ask">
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
      </Section>

      <Section title="A statement into a question">
        {STATEMENT_TO_QUESTION.map((pair, index) => (
          <View key={pair.question} style={[styles.pair, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <RubyText text={pair.statement} fontSize={Type.lg} />
            <View style={styles.questionRow}>
              <Text style={[styles.arrow, { color: colors.indigoText }]}>→</Text>
              <RubyText text={pair.question} fontSize={Type.xl} style={styles.question} />
              <AudioButton text={rubyPlainText(parseRubyText(pair.question))} size={IconSize.md} label="Read the question aloud" />
            </View>
            <Text style={[styles.how, { color: colors.textSecondary }]}>{pair.how}</Text>
          </View>
        ))}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  intro: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  pair: {
    gap: Spacing.xs,
    paddingVertical: Spacing.sm + 2,
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  arrow: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
  },
  question: {
    flex: 1,
  },
  how: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
});
