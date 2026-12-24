import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReducedMotion } from '@/components/Motion';
import { Colors, Radius, Spacing, TextStyles } from '@/constants/theme';
import { useToastStore } from '@/store/toastStore';

/** Above the tab bar (49) and a bottom action or selection bar (about 90). */
const CLEARANCE = 49 + 90;

/**
 * The app's short message, over every screen (mounted once in the root layout): a dark bar near the bottom, said to
 * VoiceOver, gone by itself. Touches pass through it; Reduce Motion: no fade or rise.
 */
export function PhoneToast() {
  const toast = useToastStore((state) => state.toast);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!toast) return;
    AccessibilityInfo.announceForAccessibility(toast.text);
    if (reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [toast, reduced, progress]);

  if (!toast) return null;
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });
  return (
    <View style={[styles.wrap, { bottom: insets.bottom + CLEARANCE }]} pointerEvents="none">
      <Animated.View style={[styles.bar, { opacity: progress, transform: [{ translateY }] }]}>
        <Text style={styles.text}>{toast.text}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    alignItems: 'center',
  },
  // Dark in either appearance.
  bar: {
    maxWidth: 600,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.ms,
    backgroundColor: Colors.dark.surface,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.dark.border,
  },
  text: {
    ...TextStyles.rowDetail,
    color: Colors.dark.text,
    textAlign: 'center',
  },
});
