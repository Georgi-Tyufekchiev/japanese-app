import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { accentFill, Fonts, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type, withAlpha } from '@/constants/theme';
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
}

/**
 * One of a few parts of a page, side by side in `FilterChip`'s look (tinted when off, the indigo fill when on), each
 * an equal share of the row. A new control because a page with four parts (the lesson page) is not a filter or a
 * sheet choice: docs/ui-standard-phone.md 8 ("a new kind of control needs a reason"). A tap gives the selection haptic.
 */
export function SegmentedControl<K extends string>({
  segments,
  selected,
  onSelect,
  accessibilityLabel,
  style,
}: SegmentedControlProps<K>) {
  const { colors } = useTheme();
  const on = accentFill(colors, 'indigo');
  return (
    <View style={[styles.row, style]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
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
            style={({ pressed }) => [
              styles.segment,
              {
                backgroundColor: checked ? on.fill : withAlpha(colors.indigo, 0.1),
                borderColor: checked ? on.fill : withAlpha(colors.indigo, 0.3),
                opacity: pressed && !checked ? PRESSED_OPACITY : 1,
              },
            ]}
          >
            <Text
              style={[styles.label, { color: checked ? on.foreground : colors.text }]}
              numberOfLines={1}
              // Four to a phone's width: at the largest text sizes a label shrinks a little rather than cut off.
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={MaxScale.label}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
