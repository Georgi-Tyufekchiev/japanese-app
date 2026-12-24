import { StyleSheet, Text } from 'react-native';

import { TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { hasJapanese } from '@/utils/photoWords';

/** A list's name as a row's title: in Mincho when it is Japanese. */
export function ListName({ name }: { name: string }) {
  const { colors } = useTheme();
  return <Text style={[hasJapanese(name) ? styles.japanese : styles.latin, { color: colors.text }]}>{name}</Text>;
}

const styles = StyleSheet.create({
  japanese: { ...TextStyles.jpRow },
  latin: { ...TextStyles.rowTitle },
});
