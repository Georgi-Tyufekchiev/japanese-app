import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferencePage } from '@/components/reference/ReferencePage';
import { ReferenceItem } from '@/components/ReferenceItem';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { ANSWERING, QUESTION_WORDS, QWORD_PARTICLES, QWORD_TABLE, QWORD_TABLE_NOTE, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

/** The least room a column of the か・も・でも table needs at the usual text size. */
const FORM_WIDTH = 92;

/** Read a ruby-syntax sentence as kana, for speech. */
const spoken = (ja: string) => rubyPlainText(parseRubyText(ja));

/**
 * Making questions: the question words, the ways to ask, the question word + か / も / でも table, how a statement
 * becomes a question and how to answer, as reminders (like こそあど). Tap an item for its note, an example and real
 * sentences; each way to ask opens its grammar point.
 */
export default function QuestionsScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push(routes.pattern(id));
  const openSentence = (text: string) => router.push(routes.breakdown(text));

  // Three forms side by side, or one under another where a column would be cramped (large text).
  const stacked = (width - Spacing.md * 2) / QWORD_PARTICLES.length < FORM_WIDTH * fontScale;

  const table = (
    <View>
      <View style={styles.tableRow}>
        {QWORD_PARTICLES.map((column) => {
          const { patternId } = column;
          const head = (
            <>
              <View style={styles.headLine}>
                <Text style={[styles.columnHead, { color: patternId ? colors.indigoText : colors.text }]}>{column.head}</Text>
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
        <View key={row.word} style={[stacked ? styles.tableStack : styles.tableRow, styles.line, { borderTopColor: colors.border }]}>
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
                style={({ pressed }) => [!stacked && styles.tableCell, styles.formCell, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <RubyText text={form.ja} fontSize={Type.xl} />
                <Text style={[styles.cellEn, { color: colors.textSecondary }]}>{form.en}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <RubyNote text={QWORD_TABLE_NOTE} style={[styles.how, styles.note, { color: colors.textSecondary }]} />
    </View>
  );

  const statements = (
    <View>
      {STATEMENT_TO_QUESTION.map((pair, index) => (
        <View key={pair.question} style={[styles.pair, index > 0 && [styles.line, { borderTopColor: colors.border }]]}>
          <RubyText text={pair.statement} fontSize={Type.lg} color={colors.textSecondary} />
          <View style={styles.questionRow}>
            <Text style={[styles.arrow, { color: colors.indigoText }]}>→</Text>
            <RubyText text={pair.question} fontSize={Type.lg} style={styles.question} />
            <AudioButton text={spoken(pair.question)} size={IconSize.md} label="Read the question aloud" box={44} />
          </View>
          <RubyNote text={pair.how} style={[styles.how, { color: colors.textSecondary }]} />
        </View>
      ))}
    </View>
  );

  const answering = (
    <View>
      {ANSWERING.map((item, index) => (
        <View key={item.question} style={[styles.pair, index > 0 && [styles.line, { borderTopColor: colors.border }]]}>
          <View style={styles.questionRow}>
            <RubyText text={item.question} fontSize={Type.lg} style={styles.question} />
            <AudioButton text={spoken(item.question)} size={IconSize.md} label="Read the question aloud" box={44} />
          </View>
          {item.answers.map((answer) => (
            <View key={answer} style={styles.questionRow}>
              <Text style={[styles.arrow, { color: colors.indigoText }]}>→</Text>
              <RubyText text={answer} fontSize={Type.lg} style={styles.question} />
              <AudioButton text={spoken(answer)} size={IconSize.md} label="Read the answer aloud" box={44} />
            </View>
          ))}
          <RubyNote text={item.how} style={[styles.how, { color: colors.textSecondary }]} />
        </View>
      ))}
    </View>
  );

  return (
    <ReferencePage
      parts={[
        {
          title: 'Question words',
          content: (
            <View>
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
            </View>
          ),
        },
        {
          title: 'Ways to ask',
          content: (
            <View>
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
            </View>
          ),
        },
        { title: 'Question word + か・も・でも', short: 'か・も・でも', content: table },
        { title: 'A statement into a question', short: 'Into a question', content: statements },
        { title: 'Answering', content: answering },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  tableRow: {
    flexDirection: 'row',
  },
  tableStack: {
    alignItems: 'flex-start',
    paddingVertical: Spacing.xs,
  },
  line: {
    borderTopWidth: StyleSheet.hairlineWidth,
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
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 27,
  },
  formCell: {
    alignItems: 'center',
    minHeight: 44,
    gap: 2,
    paddingVertical: Spacing.ms,
  },
  cellEn: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
  note: {
    paddingTop: Spacing.sm,
  },
  pair: {
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  arrow: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 24,
  },
  question: {
    flex: 1,
  },
  how: {
    ...TextStyles.rowDetail,
  },
});
