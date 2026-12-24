import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BilingualRow } from '@/components/BilingualRow';
import { TextLink } from '@/components/drills/drillPieces';
import { ExampleBlock } from '@/components/ExampleBlock';
import { headSegments } from '@/components/reference/headRuby';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, Spacing, TextStyles, Type } from '@/constants/theme';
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
 * One row of a reference page (Making questions, Connectors): the word, its meaning under it, and its lesson; a tap
 * speaks it and opens the note, an example, and real sentences (the corpus, then the lines the learner saved) fetched on
 * the first opening.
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
      <BilingualRow
        japanese={headSegments(head, reading)}
        english={meaning}
        value={lesson !== null ? `L${lesson}` : undefined}
        dimmed={later}
        onPress={toggle}
        expanded={open}
        last
        accessibilityLabel={`${head}${reading ? `, ${reading}` : ''}: ${stripRuby(meaning)}${lesson !== null ? `, lesson ${lesson}` : ''}${later ? ', a later lesson' : ''}`}
      />
      {open ? (
        <View style={styles.body}>
          {note ? <RubyNote text={note} style={[styles.note, { color: colors.text }]} /> : null}
          {example ? (
            <View style={styles.exampleRow}>
              <View style={styles.exampleText}>
                <RubyText text={example.ja} fontSize={Type.xl} />
                <Text style={[styles.english, { color: colors.textSecondary }]}>{example.en}</Text>
              </View>
              <AudioButton text={rubyPlainText(parseRubyText(example.ja))} size={IconSize.md} label="Read the example aloud" box={44} />
            </View>
          ) : null}
          {patternId && onPattern ? <TextLink label="The grammar point" onPress={() => onPattern(patternId)} /> : null}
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
  body: {
    gap: Spacing.ms,
    paddingBottom: Spacing.md,
  },
  note: {
    ...TextStyles.body,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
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
  label: {
    ...TextStyles.meta,
    fontWeight: '600',
  },
  attribution: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    paddingTop: Spacing.sm,
  },
});
