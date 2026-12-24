import { Stack } from 'expo-router';

import { detailHeaderOptions } from '@/components/navigation/headerOptions';
import { IPAD_MENU_OPTIONS } from '@/components/navigation/MenuButton';
import { rootHeader } from '@/components/navigation/RootHeader';
import { useTheme } from '@/hooks/useTheme';

/** Pushes from other tabs (Today's lesson, the Lists page) pass `{ withAnchor: true }` and land on top of the hub. */
export const unstable_settings = { anchor: 'index' };

const sheet = { presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true } as const;

export default function LessonsStackLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        ...detailHeaderOptions(colors),
        ...IPAD_MENU_OPTIONS,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Lessons', header: rootHeader }} />
      <Stack.Screen name="[n]" options={{ title: 'Lesson' }} />
      <Stack.Screen name="reference" options={{ title: 'Reference' }} />
      <Stack.Screen name="grammar/[id]" options={{ title: '' }} />
      <Stack.Screen name="grammar/level/[level]" options={{ title: 'Grammar' }} />
      <Stack.Screen name="particles" options={{ title: 'Particles' }} />
      <Stack.Screen name="questions" options={{ title: 'Making questions' }} />
      <Stack.Screen name="connectors" options={{ title: 'Connectors' }} />
      <Stack.Screen name="giving" options={{ title: 'Giving & receiving' }} />
      <Stack.Screen name="endings" options={{ title: 'Sentence endings' }} />
      <Stack.Screen name="verbs" options={{ title: 'Verb forms' }} />
      <Stack.Screen name="kosoado" options={{ title: 'こそあど & pronouns' }} />
      <Stack.Screen name="numbers" options={{ title: 'Counters & numbers' }} />
      <Stack.Screen name="breakdown" options={{ title: 'Sentence breakdown' }} />
      <Stack.Screen name="word/[id]" options={{ title: '' }} />
      <Stack.Screen name="photo-words" options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }} />
      <Stack.Screen name="add-to-list" options={{ ...sheet, sheetAllowedDetents: [0.5, 1] }} />
    </Stack>
  );
}
