import { Search } from 'lucide-react-native';
import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type, type ThemeColors } from '@/constants/theme';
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
 * The search box of the Words and Kanji tabs (a magnifier, the native clear button while typing, the
 * Search key), for the filters inside lists, My words and the Lists page.
 */
export function SearchField({ value, onChangeText, placeholder, label, onSubmit, colors: own, style }: SearchFieldProps) {
  const theme = useTheme();
  const colors = own ?? theme.colors;
  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      <Search color={colors.textSecondary} size={IconSize.md} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, { color: colors.text }]}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.md - 2,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    paddingVertical: Spacing.sm + 4,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
});
