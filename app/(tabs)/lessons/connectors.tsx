import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferenceItem } from '@/components/ReferenceItem';
import { Section } from '@/components/Section';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { CLAUSE_CONNECTORS, STARTER_GROUPS } from '@/utils/connectors';

/**
 * Connectors: the words that open a sentence (それで, ところで…) and the endings that join clauses (て, から, けど…), as
 * reminders. Tap an item for its note, an example and real sentences; the endings open their grammar point.
 */
export default function ConnectorsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push({ pathname: '/lessons/grammar/[id]', params: { id } });
  const openSentence = (text: string) => router.push({ pathname: '/lessons/breakdown', params: { text } });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        Two kinds of link. A word opens the next sentence and says how it relates to the last; an ending joins two clauses
        inside one sentence. Tap an item for real sentences, including the lines you saved.
      </Text>

      {STARTER_GROUPS.map((group) => (
        <Section key={group.title} title={`Opening a sentence · ${group.title}`}>
          {group.starters.map((starter, index) => (
            <ReferenceItem
              key={starter.text}
              first={index === 0}
              head={starter.text}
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

      <Section title="Joining clauses">
        {CLAUSE_CONNECTORS.map((connector, index) => (
          <ReferenceItem
            key={connector.head}
            first={index === 0}
            head={connector.head}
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
});
