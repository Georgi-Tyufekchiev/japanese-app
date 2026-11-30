import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { IconSize, PRESSED_OPACITY, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** The ‹ › beside a lesson's title (the Lessons hub and the lesson page): step to the previous or next lesson. */
export function StepButton({
  direction,
  disabled,
  onPress,
}: {
  direction: 'previous' | 'next';
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const Icon = direction === 'previous' ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={direction === 'previous' ? 'Previous lesson' : 'Next lesson'}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: disabled ? 0.35 : pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Icon color={colors.text} size={IconSize.md} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
