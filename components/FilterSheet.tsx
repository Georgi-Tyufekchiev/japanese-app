import * as Haptics from 'expo-haptics';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import type { Option } from '@/components/OptionSheet';
import { SectionTitle } from '@/components/SectionTitle';
import { accentFill, Fonts, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export interface FilterSection<K extends string> {
  key: K;
  title: string;
  options: readonly Option<string | number>[];
  selected: string | number;
  /** Accent for an option when selected (e.g. its JLPT colour); indigo by default. */
  colorFor?: (value: string | number) => string | undefined;
}

interface FilterSheetProps<K extends string> {
  visible: boolean;
  /** Sheet heading; "Filter kanji" by default. */
  title?: string;
  sections: FilterSection<K>[];
  onSelect: (key: K, value: string | number) => void;
  onClearAll: () => void;
  onClose: () => void;
}

/**
 * All of the browser's filters in one bottom sheet: one row of chips per filter. Choices apply
 * immediately, so the grid behind updates while the sheet is open.
 */
export function FilterSheet<K extends string>({
  visible,
  title = 'Filter kanji',
  sections,
  onSelect,
  onClearAll,
  onClose,
}: FilterSheetProps<K>) {
  const { colors } = useTheme();
  const anyActive = sections.some((section) => section.selected !== 'all');

  return (
    <BottomSheet
      visible={visible}
      title={title}
      onClose={onClose}
      headerAction={
        anyActive ? (
          <Pressable onPress={onClearAll} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.clear, { color: colors.vermilionText }]}>Clear all</Text>
          </Pressable>
        ) : null
      }
    >
      <ScrollView contentContainerStyle={styles.sections}>
        {sections.map((section) => (
          <View key={section.key} style={styles.section}>
            <SectionTitle>{section.title}</SectionTitle>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {section.options.map((option) => {
                const selected = option.value === section.selected;
                const accent = section.colorFor?.(option.value) ?? colors.indigo;
                // The default indigo chip takes the indigo fill and its paired ink; a given colour (JLPT) keeps onAccent.
                const indigoChip = accent === colors.indigo ? accentFill(colors, 'indigo') : null;
                const fill = indigoChip ? indigoChip.fill : accent;
                const ink = indigoChip ? indigoChip.foreground : colors.onAccent;
                return (
                  <Pressable
                    key={String(option.value)}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      onSelect(section.key, option.value);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        backgroundColor: selected ? fill : withAlpha(accent, 0.1),
                        borderColor: selected ? fill : withAlpha(accent, 0.3),
                        opacity: pressed ? PRESSED_OPACITY : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.chipLabel, { color: selected ? ink : colors.text }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      <FilledButton label="Done" onPress={onClose} style={styles.done} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  clear: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  sections: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.md - 4,
    paddingVertical: Spacing.xs + 3,
    borderRadius: Radius.lg,
    borderWidth: 1,
    maxWidth: '100%',
  },
  chipLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  done: {
    marginHorizontal: Spacing.lg,
  },
});
