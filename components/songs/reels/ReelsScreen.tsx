import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';

import { R } from './palette';
import { loadBoot, type Loaded } from './reelsBoot';
import { ReelsPlayer } from './ReelsPlayer';

export interface ReelsScreenProps {
  /** One song's reels; all the songs mixed when omitted. */
  songId?: number;
  /** With `songId`: the time kept with a saved line (`utils/reelsStart.ts`); the reels start on that line. */
  at?: number;
  /** With `songId`: the song line (`SongLine.i`) to start on; tried before `at`. */
  line?: number;
  /** False while another screen is over this one: the video pauses. */
  focused: boolean;
  /** Back to Songs. */
  onBack: () => void;
  /** Leaves the reels for a grammar pattern's page. */
  onOpenPattern: (id: string) => void;
}

/** Lyric reels (docs/songs.md 11): swipe up for the next line of your songs over their video; tap a word, save it. */
export function ReelsScreen({ songId, at, line, focused, onBack, onOpenPattern }: ReelsScreenProps) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    loadBoot(songId, at, line)
      .then((result) => {
        if (alive) setLoaded(result);
      })
      .catch(() => {
        if (alive) setLoaded({ status: 'empty', hasSongs: false });
      });
    return () => {
      alive = false;
    };
  }, [songId, at, line]);

  if (loaded.status === 'ready') return <ReelsPlayer boot={loaded.boot} focused={focused} onBack={onBack} onOpenPattern={onOpenPattern} />;
  return (
    <View style={styles.center}>
      <StatusBar style="light" />
      {loaded.status === 'loading' ? (
        <ActivityIndicator color={R.textSecondary} accessibilityLabel="Loading" />
      ) : (
        <>
          <Text style={styles.emptyText}>{loaded.hasSongs ? 'No lines to show' : 'No songs yet'}</Text>
          <SquishPressable onPress={onBack} accessibilityRole="button" style={styles.emptyButton}>
            <Text style={styles.emptyButtonLabel}>Back to Songs</Text>
          </SquishPressable>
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
  emptyText: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.text,
    textAlign: 'center',
  },
  emptyButton: {
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: R.sageFill,
  },
  emptyButtonLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.onSolid,
  },
});
