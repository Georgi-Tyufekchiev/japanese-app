import { StyleSheet, Text, View } from 'react-native';

import { MaxScale, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A section's large figure, with what it counts beside it (under it when they don't fit). */
export function BigCount({ value, text }: { value: string | number; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.count}>
      <Text style={[styles.numeral, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
        {value}
      </Text>
      <Text style={[styles.of, { color: colors.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  count: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: Spacing.sm,
  },
  numeral: {
    ...TextStyles.numeral,
  },
  of: {
    ...TextStyles.rowTitle,
    flexShrink: 1,
  },
});
