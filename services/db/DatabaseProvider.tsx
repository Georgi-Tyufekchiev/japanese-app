import type { SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

import { openAndPrepareDatabaseAsync } from './startup';

type DatabaseState =
  | { status: 'loading' }
  | { status: 'ready'; db: SQLiteDatabase }
  | { status: 'error'; message: string };

const DatabaseContext = createContext<SQLiteDatabase | null>(null);

interface DatabaseProviderProps {
  children: ReactNode;
  /** Called once the database is open or has failed, e.g. to hide the splash screen. */
  onSettled?: () => void;
}

/**
 * Copies the bundled kanji database on first launch, opens it, and renders children once ready.
 * Renders nothing while loading so the native splash screen stays visible.
 */
export function DatabaseProvider({ children, onSettled }: DatabaseProviderProps) {
  const [state, setState] = useState<DatabaseState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { colors } = useTheme();

  useEffect(() => {
    let cancelled = false;
    openAndPrepareDatabaseAsync()
      .then((db) => {
        if (!cancelled) setState({ status: 'ready', db });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      })
      .finally(() => {
        if (!cancelled) onSettled?.();
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, onSettled]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (state.status === 'loading') return null;

  if (state.status === 'error') {
    return (
      <View style={[styles.errorContainer, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorTitle, { color: colors.vermilion }]}>Database unavailable</Text>
        <Text style={[styles.errorMessage, { color: colors.textSecondary }]}>{state.message}</Text>
        <Pressable onPress={retry} style={[styles.retryButton, { borderColor: colors.indigo }]}>
          <Text style={[styles.retryLabel, { color: colors.indigo }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return <DatabaseContext.Provider value={state.db}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): SQLiteDatabase {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error('useDatabase must be used inside <DatabaseProvider>.');
  return db;
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  errorTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: 20,
  },
  errorMessage: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    textAlign: 'center',
  },
  retryButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  retryLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: 16,
  },
});
