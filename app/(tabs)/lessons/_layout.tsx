import { Stack } from 'expo-router';

import { Fonts } from '@/constants/theme';
import { IPAD_MENU_OPTIONS, MenuButton } from '@/components/navigation/MenuButton';
import { useTheme } from '@/hooks/useTheme';

/** Pushes from other tabs (Today's lesson, the Lists page) pass `{ withAnchor: true }` and land on top of the hub. */
export const unstable_settings = { anchor: 'index' };

const sheet = { presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true } as const;

/** The menu button (the side panel on iPad, the drawer on iPhone) on the tab's first page (on iPad every page has it, `IPAD_MENU_OPTIONS`). */
const menuButton = () => <MenuButton />;

export default function LessonsStackLayout() {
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
      <Stack.Screen name="index" options={{ title: 'Lessons', headerLeft: menuButton }} />
      <Stack.Screen name="[n]" options={{ title: 'Lesson' }} />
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
