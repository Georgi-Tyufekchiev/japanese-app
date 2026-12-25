import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { Heart, Play } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { IconSize, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { addLikedLines, getLikedLines, removeLikedLine } from '@/services/db/likedLines';
import { listSongs, type Song } from '@/services/db/songs';
import { songTitleOnly } from '@/utils/reelsView';
import { songsOfSavedLine } from '@/utils/savedLineReels';
import type { LikedLine } from '@/utils/savedLines';

interface Loaded {
  lines: LikedLine[];
  songs: Song[];
}

/** The liked song lines, newest first. A line taken back stays, its heart empty, until the page is read again. */
export default function LikedScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [takenBack, setTakenBack] = useState<ReadonlySet<string>>(new Set());
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getLikedLines(), listSongs()])
        .then(([lines, songs]) => {
          if (!active) return;
          setLoaded({ lines, songs });
          setTakenBack(new Set());
          setFailed(false);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [attempt]),
  );

  if (!loaded) return failed ? <ErrorView text="Could not load your liked lines" onRetry={() => setAttempt((n) => n + 1)} /> : <LoadingView />;
  if (loaded.lines.length === 0) return <EmptyView text="No liked lines yet" />;

  const songOf = (line: LikedLine): Song | undefined => songsOfSavedLine(line, loaded.songs)[0];
  const playable = loaded.lines.some((line) => !takenBack.has(line.key) && songOf(line));

  const toggle = async (line: LikedLine) => {
    const again = takenBack.has(line.key);
    void Haptics.selectionAsync().catch(() => undefined);
    try {
      // the line as it was, so it keeps its place
      if (again) await addLikedLines([line]);
      else await removeLikedLine(line.key);
    } catch {
      return;
    }
    setTakenBack((keys) => {
      const next = new Set(keys);
      if (again) next.delete(line.key);
      else next.add(line.key);
      return next;
    });
  };

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <FlatList
        data={loaded.lines}
        keyExtractor={(line) => line.key}
        extraData={takenBack}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const song = songOf(item);
          const liked = !takenBack.has(item.key);
          const detail = song ? [songTitleOnly(song.artist, song.title), song.artist].filter(Boolean).join(' · ') : 'Song not here';
          return (
            <ListRow
              title={item.text}
              titleNode={<Text style={[styles.line, { color: colors.text }]}>{item.text}</Text>}
              detail={detail}
              disabled={!song}
              chevron={false}
              onPress={song && liked ? () => router.push({ pathname: '/reels', params: { liked: '1', from: item.key } }) : undefined}
              accessory={
                <Pressable
                  onPress={() => void toggle(item)}
                  accessibilityRole="button"
                  accessibilityLabel={liked ? 'Liked, tap to take back' : 'Like line'}
                  style={({ pressed }) => [styles.heart, pressed && styles.pressed]}
                >
                  <Heart size={IconSize.md} color={liked ? colors.indigoText : colors.textSecondary} fill={liked ? colors.indigoText : 'none'} />
                </Pressable>
              }
            />
          );
        }}
      />
      <ActionBar>
        <FilledButton label="Play" icon={Play} disabled={!playable} onPress={() => router.push({ pathname: '/reels', params: { liked: '1' } })} />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  list: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
  },
  line: {
    ...TextStyles.jpRow,
  },
  heart: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
