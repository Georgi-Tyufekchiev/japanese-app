import { ChevronLeft, Settings, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconSize, Radius, Spacing } from '@/constants/theme';

import { R, Scrim } from './palette';
import { SHARED } from './shared';

interface TopBarProps {
  topInset: number;
  onBack: () => void;
  onSettings: () => void;
}

/** Back in the left corner, the settings in the right one, each on a small disc of the page's indigo so it shows over any picture. */
export function TopBar({ topInset, onBack, onSettings }: TopBarProps) {
  const button = (Icon: LucideIcon, label: string, side: object, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, side, { top: topInset + Spacing.sm }, pressed && SHARED.pressed]}
    >
      <View style={styles.disc}>
        <Icon size={IconSize.lg} color={R.text} />
      </View>
    </Pressable>
  );
  return (
    <>
      {button(ChevronLeft, 'Back', { left: Spacing.sm }, onBack)}
      {button(Settings, 'Settings', { right: Spacing.sm }, onSettings)}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Scrim.disc,
  },
});
