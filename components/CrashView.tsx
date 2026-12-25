import { SplashScreen, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { logError } from '@/services/problemLog';

/** In place of the app when drawing it failed (the root layout's `ErrorBoundary`). */
export function CrashView({ error, retry }: ErrorBoundaryProps) {
  const { colors } = useTheme();
  useEffect(() => {
    logError(error);
    // It may have failed while the splash was still up.
    void SplashScreen.hideAsync();
  }, [error]);
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        Something went wrong
      </Text>
      <FilledButton label="Try again" onPress={() => void retry()} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    padding: Spacing.lg,
  },
  title: {
    ...TextStyles.title,
    textAlign: 'center',
  },
});
