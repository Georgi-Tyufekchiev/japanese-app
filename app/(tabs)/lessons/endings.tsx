import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ComparisonItem } from '@/components/ComparisonItem';
import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferenceItem } from '@/components/ReferenceItem';
import { Section } from '@/components/Section';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { ENDING_GROUPS, type SentenceEnding } from '@/utils/sentenceEndings';

/** Where an ending's real sentences come from: its pattern (narrowed to its spellings), or its probe; none without either. */
const loaderFor = (ending: SentenceEnding) =>
  ending.patternId ? forPattern(ending.patternId, ending.search) : ending.probe ? forProbe(ending.probe) : undefined;

/**
 * Sentence endings: what an ending adds to a sentence (ね, よ, かな…) and the ways to guess or pass on what you heard
 * (でしょう, らしい, そうだ…), as reminders (like Making questions). Tap an ending for its note, an example and real
 * sentences; the guessing group ends with "Which one?" tables.
 */
export default function EndingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push({ pathname: '/lessons/grammar/[id]', params: { id } });
  const openSentence = (text: string) => router.push({ pathname: '/lessons/breakdown', params: { text } });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {ENDING_GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          {group.endings.map((ending, index) => (
            <ReferenceItem
              key={ending.head}
              first={index === 0}
              head={ending.head}
              meaning={ending.meaning}
              note={ending.note}
              example={ending.example}
              patternId={ending.patternId}
              onPattern={openPattern}
              load={loaderFor(ending)}
              open={open === ending.head}
              onToggle={() => toggle(ending.head)}
              onSentence={openSentence}
            />
          ))}
          {group.compare?.map((comparison) => (
            <ComparisonItem
              key={comparison.title}
              comparison={comparison}
              open={open === `compare:${comparison.title}`}
              onToggle={() => toggle(`compare:${comparison.title}`)}
            />
          ))}
        </Section>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
});
