import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export interface Option<T> {
  value: T;
  label: string;
}

interface OptionSheetProps<T> {
  visible: boolean;
  title: string;
  options: readonly Option<T>[];
  selected: T;
  onSelect: (value: T) => void;
  onClose: () => void;
  /** Called once the sheet has finished closing. A prompt shown before then never gets the keyboard on iOS. */
  onDismiss?: () => void;
}

/** Bottom sheet with a single-choice list (study source, list, difficulty …). */
export function OptionSheet<T extends string | number>({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
  onDismiss,
}: OptionSheetProps<T>) {
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose} onDismiss={onDismiss} style={styles.sheet}>
      <ScrollView>
        {options.map((option) => {
          const isSelected = option.value === selected;
          return (
            <Pressable
              key={String(option.value)}
              onPress={() => {
                void Haptics.selectionAsync();
                onSelect(option.value);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [
                styles.option,
                { borderBottomColor: colors.border, backgroundColor: pressed ? colors.border : 'transparent' },
              ]}
            >
              <Text style={[styles.optionLabel, { color: isSelected ? colors.indigoText : colors.text }]}>
                {option.label}
              </Text>
              {isSelected ? <Check color={colors.indigo} size={IconSize.md} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    maxHeight: '70%',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.ms,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.body,
  },
});
