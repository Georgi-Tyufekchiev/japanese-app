import { useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/**
 * A field to type a name or a passage into, drawn as `SearchField` is: a 1 pt outline, 2 pt indigo while focused.
 * `label` names it for VoiceOver.
 */
export function TextField({ label, style, multiline, ...props }: TextInputProps & { label: string }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      multiline={multiline}
      accessibilityLabel={label}
      placeholderTextColor={colors.textSecondary}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        styles.field,
        multiline && styles.multiline,
        { color: colors.text, backgroundColor: colors.surface, borderColor: colors.textSecondary },
        focused && [styles.focused, { borderColor: colors.indigo }],
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.ms,
    paddingVertical: Spacing.sm,
    fontFamily: Fonts.ui,
    fontSize: Type.body,
  },
  multiline: {
    minHeight: 120,
    paddingVertical: Spacing.ms,
    textAlignVertical: 'top',
  },
  // The extra point of outline comes out of the padding, so the text doesn't move on focus.
  focused: {
    borderWidth: 2,
    paddingHorizontal: Spacing.ms - 1,
  },
});
