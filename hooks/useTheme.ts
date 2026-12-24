import { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';

import { Colors, type ThemeColors } from '@/constants/theme';

/** True under a surface that is dark whatever the phone's appearance (Reels and its sheets), so shared pieces on it match. */
export const AlwaysDark = createContext(false);

export function useTheme(): { colors: ThemeColors; isDark: boolean } {
  const forced = useContext(AlwaysDark);
  const isDark = useColorScheme() === 'dark' || forced;
  return { colors: isDark ? Colors.dark : Colors.light, isDark };
}
