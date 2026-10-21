import { Stack } from 'expo-router';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

const sheet = { presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true } as const;

export default function KanjiStackLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.indigo,
        headerTitleStyle: { fontFamily: Fonts.uiBold, color: colors.text },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Kanji' }} />
      <Stack.Screen name="[literal]" options={{ title: '' }} />
      {/* Sheets render their own titles: a native header on a formSheet overlaps the scroll content. */}
      <Stack.Screen name="word/[id]" options={{ ...sheet, sheetAllowedDetents: [0.6, 1] }} />
      <Stack.Screen name="compare" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
      <Stack.Screen name="add-to-list" options={{ ...sheet, sheetAllowedDetents: [0.5, 1] }} />
      <Stack.Screen name="lists/index" options={{ title: 'Lists' }} />
      <Stack.Screen name="lists/[id]" options={{ title: '' }} />
      <Stack.Screen name="lists/paste" options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }} />
      <Stack.Screen name="trouble" options={{ title: 'Problem kanji' }} />
      <Stack.Screen name="sentence" options={{ title: '', presentation: 'modal' }} />
    </Stack>
  );
}
