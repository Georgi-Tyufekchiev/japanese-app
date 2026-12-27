import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LucideProvider } from 'lucide-react-native';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { detailHeaderOptions } from '@/components/navigation/headerOptions';
import { PhoneToast } from '@/components/PhoneToast';
import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { DatabaseProvider, getSpeechSettings, getUiSettings, getWritingSettings } from '@/services/db';
import { loadExplain } from '@/services/explain';
import { initProblemLog, setScreen } from '@/services/problemLog';
import { saveDailySafetyCopy } from '@/services/safetyCopies';
import { initLink } from '@/services/link';
import { loadSongRequests } from '@/services/songRequests';
import { initSync } from '@/services/sync';
import { refreshWidgets } from '@/services/widget';
import { useCanvasStore } from '@/store/canvasStore';
import { notifyDataChanged } from '@/store/dataRevision';
import { useDisplayStore } from '@/store/displayStore';
import { recordScreenOpen } from '@/services/learningActivity';
import { routeOf } from '@/utils/problemLog';
import { prepareSpeech, setSpeechOptions } from '@/utils/speech';

// What is shown in place of the app when drawing it fails.
export { CrashView as ErrorBoundary } from '@/components/CrashView';

// Before the database opens: a freeze or a death while opening it is logged too.
initProblemLog();

// A link from a widget straight into the journey or a postcard still opens over the tabs, so Back leads into the app.
export const unstable_settings = { anchor: '(tabs)' };

// Keep the native splash visible until the database is copied and opened.
void SplashScreen.preventAutoHideAsync();

/** The pages under `app/over/`, with their titles ('' where the page sets its own). */
const OVER_PAGES = [
  ['kanji/[literal]', ''],
  ['word/[id]', ''],
  ['breakdown', 'Sentence breakdown'],
  ['grammar/[id]', ''],
  ['grammar/level/[level]', 'Grammar'],
  ['reference/index', 'Reference'],
  ['reference/[key]', ''],
  ['lesson/[n]', 'Lesson'],
  ['mistakes', 'Mistake notebook'],
  ['lists/index', 'Lists'],
  ['lists/[id]', ''],
  ['my-words', 'My words'],
  ['saved-lines', 'Saved lines'],
  ['saved-line/[key]', 'Saved line'],
  ['trouble', 'Tricky kanji'],
  ['stats', 'Stats'],
] as const;

/** The sheets those pages open, with the height each starts at. */
const OVER_SHEETS = [
  ['kanji/compare', 0.75],
  ['kanji/add-to-list', 0.5],
  ['add-to-list', 0.5],
  ['lists/paste', 0.7],
  ['photo-words', 0.7],
  ['import', 0.7],
] as const;

/** Tells the problem log which screen is up: the route's pattern, never its params. */
function ScreenWatch() {
  const route = routeOf(useSegments());
  useEffect(() => {
    setScreen(route);
    recordScreenOpen(route);
  }, [route]);
  return null;
}

export default function RootLayout() {
  const { isDark } = useTheme();
  const palette = isDark ? Colors.dark : Colors.light;
  const base = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: palette.background,
      card: palette.background,
      text: palette.text,
      border: palette.border,
      primary: palette.indigo,
      notification: palette.vermilion,
    },
  };

  // Pages pushed over the tabs (Tama's journey) get a header like the tabs' stacks, with a plain back arrow.
  const pageHeader = { headerShown: true, ...detailHeaderOptions(palette) } as const;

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
    void loadSongRequests().catch(() => undefined);
    void loadExplain().catch(() => undefined);
  }, []);

  // Leaving the app is when the Home and Lock Screen widgets become visible: bring them up to date. Back in front, the
  // day may have turned: the open screens load again.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') void refreshWidgets();
      if (state === 'active') notifyDataChanged();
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
          <Stack.Screen name="most-met" options={{ ...pageHeader, title: 'Most met' }} />
          <Stack.Screen name="settings" options={{ ...pageHeader, title: 'Settings' }} />
          <Stack.Screen name="ai-help" options={{ ...pageHeader, title: 'AI help' }} />
          <Stack.Screen name="ai-style" options={{ ...pageHeader, title: 'How it explains' }} />
          <Stack.Screen name="ai-songs" options={{ ...pageHeader, title: 'Prepare songs' }} />
          <Stack.Screen name="problem-log" options={{ ...pageHeader, title: 'Problem log' }} />
          <Stack.Screen name="reel-videos" options={{ ...pageHeader, title: 'Reel videos' }} />
          <Stack.Screen name="reel-song" options={{ ...pageHeader, title: 'Videos' }} />
          <Stack.Screen name="reel-clips" options={{ ...pageHeader, title: 'App’s clips' }} />
          <Stack.Screen name="reels" options={{ headerShown: false, contentStyle: { backgroundColor: Colors.dark.background } }} />
          <Stack.Screen name="gaps" options={{ headerShown: false, contentStyle: { backgroundColor: Colors.dark.background } }} />
          <Stack.Screen name="journey/index" options={{ ...pageHeader, title: 'Tama’s journey' }} />
          <Stack.Screen name="journey/postcard/[station]" options={{ ...pageHeader, title: '' }} />
          <Stack.Screen name="journey/gifts" options={{ ...pageHeader, title: 'Postcards & souvenirs' }} />
          {/* Shared pages over the page they were opened from (hooks/stackRoutes.ts): Back returns to it. */}
          {OVER_PAGES.map(([name, title]) => (
            <Stack.Screen key={name} name={`over/${name}`} options={{ ...pageHeader, title }} />
          ))}
          {OVER_SHEETS.map(([name, detent]) => (
            <Stack.Screen
              key={name}
              name={`over/${name}`}
              options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [detent, 1] }}
            />
          ))}
          <Stack.Screen name="over/kanji/sentence" options={{ ...pageHeader, title: '', presentation: 'modal' }} />
          <Stack.Screen
            name="practice/[literal]"
            options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
          />
          <Stack.Screen name="sheet/[literal]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="session" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="flashcards" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="practice-session" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="drills/words" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="grammar-drill" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="number-listening" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        </Stack>
        <PhoneToast />
      </DatabaseProvider>
      </LucideProvider>
      <ScreenWatch />
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
