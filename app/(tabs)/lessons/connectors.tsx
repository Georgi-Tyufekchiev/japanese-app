import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ComparisonItem } from '@/components/ComparisonItem';
import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferenceItem } from '@/components/ReferenceItem';
import { Section } from '@/components/Section';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { CONNECTOR_GROUPS, STARTER_GROUPS, type Comparison } from '@/utils/connectors';

/**
 * Connectors: the words that open a sentence (それで, ところで…) and the endings that join clauses (て, から, けど…), each
 * grouped by job, as reminders. Tap an item for its note, an example and real sentences; the endings open their grammar
 * point. A group of endings can end with a "Which one?" table (から・ので, けど・のに, the four "if"s).
 */
export default function ConnectorsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push({ pathname: '/lessons/grammar/[id]', params: { id } });
  const openSentence = (text: string) => router.push({ pathname: '/lessons/breakdown', params: { text } });
  const compareItem = (comparison: Comparison) => (
    <ComparisonItem comparison={comparison} open={open === `compare:${comparison.title}`} onToggle={() => toggle(`compare:${comparison.title}`)} />
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {STARTER_GROUPS.map((group) => (
        <Section key={group.title} title={`Opening a sentence · ${group.title}`}>
          {group.starters.map((starter, index) => (
            <ReferenceItem
              key={starter.text}
              first={index === 0}
              head={starter.text}
              reading={starter.reading}
              meaning={starter.meaning}
              note={starter.note}
              example={starter.example}
              load={forProbe(starter.probe)}
              open={open === `starter:${starter.text}`}
              onToggle={() => toggle(`starter:${starter.text}`)}
              onSentence={openSentence}
            />
          ))}
        </Section>
      ))}

      {CONNECTOR_GROUPS.map((group) => (
        <Section key={group.title} title={`Joining clauses · ${group.title}`}>
          {group.connectors.map((connector, index) => (
            <ReferenceItem
              key={connector.head}
              first={index === 0}
              head={connector.head}
              reading={connector.reading}
              meaning={connector.meaning}
              note={connector.note}
              example={connector.example}
              patternId={connector.patternId}
              onPattern={openPattern}
              load={forPattern(connector.patternId)}
              open={open === `clause:${connector.head}`}
              onToggle={() => toggle(`clause:${connector.head}`)}
              onSentence={openSentence}
            />
          ))}
          {group.compare ? compareItem(group.compare) : null}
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
