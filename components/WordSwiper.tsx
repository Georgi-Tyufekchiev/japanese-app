import * as Haptics from 'expo-haptics';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useMemo, type ReactNode } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSize, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** How far (points) a mostly sideways swipe must travel to change word. */
const SWIPE_DISTANCE = 60;

/** The `siblings` route param: the ids of the list a word was opened from, in its order. */
export function encodeSiblings(ids: readonly number[]): string {
  return ids.join(',');
}

export function decodeSiblings(param: string | undefined): number[] {
  return param ? param.split(',').map(Number).filter(Number.isInteger) : [];
}

interface WordSwiperProps {
  id: number;
  /** The words of the list the page was opened from; with fewer than two there is nothing to swipe. */
  siblings: readonly number[];
  onChange: (id: number) => void;
  children: ReactNode;
}

/**
 * A word page opened from a list: swipe left / right (or tap the chevrons) for the next / previous word
 * of the list, so the learner doesn't go back to the list for each one. Vertical scrolling is untouched.
 */
export function WordSwiper({ id, siblings, onChange, children }: WordSwiperProps) {
  const { colors } = useTheme();
  const index = siblings.indexOf(id);
  const prev = index > 0 ? siblings[index - 1] : null;
  const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;

  const responder = useMemo(() => {
    const go = (target: number | null) => {
      if (target === null) return;
      void Haptics.selectionAsync();
      onChange(target);
    };
    return PanResponder.create({
      // Capture only clearly sideways moves, so taps and vertical scrolls reach the page.
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderRelease: (_, g) => {
        if (g.dx <= -SWIPE_DISTANCE) go(next);
        else if (g.dx >= SWIPE_DISTANCE) go(prev);
      },
      onPanResponderTerminationRequest: () => true,
    });
  }, [prev, next, onChange]);

  if (index < 0 || siblings.length < 2) return <>{children}</>;

  const arrow = (target: number | null, Icon: typeof ChevronLeft, label: string) => (
    <Pressable
      onPress={() => target !== null && onChange(target)}
      disabled={target === null}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.arrow, { opacity: target === null ? 0.25 : pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Icon size={IconSize.md} color={colors.indigo} />
    </Pressable>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} {...responder.panHandlers}>
      <View style={styles.bar}>
        {arrow(prev, ChevronLeft, 'Previous word')}
        <Text style={[styles.position, { color: colors.textSecondary }]}>
          {index + 1} of {siblings.length}
        </Text>
        {arrow(next, ChevronRight, 'Next word')}
      </View>
      <View style={styles.screen}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  position: { ...TextStyles.meta, fontVariant: ['tabular-nums'], minWidth: 64, textAlign: 'center' },
});
