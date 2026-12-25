import { Stack } from 'expo-router';

import { detailHeaderOptions } from '@/components/navigation/headerOptions';
import { IPAD_MENU_OPTIONS } from '@/components/navigation/MenuButton';
import { rootHeader } from '@/components/navigation/RootHeader';
import { useTheme } from '@/hooks/useTheme';

export const unstable_settings = { anchor: 'index' };

export default function SongsStackLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        ...detailHeaderOptions(colors),
        ...IPAD_MENU_OPTIONS,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Songs', header: rootHeader }} />
      <Stack.Screen name="add" options={{ title: 'Add a song' }} />
      <Stack.Screen name="liked" options={{ title: 'Liked' }} />
    </Stack>
  );
}
