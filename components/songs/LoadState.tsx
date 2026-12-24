import { useContext, useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { TamaBasket } from '@/components/journey/Tama';
import { InSongsTab } from '@/components/songs/songsTabState';
import { R } from '@/components/songs/reels/palette';
import { PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { AlwaysDark } from '@/hooks/useTheme';
import { loadReelSong, type ReelSong } from '@/services/db/songImport';

// What Reels and the gap game show before there is something to play.

/**
 * The listed songs that load: one broken song does not take the others down. Songs listed with none that loads is a
 * failure (it throws), not an empty library.
 */
export async function loadListed(listed: readonly { id: number }[]): Promise<ReelSong[]> {
  const found = await Promise.allSettled(listed.map((s) => loadReelSong(s.id)));
  const songs = found.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []));
  if (songs.length === 0 && listed.length > 0) throw new Error('No song could be loaded');
  return songs;
}

interface LoadStateProps {
  /** null while loading: a spinner and nothing else. */
  message: string | null;
  failed?: boolean;
  /** The one filled button. */
  action?: { label: string; onPress: () => void };
  /** The quiet way back; left out inside the Songs tab. */
  onBack?: () => void;
}

export function LoadState({ message, failed = false, action, onBack }: LoadStateProps) {
  const inTab = useContext(InSongsTab);
  // iOS has no live regions: VoiceOver is told.
  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  // In the Songs tab it is a page like any other; over the players it stays dark.
  if (inTab) {
    if (message === null) return <LoadingView />;
    if (failed && action) return <ErrorView text={message} onRetry={action.onPress} />;
    return <EmptyView art={<TamaBasket pose="waiting" width={128} />} text={message} action={action} />;
  }
  return (
    <View style={styles.center}>
      {message === null ? (
        <ActivityIndicator color={R.textSecondary} accessibilityLabel="Loading" />
      ) : (
        <>
          {failed ? null : <TamaBasket pose="waiting" width={128} />}
          <Text accessibilityLiveRegion="polite" style={[styles.text, failed && styles.failed]}>
            {message}
          </Text>
          {action ? (
            <AlwaysDark value>
              <FilledButton label={action.label} onPress={action.onPress} />
            </AlwaysDark>
          ) : null}
          {onBack ? (
            <Pressable onPress={onBack} accessibilityRole="button" style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
              <Text style={styles.backLabel}>Back to Songs</Text>
            </Pressable>
          ) : null}
        </>
      )}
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
    backgroundColor: R.background,
  },
  text: {
    ...TextStyles.body,
    color: R.text,
    textAlign: 'center',
  },
  failed: {
    color: R.amberText,
  },
  back: {
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backLabel: {
    ...TextStyles.body,
    color: R.textSecondary,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
