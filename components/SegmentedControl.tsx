import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Fonts, MaxScale, PRESSED_OPACITY, Spacing, Type, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export interface Segment<K extends string> {
  key: K;
  label: string;
}

interface SegmentedControlProps<K extends string> {
  segments: readonly Segment<K>[];
  selected: K;
  onSelect: (key: K) => void;
  /** Names the group for VoiceOver ("Lesson parts"). */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  /** The colours of a screen that is always dark; the phone's theme when omitted. */
  colors?: ThemeColors;
}

/**
 * The parts of a page as text tabs on one hairline, spread across the width, with a 2 pt indigo underline under the
 * one showing (its label semibold too, so it is not told apart by colour alone). A tap gives the selection haptic.
 */
export function SegmentedControl<K extends string>({
  segments,
  selected,
  onSelect,
  accessibilityLabel,
  style,
  colors: own,
}: SegmentedControlProps<K>) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  return (
    <View
      style={[styles.row, { borderBottomColor: colors.border }, style]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {segments.map(({ key, label }) => {
        const checked = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => {
              if (checked) return;
              void Haptics.selectionAsync();
              onSelect(key);
            }}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked }}
            style={({ pressed }) => [styles.segment, { opacity: pressed && !checked ? PRESSED_OPACITY : 1 }]}
          >
            <Text
              style={[styles.label, { color: checked ? colors.indigoText : colors.textSecondary }, checked && styles.checked]}
              numberOfLines={1}
              // Four to a phone's width: at the largest text sizes a label shrinks a little rather than cut off.
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={MaxScale.label}
            >
              {label}
            </Text>
            {checked ? <View style={[styles.underline, { backgroundColor: colors.indigo }]} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flexShrink: 1,
    minWidth: 44,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  checked: {
    fontWeight: '600',
  },
  underline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
  },
});
