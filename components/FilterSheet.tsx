import * as Haptics from 'expo-haptics';
import { Circle, CircleCheck } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import type { Option } from '@/components/OptionSheet';
import { SectionTitle } from '@/components/SectionTitle';
import { accentFill, Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type, withAlpha } from '@/constants/theme';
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

interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Accent when selected (e.g. a JLPT colour); indigo by default. */
  accent?: string;
  /** One of several that can be on: a check shows beside the label (never colour alone) and it reads as a checkbox. */
  multi?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/**
 * One choice chip: tinted when off, filled when on. A single choice reads as a radio; `multi` chips show a check circle, empty when off.
 * A tap gives the selection haptic.
 */
export function FilterChip({
  label,
  selected,
  onPress,
  accent: given,
  multi = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
}: FilterChipProps) {
  const { colors } = useTheme();
  const accent = given ?? colors.indigo;
  // The default indigo chip takes the indigo fill and its paired ink; a given colour (JLPT) keeps onAccent.
  const indigoChip = accent === colors.indigo ? accentFill(colors, 'indigo') : null;
  const fill = indigoChip ? indigoChip.fill : accent;
  const ink = indigoChip ? indigoChip.foreground : colors.onAccent;
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      disabled={disabled}
      // The chip is about 37 tall; 4 above and below reach 45 and, with the 8 gap between rows, never overlap.
      hitSlop={{ top: Spacing.xs, bottom: Spacing.xs }}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={multi ? { checked: selected, disabled } : { selected, disabled }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? fill : withAlpha(accent, 0.1),
          borderColor: selected ? fill : withAlpha(accent, 0.3),
          opacity: disabled ? 0.45 : pressed ? PRESSED_OPACITY : 1,
        },
      ]}
    >
      {/* On or off, the mark takes the same room, so toggling never re-wraps the row. */}
      {multi ? (
        selected ? (
          <CircleCheck color={ink} size={IconSize.sm} />
        ) : (
          <Circle color={colors.textSecondary} size={IconSize.sm} />
        )
      ) : null}
      <Text
        style={[styles.chipLabel, { color: selected ? ink : colors.text }]}
        numberOfLines={1}
        maxFontSizeMultiplier={MaxScale.label}
      >
        {label}
      </Text>
    </Pressable>
  );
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
          <Pressable
            onPress={onClearAll}
            accessibilityRole="button"
            style={({ pressed }) => [styles.clearButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.clear, { color: colors.textSecondary }]}>Clear all</Text>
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
                return (
                  <FilterChip
                    key={String(option.value)}
                    label={option.label}
                    selected={option.value === section.selected}
                    accent={section.colorFor?.(option.value)}
                    onPress={() => onSelect(section.key, option.value)}
                  />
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
  clearButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clear: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  sections: {
    paddingHorizontal: Spacing.md,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    // A one-digit count chip still reaches the 44 target width.
    minWidth: 44,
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
    fontVariant: ['tabular-nums'],
  },
  done: {
    marginHorizontal: Spacing.md,
  },
});
