import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';

import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { DatabaseProvider, getSpeechSettings, getUiSettings, getWritingSettings } from '@/services/db';
import { useCanvasStore } from '@/store/canvasStore';
import { useDisplayStore } from '@/store/displayStore';
import { prepareSpeech, setSpeechOptions } from '@/utils/speech';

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
        })
      .catch(() => undefined);
  }, []);

  return (
    <ThemeProvider value={navigationTheme}>
      <DatabaseProvider onSettled={onDatabaseSettled}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="practice/[literal]"
            options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
          />
          <Stack.Screen name="sheet/[literal]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="session" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="flashcards" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/compounds" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/cloze" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/reading" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/listening" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/words" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        </Stack>
      </DatabaseProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
