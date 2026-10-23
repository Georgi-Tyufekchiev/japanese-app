import * as Haptics from 'expo-haptics';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FilledButton } from '@/components/FilledButton';
import type { Option } from '@/components/OptionSheet';
import { Fonts, Spacing, withAlpha } from '@/constants/theme';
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
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const anyActive = sections.some((section) => section.selected !== 'all');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close filters" />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + Spacing.md }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          {anyActive ? (
            <Pressable onPress={onClearAll} hitSlop={8} accessibilityRole="button">
              <Text style={[styles.clear, { color: colors.vermilion }]}>Clear all</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={styles.sections}>
          {sections.map((section) => (
            <View key={section.key} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{section.title}</Text>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {section.options.map((option) => {
                  const selected = option.value === section.selected;
                  const accent = section.colorFor?.(option.value) ?? colors.indigo;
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
                          backgroundColor: selected ? accent : withAlpha(accent, 0.1),
                          borderColor: selected ? accent : withAlpha(accent, 0.3),
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.chipLabel, { color: selected ? (isDark ? '#14120F' : '#FFFFFF') : colors.text }]} numberOfLines={1}>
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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  title: {
    fontFamily: Fonts.uiBold,
    fontSize: 20,
  },
  clear: {
    fontFamily: Fonts.latin,
    fontSize: 15,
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
  sectionTitle: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.md - 4,
    paddingVertical: Spacing.xs + 3,
    borderRadius: 16,
    borderWidth: 1,
    maxWidth: '100%',
  },
  chipLabel: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  done: {
    marginHorizontal: Spacing.lg,
  },
});
