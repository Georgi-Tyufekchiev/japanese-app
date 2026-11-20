import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { useNavStore } from '@/store/navStore';

import { activeNavKey, NavPanel, useNavSelect, type NavItem } from './NavPanel';

/** Widest the drawer gets; on a narrow phone it leaves a strip of the page showing to tap. */
const DRAWER_MAX_WIDTH = 320;
/** Swiping the drawer left this far (or flicking it) closes it. */
const SWIPE_CLOSE_DISTANCE = 60;
const SWIPE_CLOSE_VELOCITY = 0.5;

/**
 * iPhone: the navigation panel as a drawer that slides over the page from the left, opened by the menu button in the
 * tabs' headers; the tab bar stays. It closes on a choice, on a tap on the dimmed page, and on a swipe to the left
 * (on the drawer, not from the screen edge, which stays iOS's swipe-back). A tab opens at once, under the closing
 * drawer; a page (Settings, the journey) opens once the drawer has gone, as sheets do.
 */
export function NavDrawer(props: BottomTabBarProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const { width: windowWidth } = useWindowDimensions();
  const open = useNavStore((s) => s.drawerOpen);
  const setOpen = useNavStore((s) => s.setDrawerOpen);
  const select = useNavSelect(props);
  const width = Math.min(DRAWER_MAX_WIDTH, Math.round(windowWidth * 0.84));

  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  // 0 = hidden, 1 = shown; `drag` is how far the learner has pushed the drawer left.
  const [progress] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const pending = useRef<NavItem | null>(null);

  const runPending = () => {
    const item = pending.current;
    pending.current = null;
    if (item) select(item);
  };

  useEffect(() => {
    if (open) drag.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reduced ? 0 : open ? 260 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!finished || open) return;
      setMounted(false);
      // iOS reports the Modal gone in onDismiss; elsewhere it is gone now.
      if (Platform.OS !== 'ios') runPending();
    });
    return () => animation.stop();
    // runPending reads a ref and the latest select; it needn't restart the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, progress, drag, reduced]);

  const close = () => setOpen(false);

  const pan = useMemo(() => {
    const snapBack = () =>
      Animated.timing(drag, { toValue: 0, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const leftward = (dx: number, dy: number) => dx < -6 && Math.abs(dx) > Math.abs(dy);
    return PanResponder.create({
      // Capture, so a swipe that starts on a row still moves the drawer.
      onMoveShouldSetPanResponderCapture: (_event, g) => leftward(g.dx, g.dy),
      onPanResponderMove: (_event, g) => drag.setValue(Math.min(0, g.dx)),
      onPanResponderRelease: (_event, g) => {
        if (g.dx < -SWIPE_CLOSE_DISTANCE || g.vx < -SWIPE_CLOSE_VELOCITY) setOpen(false);
        else snapBack();
      },
      onPanResponderTerminate: snapBack,
    });
  }, [drag, setOpen]);

  const onSelect = (item: NavItem) => {
    if ('tab' in item) select(item);
    else pending.current = item;
    close();
  };

  const translateX = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }), drag);

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={close} onDismiss={runPending}>
      <View style={styles.root} {...pan.panHandlers}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close menu" />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={[
            styles.drawer,
            { width, backgroundColor: colors.background, borderRightColor: colors.border, transform: [{ translateX }] },
          ]}
        >
          <NavPanel
            active={activeNavKey(props.state)}
            onSelect={onSelect}
            topInset={props.insets.top + Spacing.md}
            bottomInset={props.insets.bottom}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
});
