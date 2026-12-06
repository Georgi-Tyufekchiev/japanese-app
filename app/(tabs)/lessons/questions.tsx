import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferenceItem } from '@/components/ReferenceItem';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { ANSWERING, QUESTION_WORDS, QWORD_PARTICLES, QWORD_TABLE, QWORD_TABLE_NOTE, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

/** Read a ruby-syntax sentence as kana, for speech. */
const spoken = (ja: string) => rubyPlainText(parseRubyText(ja));

/**
 * Making questions: the question words, the ways to ask, the question word + か / も / でも table, how a statement
 * becomes a question and how to answer, as reminders (like こそあど). Tap an item for its note, an example and real
 * sentences; each way to ask opens its grammar point.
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
            patternId={word.patternId}
            onPattern={openPattern}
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
            reading={way.reading}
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

      <Section title="Question word + か・も・でも">
        <View style={styles.tableRow}>
          {QWORD_PARTICLES.map((column) => {
            const { patternId } = column;
            const head = (
              <>
                <View style={styles.headLine}>
                  <Text style={[styles.columnHead, { color: colors.indigoText }]}>{column.head}</Text>
                  {patternId ? <ChevronRight color={colors.indigoText} size={IconSize.sm} /> : null}
                </View>
                <Text style={[styles.cellEn, { color: colors.textSecondary }]}>{column.meaning}</Text>
              </>
            );
            return patternId ? (
              <Pressable
                key={column.key}
                onPress={() => openPattern(patternId)}
                accessibilityRole="button"
                accessibilityLabel={`${column.head}: ${column.meaning}, the grammar point`}
                hitSlop={8}
                style={({ pressed }) => [styles.tableCell, styles.headCell, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                {head}
              </Pressable>
            ) : (
              <View key={column.key} style={[styles.tableCell, styles.headCell]}>
                {head}
              </View>
            );
          })}
        </View>
        {QWORD_TABLE.map((row) => (
          <View key={row.word} style={[styles.tableRow, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            {QWORD_PARTICLES.map((column) => {
              const form = row.forms[column.key];
              return (
                <Pressable
                  key={column.key}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    void speakJapanese(spoken(form.ja));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${stripRuby(form.ja)}: ${form.en}`}
                  style={({ pressed }) => [styles.tableCell, styles.formCell, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                >
                  <RubyText text={form.ja} fontSize={Type.md} />
                  <Text style={[styles.cellEn, { color: colors.textSecondary }]}>{form.en}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
        <RubyNote text={QWORD_TABLE_NOTE} style={[styles.how, { color: colors.textSecondary }]} />
      </Section>

      <Section title="A statement into a question">
        {STATEMENT_TO_QUESTION.map((pair, index) => (
          <View key={pair.question} style={[styles.pair, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <RubyText text={pair.statement} fontSize={Type.lg} />
            <View style={styles.questionRow}>
              <Text style={[styles.arrow, { color: colors.indigoText }]}>→</Text>
              <RubyText text={pair.question} fontSize={Type.xl} style={styles.question} />
              <AudioButton text={spoken(pair.question)} size={IconSize.md} label="Read the question aloud" />
            </View>
            <RubyNote text={pair.how} style={[styles.how, { color: colors.textSecondary }]} />
          </View>
        ))}
      </Section>

      <Section title="Answering">
        {ANSWERING.map((item, index) => (
          <View key={item.question} style={[styles.pair, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={styles.questionRow}>
              <RubyText text={item.question} fontSize={Type.lg} style={styles.question} />
              <AudioButton text={spoken(item.question)} size={IconSize.md} label="Read the question aloud" />
            </View>
            {item.answers.map((answer) => (
              <View key={answer} style={styles.questionRow}>
                <Text style={[styles.arrow, { color: colors.indigoText }]}>→</Text>
                <RubyText text={answer} fontSize={Type.lg} style={styles.question} />
                <AudioButton text={spoken(answer)} size={IconSize.md} label="Read the answer aloud" />
              </View>
            ))}
            <RubyNote text={item.how} style={[styles.how, { color: colors.textSecondary }]} />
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
  tableRow: {
    flexDirection: 'row',
  },
  tableCell: {
    flex: 1,
    alignItems: 'center',
  },
  headCell: {
    paddingVertical: Spacing.xs,
  },
  headLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  columnHead: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
  },
  formCell: {
    gap: 2,
    paddingVertical: Spacing.sm + Spacing.xs,
  },
  cellEn: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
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
