import { Fonts, Type, type ThemeColors } from '@/constants/theme';

/**
 * The native header of every page past a tab's first one: page colour, no shadow, indigo back button, a 17 pt
 * semibold title. Root pages use `RootHeader` instead.
 */
export function detailHeaderOptions(colors: ThemeColors) {
  return {
    headerStyle: { backgroundColor: colors.background },
    headerShadowVisible: false,
    headerTintColor: colors.indigo,
    // The system face falls back to Hiragino for a Japanese title.
    headerTitleStyle: { fontFamily: Fonts.latin, fontSize: Type.button, fontWeight: '600', color: colors.text },
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: colors.background },
  } as const;
}
