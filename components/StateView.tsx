import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A page still loading. */
export function LoadingView({ label = 'Loading' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <ActivityIndicator color={colors.indigo} accessibilityLabel={label} />
    </View>
  );
}

interface EmptyViewProps {
  /** One sentence. */
  text: string;
  action?: { label: string; onPress: () => void };
  /** A second way, drawn soft under the first. */
  secondary?: { label: string; onPress: () => void };
  /** Art above the sentence, for the few places with their own. */
  art?: ReactNode;
}

/** Nothing here yet. */
export function EmptyView({ text, action, secondary, art }: EmptyViewProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      {art}
      <Text style={[styles.text, { color: colors.textSecondary }]}>{text}</Text>
      {action ? <FilledButton label={action.label} onPress={action.onPress} /> : null}
      {secondary ? <FilledButton label={secondary.label} variant="outline" onPress={secondary.onPress} /> : null}
    </View>
  );
}

/** Something failed: what, and a Retry. */
export function ErrorView({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <Text style={[styles.text, { color: colors.text }]} accessibilityLiveRegion="polite">
        {text}
      </Text>
      <FilledButton label="Retry" variant="outline" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  text: {
    ...TextStyles.body,
    textAlign: 'center',
  },
});
