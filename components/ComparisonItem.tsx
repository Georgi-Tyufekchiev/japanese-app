import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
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

/**
 * A "Which one?" row of a reference page (Connectors): the neighbours' names; a tap opens a table with a column per
 * head and, per point, its label over the cells (so four columns still fit an iPhone), then an example per head (a tap
 * reads it aloud). Same row as `ReferenceItem`, so it sits in the same list.
 */
export function ComparisonItem({ comparison, open, onToggle, first }: ComparisonItemProps) {
  const { colors } = useTheme();
  const { title, heads, rows, examples } = comparison;

  const toggle = () => {
    void Haptics.selectionAsync();
    onToggle();
  };

  return (
    <View style={!first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Which one: ${heads.join(', ')}`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.meaning, { color: colors.text }]}>Which one?</Text>
      </Pressable>
      {open ? (
        <View style={styles.body}>
          <View style={styles.cells}>
            {heads.map((head) => (
              <Text key={head} style={[styles.cell, styles.head, { color: colors.indigoText }]}>
                {head}
              </Text>
            ))}
          </View>
          {rows.map((row) => (
            <View key={row.label} style={[styles.point, { borderTopColor: colors.border }]}>
              <RubyNote text={row.label} style={[styles.label, { color: colors.textSecondary }]} />
              <View style={styles.cells}>
                {row.cells.map((cell, index) => (
                  <RubyNote key={heads[index]} text={cell} style={[styles.cell, styles.cellText, { color: colors.text }]} />
                ))}
              </View>
            </View>
          ))}
          <View style={[styles.point, { borderTopColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Example</Text>
            <View style={styles.cells}>
              {examples.map((example, index) => (
                <Pressable
                  key={heads[index]}
                  onPress={() => void speakJapanese(rubyPlainText(parseRubyText(example.ja)))}
                  accessibilityRole="button"
                  accessibilityLabel={`${stripRuby(example.ja)}, ${example.en}`}
                  style={({ pressed }) => [styles.cell, styles.example, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                >
                  <RubyText text={example.ja} fontSize={Type.md} />
                  <Text style={[styles.english, { color: colors.textSecondary }]}>{example.en}</Text>
                </Pressable>
              ))}
            </View>
          </View>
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
  title: {
    minWidth: 76,
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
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
  cells: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  cell: {
    flex: 1,
  },
  head: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  point: {
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
  },
  cellText: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  example: {
    gap: 2,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
});
