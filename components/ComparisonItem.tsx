import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { BilingualRow } from '@/components/BilingualRow';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Comparison } from '@/utils/connectors';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

interface ComparisonItemProps {
  comparison: Comparison;
  open: boolean;
  onToggle: () => void;
  /** First in its list: no line above it. */
  first?: boolean;
}

/** The least room a column of the table needs at the usual text size; narrower, the heads stack. */
const COLUMN_WIDTH = 130;

/**
 * A "Which one?" row of a reference page (Connectors): the neighbours' names; a tap opens a table with a column per
 * head and, per point, its label over the cells, then an example per head (a tap reads it aloud). Where the columns
 * would be cramped (three or four heads on a phone, large text) each head takes a line of its own instead. Same row as
 * `ReferenceItem`, so it sits in the same list.
 */
export function ComparisonItem({ comparison, open, onToggle, first }: ComparisonItemProps) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { title, heads, rows, examples } = comparison;
  const stacked = (width - Spacing.md * 2) / heads.length < COLUMN_WIDTH * fontScale;

  const toggle = () => {
    void Haptics.selectionAsync();
    onToggle();
  };

  /** A head's name beside its cell, when stacked (side by side it stands over its column). */
  const named = (index: number, cell: ReactNode) =>
    stacked ? (
      <View key={heads[index]} style={styles.named}>
        <Text style={[styles.head, styles.name, { color: colors.indigoText }]}>{heads[index]}</Text>
        <View style={styles.cell}>{cell}</View>
      </View>
    ) : (
      <View key={heads[index]} style={styles.cell}>
        {cell}
      </View>
    );

  return (
    <View style={!first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }}>
      <BilingualRow
        japanese={title}
        english="Which one?"
        onPress={toggle}
        expanded={open}
        last
        accessibilityLabel={`Which one: ${heads.join(', ')}`}
      />
      {open ? (
        <View style={styles.body}>
          {stacked ? null : (
            <View style={styles.cells}>
              {heads.map((head) => (
                <Text key={head} style={[styles.cell, styles.head, { color: colors.indigoText }]}>
                  {head}
                </Text>
              ))}
            </View>
          )}
          {rows.map((row) => (
            <View key={row.label} style={[styles.point, { borderTopColor: colors.border }]}>
              <RubyNote text={row.label} style={[styles.label, { color: colors.textSecondary }]} />
              <View style={stacked ? styles.stack : styles.cells}>
                {row.cells.map((cell, index) => named(index, <RubyNote text={cell} style={[styles.cellText, { color: colors.text }]} />))}
              </View>
            </View>
          ))}
          <View style={[styles.point, { borderTopColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Example</Text>
            <View style={stacked ? styles.stack : styles.cells}>
              {examples.map((example, index) =>
                named(
                  index,
                  <Pressable
                    onPress={() => void speakJapanese(rubyPlainText(parseRubyText(example.ja)))}
                    accessibilityRole="button"
                    accessibilityLabel={`${stripRuby(example.ja)}, ${example.en}`}
                    style={({ pressed }) => [styles.example, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                  >
                    <RubyText text={example.ja} fontSize={Type.body} />
                    <Text style={[styles.english, { color: colors.textSecondary }]}>{example.en}</Text>
                  </Pressable>,
                ),
              )}
            </View>
          </View>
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
  cells: {
    flexDirection: 'row',
    gap: Spacing.ms,
  },
  stack: {
    gap: Spacing.sm,
  },
  named: {
    flexDirection: 'row',
    gap: Spacing.ms,
  },
  name: {
    minWidth: 56,
  },
  cell: {
    flex: 1,
  },
  head: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  point: {
    gap: Spacing.sm,
    paddingTop: Spacing.ms,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: {
    ...TextStyles.meta,
    fontWeight: '600',
  },
  cellText: {
    ...TextStyles.rowDetail,
  },
  example: {
    gap: 2,
    minHeight: 44,
  },
  english: {
    ...TextStyles.rowDetail,
  },
});
