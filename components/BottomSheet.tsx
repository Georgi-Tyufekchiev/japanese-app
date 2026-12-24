import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReducedMotion } from '@/components/Motion';
import { Radius, SCRIM, SHEET_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Called once the sheet has finished closing: open the next sheet or prompt from here, not before. */
  onDismiss?: () => void;
  /** At the right of the title, e.g. "Clear all". */
  headerAction?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Dragging the grab handle down this far (or flicking it) closes the sheet. */
const DRAG_CLOSE_DISTANCE = 80;
const DRAG_CLOSE_VELOCITY = 0.8;

/**
 * A sheet that slides up over a dimmed screen (tap outside, drag the handle down, or the system back gesture to
 * close), on the surface colour, with its title at the left. Only the sheet moves: the dim layer fades.
 */
export function BottomSheet({ visible, title, onClose, onDismiss, headerAction, children, style }: BottomSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();

  // The Modal stays up while the sheet slides away, then closes (so `onDismiss` still means "finished closing").
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  // 0 = hidden, 1 = shown; `drag` is how far the learner has pulled the sheet down.
  const [progress] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) drag.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduced ? 0 : visible ? 280 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => animation.stop();
  }, [visible, progress, drag, reduced]);

  const pan = useMemo(() => {
    const snapBack = () =>
      Animated.timing(drag, { toValue: 0, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, g) => g.dy > 4 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_event, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_event, g) => {
        if (g.dy > DRAG_CLOSE_DISTANCE || g.vy > DRAG_CLOSE_VELOCITY) onClose();
        else snapBack();
      },
      onPanResponderTerminate: snapBack,
    });
  }, [drag, onClose]);

  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [windowHeight, 0] }), drag);

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} onDismiss={onDismiss}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View
          onAccessibilityEscape={onClose}
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + Spacing.md, transform: [{ translateY }] },
            style,
          ]}
        >
          <View {...pan.panHandlers}>
            <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            <View style={styles.header}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} numberOfLines={2}>
                {title}
              </Text>
              {headerAction}
            </View>
          </View>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: SCRIM,
  },
  // No wider than a phone's sheet grows to, so it sits in the middle of an iPad.
  sheet: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    maxHeight: '85%',
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingTop: Spacing.sm,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: Spacing.xs,
    borderRadius: Radius.pill,
    marginBottom: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  title: {
    ...SHEET_TITLE_STYLE,
    fontSize: Type.lg,
    flexShrink: 1,
  },
});
