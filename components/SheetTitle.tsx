import { StyleSheet, Text } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** Title rendered inside a form sheet's content, in place of a native header. */
export function SheetTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: Fonts.uiBold,
    fontSize: 17,
    textAlign: 'center',
  },
});
