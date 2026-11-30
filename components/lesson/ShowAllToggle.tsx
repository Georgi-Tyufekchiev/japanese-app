import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** "Show all 6" / "Show fewer" under a short list (the lesson page's lines), as the word page's "More examples". */
export function ShowAllToggle({
  expanded,
  onToggle,
  more,
  less = 'Show fewer',
}: {
  expanded: boolean;
  onToggle: () => void;
  /** The label while collapsed: "Show all 6". */
  more: string;
  less?: string;
}) {
  const { colors } = useTheme();
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      hitSlop={8}
      style={({ pressed }) => [styles.toggle, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.toggleLabel, { color: colors.indigoText }]}>{expanded ? less : more}</Text>
      <Chevron color={colors.indigoText} size={IconSize.sm} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  toggleLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
});
