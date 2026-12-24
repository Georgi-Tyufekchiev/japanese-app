import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { detailHeaderOptions } from '@/components/navigation/headerOptions';
import { IPAD_MENU_OPTIONS } from '@/components/navigation/MenuButton';
import { rootHeader } from '@/components/navigation/RootHeader';
import { useTheme } from '@/hooks/useTheme';

/**
 * A screen opened from outside (a widget, an old link) lands on top of the browser, so Back leads to it. Pages of the
 * app never push into another tab's stack (hooks/stackRoutes.ts), or Back would leave the page they came from.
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
        ...detailHeaderOptions(colors),
        ...IPAD_MENU_OPTIONS,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Kanji', header: rootHeader }} />
      <Stack.Screen name="[literal]" options={{ title: '' }} />
      {/* Sheets render their own titles: a native header on a formSheet overlaps the scroll content. */}
      <Stack.Screen name="word/[id]" options={wordOptions} />
      <Stack.Screen name="compare" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
      <Stack.Screen name="add-to-list" options={{ ...sheet, sheetAllowedDetents: [0.5, 1] }} />
      <Stack.Screen name="trouble" options={{ title: 'Tricky kanji' }} />
      <Stack.Screen name="sentence" options={{ title: '', presentation: 'modal', headerLeft: undefined, headerBackVisible: undefined }} />
    </Stack>
  );
}
