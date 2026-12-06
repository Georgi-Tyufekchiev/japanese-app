import * as Haptics from 'expo-haptics';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { ExampleBlock } from '@/components/ExampleBlock';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useMyLesson } from '@/hooks/useMyLesson';
import { useTheme } from '@/hooks/useTheme';
import type { PatternExample } from '@/services/db';
import { itemLesson } from '@/utils/referenceLesson';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

/** Corpus sentences and the learner's saved lines for an item. */
export interface ExampleSet {
  corpus: PatternExample[];
  saved: PatternExample[];
}

interface ReferenceItemProps {
  /** The word or phrase, large. */
  head: string;
  /** A reading shown beside the head (なに for 何). */
  reading?: string;
  /** In ruby bracket syntax (`何[なに]も`): drawn with furigana (components/RubyNote.tsx). */
  meaning: string;
  /** Likewise. */
  note?: string;
  example?: { ja: string; en: string };
  /** A grammar pattern the item belongs to: opens its full page. */
  patternId?: string;
  /** Fetches the sentences when the item is first opened. */
  load?: () => Promise<ExampleSet>;
  open: boolean;
  onToggle: () => void;
  onPattern?: (patternId: string) => void;
  onSentence: (text: string) => void;
  /** First in its list: no line above it. */
  first?: boolean;
}

/**
 * One row of a reference page (Making questions, Connectors): the word and its meaning; a tap speaks it and opens the
 * note, an example, and real sentences (the corpus, then the lines the learner saved) fetched on the first opening.
 */
export function ReferenceItem({ head, reading, meaning, note, example, patternId, load, open, onToggle, onPattern, onSentence, first }: ReferenceItemProps) {
  const { colors } = useTheme();
  // The pattern's lesson at the right; a later lesson than the learner's is dimmed, never hidden.
  const { lesson, later } = itemLesson(patternId, useMyLesson());
  const [examples, setExamples] = useState<ExampleSet | null>(null);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    if (!open || examples || !loadRef.current) return;
    let active = true;
    loadRef
      .current()
      .then((found) => active && setExamples(found))
      .catch(() => active && setExamples({ corpus: [], saved: [] }));
    return () => {
      active = false;
    };
  }, [open, examples]);

  const toggle = () => {
    void Haptics.selectionAsync();
    if (!open) void speakJapanese(reading ?? head);
    onToggle();
  };

  return (
    <View style={!first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${head}${reading ? `, ${reading}` : ''}: ${stripRuby(meaning)}${lesson !== null ? `, lesson ${lesson}` : ''}${later ? ', a later lesson' : ''}`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <View style={[styles.rowText, later && styles.later]}>
          <View style={styles.headCell}>
            <Text style={[styles.head, { color: colors.text }]}>{head}</Text>
            {reading && reading !== head ? <Text style={[styles.reading, { color: colors.textSecondary }]}>{reading}</Text> : null}
          </View>
          <RubyNote text={meaning} style={[styles.meaning, { color: colors.text }]} />
        </View>
        {lesson !== null ? <Text style={[styles.tag, { color: colors.textSecondary }]}>L{lesson}</Text> : null}
      </Pressable>
      {open ? (
        <View style={styles.body}>
          {note ? <RubyNote text={note} style={[styles.note, { color: colors.textSecondary }]} /> : null}
          {example ? (
            <View style={styles.exampleRow}>
              <View style={styles.exampleText}>
                <RubyText text={example.ja} fontSize={Type.lg} />
                <Text style={[styles.note, { color: colors.textSecondary }]}>{example.en}</Text>
              </View>
              <AudioButton text={rubyPlainText(parseRubyText(example.ja))} size={IconSize.md} label="Read the example aloud" />
            </View>
          ) : null}
          {patternId && onPattern ? (
            <Pressable onPress={() => onPattern(patternId)} accessibilityRole="button" hitSlop={8} style={styles.linkRow}>
              <Text style={[styles.link, { color: colors.indigoText }]}>The grammar point</Text>
              <ChevronRight color={colors.indigoText} size={IconSize.sm} />
            </Pressable>
          ) : null}
          {load && !examples ? <ActivityIndicator color={colors.indigo} /> : null}
          {examples && examples.saved.length > 0 ? (
            <View>
              <Text style={[styles.label, { color: colors.textSecondary }]}>In your saved lines</Text>
              {examples.saved.map((e) => (
                <ExampleBlock key={e.breakdown.text} example={e} onOpen={onSentence} />
              ))}
            </View>
          ) : null}
          {examples && examples.corpus.length > 0 ? (
            <View>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Real sentences</Text>
              {examples.corpus.map((e) => (
                <ExampleBlock key={e.breakdown.text} example={e} onOpen={onSentence} />
              ))}
              <Text style={[styles.attribution, { color: colors.textSecondary }]}>Tanaka Corpus / Tatoeba (CC BY)</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  rowText: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  later: {
    opacity: 0.45,
  },
  tag: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  headCell: {
    minWidth: 76,
    maxWidth: 120,
  },
  head: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  reading: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  meaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  body: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  exampleText: {
    flex: 1,
    gap: 2,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
    marginTop: Spacing.xs,
  },
  attribution: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    paddingTop: Spacing.xs,
  },
});
