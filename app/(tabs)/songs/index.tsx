import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SegmentedControl, type Segment } from '@/components/SegmentedControl';
import { ReelsHome } from '@/components/songs/ReelsHome';
import { SongsLibrary } from '@/components/songs/SongsLibrary';
import { GapGameScreen } from '@/components/songs/gaps/GapGameScreen';
import { getSongsPart, setSongsPart, type SongsPart } from '@/components/songs/songsTabState';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

const PARTS: readonly Segment<SongsPart>[] = [
  { key: 'reels', label: 'Reels' },
  { key: 'gaps', label: 'Gap game' },
  { key: 'library', label: 'Library' },
];

/** The Songs tab (docs/songs.md 15): Reels, the Gap game's start screen and the song Library, one at a time. */
export default function SongsTab() {
  const { colors } = useTheme();
  const router = useRouter();
  const focused = useIsFocused();
  const [part, setPart] = useState<SongsPart>(getSongsPart);
  // Reels or the gap game may have asked for another part (Add songs) while they were over the tab.
  useFocusEffect(useCallback(() => setPart(getSongsPart()), []));
  const choose = (next: SongsPart) => {
    setSongsPart(next);
    setPart(next);
  };
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SegmentedControl segments={PARTS} selected={part} onSelect={choose} accessibilityLabel="Songs" style={styles.segments} />
      {part === 'reels' ? <ReelsHome onAddSongs={() => choose('library')} /> : null}
      {part === 'gaps' ? (
        <GapGameScreen
          focused={focused}
          onBack={() => choose('reels')}
          embedded={{
            onPlay: ({ songId, level }) =>
              router.push({ pathname: '/gaps', params: { songId: String(songId), level, play: '1' } }),
            onAddSongs: () => choose('library'),
          }}
        />
      ) : null}
      {part === 'library' ? <SongsLibrary /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  segments: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
});
