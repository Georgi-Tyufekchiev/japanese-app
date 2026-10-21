import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface FilledButtonProps {
  label: string;
  onPress: () => void;
  /** Background colour; defaults to indigo. */
  color?: string;
  disabled?: boolean;
  /** Show a trailing chevron (for "Next"). */
  chevron?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Solid action button used by review sessions and drills (Pass, Fail, Next, Done). */
export function FilledButton({ label, onPress, color, disabled = false, chevron = false, style }: FilledButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: color ?? colors.indigo, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
      {chevron ? <ChevronRight color="#FFFFFF" size={18} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
    borderRadius: 12,
  },
  label: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '600',
  },
});
