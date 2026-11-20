import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { useNavStore } from '@/store/navStore';

import { activeNavKey, NavPanel, useNavSelect } from './NavPanel';

/** Width of the iPad's side panel. */
export const SIDEBAR_WIDTH = 260;

/**
 * iPad: the tab bar as a column on the left (the Tabs' `tabBar`, so it gets the tabs' state). The menu button in the
 * page headers slides it shut, and the page then takes the full width; it slides in again the same way.
 */
export function SideBar(props: BottomTabBarProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const open = useNavStore((s) => s.sidebarOpen);
  const select = useNavSelect(props);
  const [width] = useState(() => new Animated.Value(open ? SIDEBAR_WIDTH : 0));
  // The stored choice arrives once at launch: take it without animating, so a closed panel doesn't slide shut.
  const settled = useRef(false);
  const loaded = useNavStore((s) => s.sidebarLoaded);

  useEffect(() => {
    const target = open ? SIDEBAR_WIDTH : 0;
    if (!settled.current) {
      width.setValue(target);
      if (loaded) settled.current = true;
      return;
    }
    const animation = Animated.timing(width, {
      toValue: target,
      duration: reduced ? 0 : 260,
      easing: Easing.out(Easing.cubic),
      // Width can't run on the native driver; the panel is plain rows, so the JS thread keeps up.
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [open, loaded, reduced, width]);

  return (
    <Animated.View
      style={[styles.clip, { width }]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
    >
      <View style={[styles.panel, { backgroundColor: colors.background, borderRightColor: colors.border }]}>
        <NavPanel
          active={activeNavKey(props.state)}
          onSelect={select}
          topInset={props.insets.top + Spacing.md}
          bottomInset={props.insets.bottom}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
  // Fixed width inside the clip, so the rows slide out of view instead of squeezing.
  panel: {
    flex: 1,
    width: SIDEBAR_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
});
