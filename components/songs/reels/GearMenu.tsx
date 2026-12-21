import { ChevronLeft, Settings } from 'lucide-react-native';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';

import { R, Scrim } from './palette';

interface GearMenuProps {
  open: boolean;
  onToggle: () => void;
  topInset: number;
  furigana: boolean;
  onFurigana: (on: boolean) => void;
  onBack: () => void;
}

/** The gear in the top-left corner; it opens Furigana on / off and Back. */
export function GearMenu({ open, onToggle, topInset, furigana, onFurigana, onBack }: GearMenuProps) {
  return (
    <>
      {open ? <Pressable style={StyleSheet.absoluteFill} onPress={onToggle} accessibilityRole="button" accessibilityLabel="Close menu" /> : null}
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel="Settings"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.gear, { top: topInset + 8 }, pressed && styles.pressed]}
      >
        <Settings size={IconSize.lg} color={R.text} />
      </Pressable>
      {open ? (
        <View style={[styles.menu, { top: topInset + 8 + 48 }]}>
          <View style={styles.row}>
            <Text style={styles.label}>Furigana</Text>
            <Switch
              value={furigana}
              onValueChange={onFurigana}
              trackColor={{ true: R.sageFill, false: R.border }}
              accessibilityLabel="Furigana"
            />
          </View>
          <Pressable onPress={onBack} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Back</Text>
            <ChevronLeft size={IconSize.md} color={R.textSecondary} />
          </Pressable>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  gear: {
    position: 'absolute',
    left: Spacing.md - 4,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  menu: {
    position: 'absolute',
    left: Spacing.md - 4,
    minWidth: 200,
    paddingHorizontal: Spacing.md,
    backgroundColor: Scrim.glass,
    borderColor: Scrim.hairline,
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    gap: Spacing.md,
  },
  label: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
