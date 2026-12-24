import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Section } from '@/components/Section';
import { SentencePieces } from '@/components/SentencePieces';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { WordExample } from '@/services/db/examples';
import { AI_EXAMPLE_LABEL, isAiExample, isProverb } from '@/utils/exampleRanking';

/** Sentences shown on a word page before "More examples". */
const EXAMPLES_SHOWN = 5;

/** The word in real sentences; the first few show, the rest sit behind "More examples" and open in place. */
export function Examples({ list }: { list: readonly WordExample[] }) {
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  if (list.length === 0) return null;
  const Chevron = all ? ChevronUp : ChevronDown;
  return (
    <Section title="Examples">
      <View>
        {(all ? list : list.slice(0, EXAMPLES_SHOWN)).map((example) => (
          <ExampleRow key={example.sentence.id} example={example} />
        ))}
      </View>
      {list.length > EXAMPLES_SHOWN ? (
        <Pressable
          onPress={() => setAll((m) => !m)}
          accessibilityRole="button"
          accessibilityState={{ expanded: all }}
          style={({ pressed }) => [styles.more, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.moreLabel, { color: colors.indigoText }]}>
            {all ? 'Fewer examples' : `More examples (${list.length - EXAMPLES_SHOWN})`}
          </Text>
          <Chevron color={colors.indigoText} size={IconSize.sm} />
        </Pressable>
      ) : null}
      <Text style={[styles.attribution, { color: colors.textSecondary }]}>Sentences from Tatoeba (CC BY 2.0 FR)</Text>
    </Section>
  );
}

/**
 * An example with furigana over every word, the word itself highlighted; a quiet note when the line is a proverb, and
 * an amber ✦ before the English when an AI wrote the line (a word the corpus has no sentence for).
 */
function ExampleRow({ example }: { example: WordExample }) {
  const { colors } = useTheme();
  const { sentence } = example;
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={styles.text}>
        <SentencePieces pieces={example.pieces} fontSize={Type.lg} highlight={example.highlight} />
        <Text
          style={[styles.english, { color: colors.textSecondary }]}
          accessibilityLabel={isAiExample(sentence.flags) ? `${AI_EXAMPLE_LABEL}: ${sentence.english}` : undefined}
        >
          {isAiExample(sentence.flags) ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
          {sentence.english}
        </Text>
        {isProverb(sentence.flags) ? <Text style={[styles.proverb, { color: colors.amberText }]}>✦ proverb</Text> : null}
      </View>
      <AudioButton text={sentence.japanese} size={IconSize.md} label="Read sentence aloud" box={44} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
    gap: Spacing.xs,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  proverb: {
    ...TextStyles.meta,
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    minHeight: 44,
  },
  moreLabel: {
    ...TextStyles.rowDetail,
  },
  attribution: {
    ...TextStyles.meta,
  },
});
