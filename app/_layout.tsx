import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LucideProvider } from 'lucide-react-native';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { DatabaseProvider, getSpeechSettings, getUiSettings, getWritingSettings } from '@/services/db';
import { saveDailySafetyCopy } from '@/services/safetyCopies';
import { initLink } from '@/services/link';
import { initSync } from '@/services/sync';
import { refreshWidgets } from '@/services/widget';
import { useCanvasStore } from '@/store/canvasStore';
import { useDisplayStore } from '@/store/displayStore';
import { prepareSpeech, setSpeechOptions } from '@/utils/speech';

// A link from a widget straight into the journey or a postcard still opens over the tabs, so Back leads into the app.
export const unstable_settings = { anchor: '(tabs)' };

// Keep the native splash visible until the database is copied and opened.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { isDark } = useTheme();
  const palette = isDark ? Colors.dark : Colors.light;
  const base = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: palette.background,
      card: palette.surface,
      text: palette.text,
      border: palette.border,
      primary: palette.indigo,
      notification: palette.vermilion,
    },
  };

  // Pages pushed over the tabs (Tama's journey) get a header like the tabs' stacks, with a plain back arrow.
  const pageHeader = {
    headerShown: true,
    headerStyle: { backgroundColor: palette.background },
    headerShadowVisible: false,
    headerTintColor: palette.indigo,
    headerTitleStyle: { fontFamily: Fonts.uiBold, color: palette.text },
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: palette.background },
  } as const;

  const onDatabaseSettled = useCallback(() => {
    void SplashScreen.hideAsync();
    prepareSpeech();
    // Speech settings live in the user database, so they can only be applied once it is open.
    getSpeechSettings()
      .then(setSpeechOptions)
      .catch(() => undefined);
    getWritingSettings()
      .then((settings) => useCanvasStore.getState().setStrokeFeedback(settings.strokeFeedback))
      .catch(() => undefined);
    getUiSettings()
      .then((ui) => {
          useDisplayStore.getState().setPoliteVerbs(ui.politeVerbs);
          useDisplayStore.getState().setListFurigana(ui.listFurigana);
          useDisplayStore.getState().setCardFrontReading(ui.cardFrontReading);
        })
      .catch(() => undefined);
    void refreshWidgets();
    void saveDailySafetyCopy();
    initSync();
    initLink();
  }, []);

  // Leaving the app is when the Home and Lock Screen widgets become visible: bring them up to date.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') void refreshWidgets();
    });
    return () => subscription.remove();
  }, []);

  return (
    <ThemeProvider value={navigationTheme}>
      {/* Lucide draws 2 pt strokes by default: too heavy beside regular-weight text (FilledButton keeps 2 for its 600 label). */}
      <LucideProvider strokeWidth={1.5}>
      <DatabaseProvider onSettled={onDatabaseSettled}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="settings" options={{ ...pageHeader, title: 'Settings' }} />
          <Stack.Screen name="speaking-test/index" options={{ ...pageHeader, title: 'Speaking test' }} />
          <Stack.Screen name="speaking-test/breakdown" options={{ ...pageHeader, title: 'Sentence breakdown' }} />
          <Stack.Screen name="speaking-test/talk" options={{ ...pageHeader, title: 'Talk' }} />
          <Stack.Screen name="speak/index" options={{ ...pageHeader, title: 'Speak' }} />
          <Stack.Screen name="speak/repeat" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="journey/index" options={{ ...pageHeader, title: 'Tama’s journey' }} />
          <Stack.Screen name="journey/postcard/[station]" options={{ ...pageHeader, title: '' }} />
          <Stack.Screen name="journey/gifts" options={{ ...pageHeader, title: 'Postcards & souvenirs' }} />
          {/* Old garden links (a widget not yet refreshed) redirect to the journey. */}
          <Stack.Screen name="garden/index" options={{ headerShown: false }} />
          <Stack.Screen name="garden/postcard/[station]" options={{ headerShown: false }} />
          <Stack.Screen
            name="practice/[literal]"
            options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
          />
          <Stack.Screen name="sheet/[literal]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="session" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="flashcards" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="practice-session" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/compounds" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/cloze" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/reading" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/listening" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/words" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        </Stack>
      </DatabaseProvider>
      </LucideProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
