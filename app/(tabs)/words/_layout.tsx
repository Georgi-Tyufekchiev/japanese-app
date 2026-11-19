import { Stack } from 'expo-router';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export const unstable_settings = { anchor: 'index' };

export default function WordsStackLayout() {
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
      <Stack.Screen name="index" options={{ title: 'Words' }} />
      <Stack.Screen name="[id]" options={{ title: '' }} />
      <Stack.Screen name="breakdown" options={{ title: 'Sentence breakdown' }} />
      <Stack.Screen name="grammar" options={{ title: 'Grammar' }} />
      <Stack.Screen name="grammar/[id]" options={{ title: '' }} />
      <Stack.Screen name="grammar/level/[level]" options={{ title: 'Grammar' }} />
      <Stack.Screen name="lesson/[n]" options={{ title: 'Lesson' }} />
      <Stack.Screen name="questions" options={{ title: 'Making questions' }} />
      <Stack.Screen name="connectors" options={{ title: 'Connectors' }} />
      <Stack.Screen name="kosoado" options={{ title: 'こそあど & pronouns' }} />
      <Stack.Screen name="numbers" options={{ title: 'Counters & numbers' }} />
      <Stack.Screen name="my-words" options={{ title: 'My words' }} />
      <Stack.Screen name="saved-lines" options={{ title: 'Saved lines' }} />
      <Stack.Screen name="saved-line/[key]" options={{ title: 'Saved line' }} />
      <Stack.Screen
        name="import"
        options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.7, 1] }}
      />
      <Stack.Screen
        name="photo-words"
        options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.7, 1] }}
      />
      <Stack.Screen
        name="add-to-list"
        options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.5, 1] }}
      />
    </Stack>
  );
}
