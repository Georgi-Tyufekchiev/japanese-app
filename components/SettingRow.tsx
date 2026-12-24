import { cloneElement, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View, type SwitchProps } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface SettingRowProps {
  name: string;
  /** One line under the name on what the setting does. */
  note?: string;
  /** How the setting works, behind a "?" beside its name (a string, or an array of short paragraphs). */
  info?: string | string[];
  /** The control at the right: a Switch, a Stepper or a value. */
  children?: ReactNode;
  /** Makes the whole row a button (e.g. opening a picker). */
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** A hairline under the row, between the rows of a plain list. */
  divider?: boolean;
}

/** A setting: its name (and a note) on the left, its control on the right. */
export function SettingRow({ name, note, info, children, onPress, disabled, accessibilityLabel, divider = false }: SettingRowProps) {
  const { colors } = useTheme();
  // A Switch is read on its own, so it takes the row's name unless it has one.
  const control =
    isValidElement<SwitchProps>(children) && children.type === Switch && !children.props.accessibilityLabel
      ? cloneElement(children, { accessibilityLabel: name })
      : children;
  const content = (
    <>
      <View style={styles.text}>
        {info ? (
          <View style={styles.nameLine}>
            <Text style={[styles.name, styles.shrink, { color: colors.text }]}>{name}</Text>
            <InfoButton title={name} text={info} />
          </View>
        ) : (
          <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        )}
        {note ? <Text style={[styles.note, { color: colors.textSecondary }]}>{note}</Text> : null}
      </View>
      {control}
    </>
  );
  const line = divider ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border } : null;
  return onPress ? (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.row, line, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={[styles.row, line]}>{content}</View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingVertical: Spacing.xs,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  name: {
    ...TextStyles.rowTitle,
  },
  // A long name wraps beside its "?" rather than pushing it off a narrow screen.
  shrink: {
    flexShrink: 1,
  },
  note: {
    ...TextStyles.rowDetail,
  },
});
