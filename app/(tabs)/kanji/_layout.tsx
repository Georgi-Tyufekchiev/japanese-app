import { Stack } from 'expo-router';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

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
      <Stack.Screen
        name="word/[id]"
        options={{ title: '', presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true }}
      />
      <Stack.Screen
        name="compare"
        options={{ title: '', presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true }}
      />
      <Stack.Screen
        name="lists"
        options={{ title: 'Tags', presentation: 'formSheet', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }}
      />
      <Stack.Screen name="sentence" options={{ title: '', presentation: 'modal' }} />
    </Stack>
  );
}
