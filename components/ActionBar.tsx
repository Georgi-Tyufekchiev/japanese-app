import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReadingColumn, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface ActionBarProps {
  /** The one primary action (a `FilledButton`), taking the width. */
  children: ReactNode;
  /** One small second action beside it. */
  secondary?: ReactNode;
  /** Ride above the keyboard while it is up (a page with a text field). */
  aboveKeyboard?: boolean;
  /** Keep clear of the home indicator. By default only on a page without the tab bar under it, which does that itself. */
  safeArea?: boolean;
}

/** Whether the page has the tab bar under it (set by the tabs' layout). */
export const AboveTabBar = createContext(false);

/** The home indicator's space: `full`, and `open` where no tab bar already keeps clear of it. */
export function useBottomInset(): { full: number; open: number } {
  const { bottom } = useSafeAreaInsets();
  return { full: bottom, open: use(AboveTabBar) ? 0 : bottom };
}

/** The keyboard's height while it is up, else 0. */
function useKeyboardHeight(on: boolean): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!on) return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [on]);
  return on ? height : 0;
}

/**
 * The bottom of a practice or detail page: its action at the thumb, outside the scrolling content. Put it after the
 * `ScrollView` in a `flex: 1` page.
 */
export function ActionBar({ children, secondary, aboveKeyboard = false, safeArea }: ActionBarProps) {
  const { colors } = useTheme();
  const insets = useBottomInset();
  const keyboard = useKeyboardHeight(aboveKeyboard);
  const bottom = keyboard > 0 ? keyboard + Spacing.ms : Math.max(safeArea === undefined ? insets.open : safeArea ? insets.full : 0, Spacing.md);
  return (
    <View style={[styles.bar, { backgroundColor: colors.background, paddingBottom: bottom }]}>
      <View style={styles.primary}>{children}</View>
      {secondary}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    ...ReadingColumn,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.ms,
    paddingTop: Spacing.ms,
    paddingHorizontal: Spacing.md,
  },
  primary: {
    flex: 1,
    justifyContent: 'center',
  },
});
