import { Stack } from 'expo-router';

import { detailHeaderOptions } from '@/components/navigation/headerOptions';
import { IPAD_MENU_OPTIONS } from '@/components/navigation/MenuButton';
import { rootHeader } from '@/components/navigation/RootHeader';
import { useTheme } from '@/hooks/useTheme';

export const unstable_settings = { anchor: 'index' };

export default function WordsStackLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        ...detailHeaderOptions(colors),
        ...IPAD_MENU_OPTIONS,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Words', header: rootHeader }} />
      <Stack.Screen name="[id]" options={{ title: '' }} />
      <Stack.Screen name="breakdown" options={{ title: 'Sentence breakdown' }} />
      <Stack.Screen name="grammar/[id]" options={{ title: '' }} />
      <Stack.Screen name="lists/index" options={{ title: 'Lists' }} />
      <Stack.Screen name="lists/[id]" options={{ title: '' }} />
      <Stack.Screen name="lists/paste" options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.7, 1] }} />
      <Stack.Screen name="lists/import" options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.7, 1] }} />
      <Stack.Screen name="lists/photo-words" options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.7, 1] }} />
      {/* A kanji opened from a list stays in this stack, so Back returns to the list (re-exports of the Kanji tab's pages). */}
      <Stack.Screen name="kanji/[literal]" options={{ title: '' }} />
      <Stack.Screen name="kanji/compare" options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }} />
      <Stack.Screen name="kanji/add-to-list" options={{ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, sheetAllowedDetents: [0.5, 1] }} />
      <Stack.Screen name="kanji/sentence" options={{ title: '', presentation: 'modal', headerLeft: undefined, headerBackVisible: undefined }} />
      <Stack.Screen name="my-words"options={{ title: 'My words' }} />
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
