import { Text, type StyleProp, type TextStyle } from 'react-native';

import { SECTION_TITLE_STYLE } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** The small uppercase label over a card, section or sheet ("WRITING REVIEW", "PRACTICE"). */
export function SectionTitle({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  return <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }, style]}>{children}</Text>;
}
