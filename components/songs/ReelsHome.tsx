import { useFocusEffect, useRouter } from 'expo-router';
import { Play } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SquishPressable } from '@/components/Motion';
import { SongThumb } from '@/components/songs/SongThumb';
import { Gradient } from '@/components/songs/reels/Gradient';
import { R } from '@/components/songs/reels/palette';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { myWordIdsAmong } from '@/services/db/myWords';
import { loadReelSong } from '@/services/db/songImport';
import { listSongs, type Song } from '@/services/db/songs';
import { correctStarterNames } from '@/services/songStarter';
import { songTitleOnly } from '@/utils/reelsView';

const THUMB_WIDTH = 72;
const THUMB_HEIGHT = 40;

/** How many of the songs' words are in My words ("saved"); null when the lines could not be read. */
async function countSavedWords(songs: readonly Song[]): Promise<number | null> {
  const reels = await Promise.all(songs.map((s) => loadReelSong(s.id)));
  const ids = new Set<number>();
  for (const reel of reels) {
    if (!reel) continue;
    for (const line of reel.lines) for (const piece of line.pieces) if (piece.wordId !== null) ids.add(piece.wordId);
  }
  return (await myWordIdsAmong([...ids])).size;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The Reels part of the Songs tab (docs/songs.md 15): Play reels (all songs mixed), then each song's own reels. */
export function ReelsHome({ onAddSongs }: { onAddSongs: () => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let active = true;
    correctStarterNames()
      .then(() => listSongs())
      .then((rows) => {
        if (!active) return;
        setSongs(rows);
        setError(null);
        countSavedWords(rows)
          .then((count) => {
            if (active) setSaved(count);
          })
          .catch(() => undefined);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, []);
  useFocusEffect(load);

  if (songs === null) {
    return (
      <View style={styles.center}>
        {error ? (
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
            {error}
          </Text>
        ) : (
          <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" />
        )}
      </View>
    );
  }

  if (songs.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No songs yet</Text>
        <FilledButton label="Add songs" onPress={onAddSongs} />
      </View>
    );
  }

  const facts = [plural(songs.length, 'song', 'songs'), saved ? plural(saved, 'saved word', 'saved words') : null].filter(
    (fact): fact is string => fact !== null,
  );

  const header = (
    <SquishPressable
      onPress={() => router.push('/reels')}
      accessibilityRole="button"
      accessibilityLabel={`Play reels, ${facts.join(', ')}`}
      style={styles.hero}
    >
      <Gradient
        id="reelsHero"
        from={[0, 0]}
        to={[1, 1]}
        stops={[
          { offset: 0, color: R.indigoSoft },
          { offset: 1, color: R.background },
        ]}
      />
      {/* The card's padding lives in a plain row inside it, so the pressable only clips the gradient to the corners. */}
      <View style={styles.heroRow}>
        <View style={styles.heroPlay}>
          <Play color={R.onSolid} size={IconSize.lg} fill={R.onSolid} />
        </View>
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>Play reels</Text>
          <Text style={styles.heroFacts}>
            {facts.join(' · ')}
          </Text>
        </View>
      </View>
    </SquishPressable>
  );

  return (
    <FlatList
      data={songs}
      keyExtractor={(song) => String(song.id)}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      renderItem={({ item }) => {
        const title = songTitleOnly(item.artist, item.title);
        return (
          <Pressable
            onPress={() => router.push({ pathname: '/reels', params: { songId: String(item.id) } })}
            accessibilityRole="button"
            accessibilityLabel={[title, item.artist, item.videoId ? null : 'No video'].filter(Boolean).join(', ')}
            accessibilityHint="Plays this song’s reels"
            style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <SongThumb videoId={item.videoId} width={THUMB_WIDTH} height={THUMB_HEIGHT} />
            <View style={styles.rowText}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
                {title}
              </Text>
              {item.artist || !item.videoId ? (
                <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>
                  {[item.artist || null, item.videoId ? null : 'No video'].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      }}
    />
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
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  list: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  hero: {
    marginBottom: Spacing.sm,
    overflow: 'hidden',
    borderRadius: Radius.lg,
    backgroundColor: R.background,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 112,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  heroPlay: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: R.indigoFill,
  },
  heroText: {
    flex: 1,
    gap: Spacing.xs,
  },
  heroTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    lineHeight: 36, // Hiragino's own line is taller than the box a single line gets: say it
    color: R.text,
  },
  heroFacts: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
    color: R.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
});
