import { ChevronLeft, Settings, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { IconSize, Spacing } from '@/constants/theme';

import { R } from './palette';
import { SHARED } from './shared';

interface TopBarProps {
  topInset: number;
  onBack: () => void;
  onSettings: () => void;
}

/** Back in the left corner, the settings in the right one: plain white icons over the picture. */
export function TopBar({ topInset, onBack, onSettings }: TopBarProps) {
  const button = (Icon: LucideIcon, label: string, side: object, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, SHARED.iconShadow, side, { top: topInset + Spacing.sm }, pressed && SHARED.pressed]}
    >
      <Icon size={IconSize.lg} color={R.text} strokeWidth={2} />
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
});
