import { Stack } from 'expo-router';

import { IPAD_MENU_OPTIONS, MenuButton } from '@/components/navigation/MenuButton';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export const unstable_settings = { anchor: 'index' };

/** The menu button (the side panel on iPad, the drawer on iPhone) on the tab's first page (on iPad every page has it, `IPAD_MENU_OPTIONS`). */
const menuButton = () => <MenuButton />;

export default function SongsStackLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.indigo,
        headerTitleStyle: { fontFamily: Fonts.uiBold, color: colors.text },
        contentStyle: { backgroundColor: colors.background },
        ...IPAD_MENU_OPTIONS,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Songs', headerLeft: menuButton }} />
      <Stack.Screen name="add" options={{ title: 'Add a song' }} />
    </Stack>
  );
}
