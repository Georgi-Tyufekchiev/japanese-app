import { Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** What VoiceOver calls the field. */
  label: string;
  /** The Search key (the field otherwise filters as the learner types). */
  onSubmit?: () => void;
  /** The colours of a screen that is always dark; the phone's theme when omitted. */
  colors?: ThemeColors;
  style?: StyleProp<ViewStyle>;
}

/**
 * The search box of the Words and Kanji tabs (a magnifier, a clear button while there is text, the Search key), for
 * the filters inside lists, My words and the Lists page. Its outline is 1 pt, 2 pt indigo while focused.
 */
export function SearchField({ value, onChangeText, placeholder, label, onSubmit, colors: own, style }: SearchFieldProps) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: colors.surface, borderColor: colors.textSecondary },
        focused && [styles.focused, { borderColor: colors.indigo }],
        style,
      ]}
    >
      <Search color={colors.textSecondary} size={IconSize.md} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, { color: colors.text }]}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={label}
      />
      {value !== '' ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear"
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <X color={colors.textSecondary} size={IconSize.md} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 48,
    paddingLeft: Spacing.ms,
    paddingRight: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  // The extra point of outline comes out of the padding, so nothing moves on focus.
  focused: {
    borderWidth: 2,
    paddingLeft: Spacing.ms - 1,
    paddingRight: Spacing.xs - 1,
  },
  input: {
    flex: 1,
    // Lets the field shrink on a narrow phone, so the clear button stays inside the box.
    minWidth: 0,
    paddingVertical: Spacing.ms,
    fontFamily: Fonts.ui,
    fontSize: Type.body,
  },
  clear: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
