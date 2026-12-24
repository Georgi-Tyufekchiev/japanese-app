/**
 * The one look of adding things to a list (import a file, paste kanji, words from a photo): the input, a preview in
 * counted sections, one button that says what it will write, then what was written.
 */
import type { ReactElement } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { SectionTitle } from '@/components/SectionTitle';
import { SheetTitle } from '@/components/SheetTitle';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A sheet's scroll of keyed blocks, rows mounted as they come into view (a file can hold hundreds). */
export function FlowList({ blocks }: { blocks: (ReactElement | null | false)[] }) {
  const { colors } = useTheme();
  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      data={blocks.filter((block): block is ReactElement => Boolean(block))}
      keyExtractor={(block) => String(block.key)}
      renderItem={({ item }) => item}
    />
  );
}

export function FlowTitle({ title, info }: { title: string; info: { title: string; text: string | string[] } }) {
  return (
    <View style={styles.titleRow}>
      <View style={styles.title}>
        <SheetTitle>{title}</SheetTitle>
      </View>
      <View style={styles.titleInfo}>
        <InfoButton title={info.title} text={info.text} />
      </View>
    </View>
  );
}

/** The head of one part of a preview: what it is and how many. */
export function CountHeading({ title, count }: { title: string; count: number }) {
  return (
    <View style={styles.heading}>
      <SectionTitle>{`${title} · ${count}`}</SectionTitle>
    </View>
  );
}

/** A write or a read that failed: what, kept beside the button that tries again. */
export function FlowError({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.error, { color: colors.vermilionText }]} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

interface FlowResultProps {
  /** What was written ("Added 34 words"). Shown only once the write has succeeded. */
  headline: string;
  /** The rest of it, a fact to a line: per list, what was there already, what was left out. */
  facts: string[];
  primary: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
}

export function FlowResult({ headline, facts, primary, secondary }: FlowResultProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.result, { backgroundColor: colors.background }]}>
      <View style={styles.facts} accessibilityLiveRegion="polite">
        <Text accessibilityRole="header" style={[styles.headline, { color: colors.text }]}>
          {headline}
        </Text>
        {facts.map((fact) => (
          <Text key={fact} style={[styles.fact, { color: colors.textSecondary }]}>
            {fact}
          </Text>
        ))}
      </View>
      <View style={styles.actions}>
        <FilledButton label={primary.label} onPress={primary.onPress} />
        {secondary ? <FilledButton label={secondary.label} variant="outline" onPress={secondary.onPress} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  titleRow: {
    justifyContent: 'center',
    paddingBottom: Spacing.md,
  },
  // Room for the "?" on both sides, so a long title stays centred and clear of it.
  title: {
    paddingHorizontal: Spacing.lg,
  },
  titleInfo: {
    position: 'absolute',
    right: 0,
    top: 2,
  },
  heading: {
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xs,
  },
  error: {
    ...TextStyles.body,
    paddingBottom: Spacing.sm,
  },
  result: {
    flex: 1,
    padding: Spacing.md,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.xl,
  },
  facts: {
    gap: Spacing.sm,
  },
  headline: {
    ...TextStyles.title,
  },
  fact: {
    ...TextStyles.body,
  },
  actions: {
    gap: Spacing.ms,
  },
});
