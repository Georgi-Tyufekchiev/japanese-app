import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface SettingRowProps {
  name: string;
  /** One line under the name on what the setting does. */
  note?: string;
  /** The control at the right: a Switch, a Stepper or a value. */
  children?: ReactNode;
  /** Makes the whole row a button (e.g. opening a picker). */
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** A setting: its name (and a note) on the left, its control on the right. */
export function SettingRow({ name, note, children, onPress, disabled, accessibilityLabel }: SettingRowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        {note ? <Text style={[styles.note, { color: colors.textSecondary }]}>{note}</Text> : null}
      </View>
      {children}
    </>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
});
