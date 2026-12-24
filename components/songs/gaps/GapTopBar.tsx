import { Settings, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { R } from './palette';

interface TopBarProps {
  title: string;
  /** How many were answered right so far. */
  right: number;
  topInset: number;
  onLeave: () => void;
  onSettings: () => void;
}

/** Close, the song, how many were right, the settings. */
export function GapTopBar({ title, right, topInset, onLeave, onSettings }: TopBarProps) {
  return (
    <View style={[styles.topbar, { paddingTop: topInset }]}>
      <View style={styles.topRow}>
        <Pressable onPress={onLeave} accessibilityRole="button" accessibilityLabel="Back to songs" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <X size={IconSize.lg} color={R.text} />
        </Pressable>
        <Text style={styles.songTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text maxFontSizeMultiplier={1.2} style={styles.right}>
          {`${right} right`}
        </Text>
        <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel="Settings" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <Settings size={IconSize.lg} color={R.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: {},
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 52,
    paddingHorizontal: Spacing.xs,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  songTitle: {
    flex: 1,
    marginHorizontal: Spacing.xs,
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  right: {
    minWidth: 64, // two digits do not push the song title
    textAlign: 'right',
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.sageText,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
