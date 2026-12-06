import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ComparisonItem } from '@/components/ComparisonItem';
import { forPattern } from '@/components/referenceLoaders';
import { ReferenceItem } from '@/components/ReferenceItem';
import { Section } from '@/components/Section';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { PARTICLE_GROUPS } from '@/utils/particles';

/**
 * Particles: the N5–N4 particles grouped by job, as reminders (like Connectors). Tap one for its note, an example and real
 * sentences, and its grammar point; a group can end with "Which one?" tables (は・が, に・で, へ・に).
 */
export default function ParticlesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push({ pathname: '/lessons/grammar/[id]', params: { id } });
  const openSentence = (text: string) => router.push({ pathname: '/lessons/breakdown', params: { text } });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {PARTICLE_GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          {group.particles.map((particle, index) => (
            <ReferenceItem
              key={particle.head}
              first={index === 0}
              head={particle.head}
              meaning={particle.meaning}
              note={particle.note}
              example={particle.example}
              patternId={particle.patternId}
              onPattern={openPattern}
              load={forPattern(particle.patternId)}
              open={open === `particle:${particle.head}`}
              onToggle={() => toggle(`particle:${particle.head}`)}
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
