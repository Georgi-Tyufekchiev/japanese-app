import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@/components/ActionBar';
import { ModalHeader } from '@/components/drills/drillPieces';
import { ReadingColumn, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** The shell of Say it, For real and the session's end: header, scroll, the actions at the foot. */
export function GuidePage({ title, bar, footer, onClose, children }: { title: string; bar?: ReactNode; footer?: ReactNode; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ModalHeader title={title} onClose={onClose} />
      {bar ? <View style={styles.bar}>{bar}</View> : null}
      <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
      {footer ? <ActionBar>{footer}</ActionBar> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { paddingHorizontal: Spacing.md },
  content: { ...ReadingColumn, gap: Spacing.lg, padding: Spacing.md },
});
