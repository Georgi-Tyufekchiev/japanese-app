import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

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

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Solid action button used by review sessions and drills (Pass, Fail, Next, Done); squishes when pressed. */
export function FilledButton({ label, onPress, color, disabled = false, chevron = false, style }: FilledButtonProps) {
  const { colors } = useTheme();
  const [scale] = useState(() => new Animated.Value(1));
  const springTo = (toValue: number) =>
    Animated.spring(scale, { toValue, friction: 5, tension: 300, useNativeDriver: true }).start();
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => springTo(0.95)}
      onPressOut={() => springTo(1)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={[
        styles.button,
        { backgroundColor: color ?? colors.indigo, opacity: disabled ? 0.45 : 1, transform: [{ scale }] },
        style,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
      {chevron ? <ChevronRight color="#FFFFFF" size={18} /> : null}
    </AnimatedPressable>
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
