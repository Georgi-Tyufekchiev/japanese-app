import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/**
 * Screens pushed from other tabs (kanji of the day, problem kanji) land on top of the browser, so the
 * Kanji tab and the back button lead to it instead of leaving that screen alone in the stack.
 * Only applies to pushes with `{ withAnchor: true }`: every cross-tab push into this stack needs it.
 */
export const unstable_settings = { anchor: 'index' };

const sheet ={ presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true } as const;

/** iPad shows a formSheet as a small phone-sized window in the middle, so there the word gets a full page. */
const wordOptions =
  Platform.OS === 'ios' && Platform.isPad ? { title: '' } : { ...sheet, sheetAllowedDetents: [0.6, 1] };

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
      <Stack.Screen name="word/[id]" options={wordOptions} />
      <Stack.Screen name="compare" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
      <Stack.Screen name="add-to-list" options={{ ...sheet, sheetAllowedDetents: [0.5, 1] }} />
      <Stack.Screen name="lists/index" options={{ title: 'Lists' }} />
      <Stack.Screen name="lists/[id]" options={{ title: '' }} />
      <Stack.Screen name="lists/paste" options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }} />
      <Stack.Screen name="lists/import" options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }} />
      <Stack.Screen name="lists/photo-words" options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }} />
      <Stack.Screen name="trouble" options={{ title: 'Tricky kanji' }} />
      <Stack.Screen name="sentence" options={{ title: '', presentation: 'modal' }} />
    </Stack>
  );
}
