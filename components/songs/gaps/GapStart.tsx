import { StatusBar } from 'expo-status-bar';
import { Check, Play, Settings, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { SectionTitle } from '@/components/SectionTitle';
import { AlbumCover } from '@/components/songs/AlbumCover';
import { SongLead } from '@/components/songs/SongLead';
import { SongSections, type RowPlace } from '@/components/songs/SongSections';
import { IconSize, PRESSED_OPACITY, Radius, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { loadStarter } from '@/services/songStarter';
import { songTitleOnly } from '@/utils/reelsView';
import { songArt } from '@/utils/songStarter';
import type { ReelSong } from '@/services/db/songImport';

import { playsWithVideo } from './modes';

const COVER = 96;

/** The song that Play starts. */
function ChosenSong({ song, best, gaps }: { song: ReelSong; best: number | undefined; gaps: number | null }) {
  const { colors } = useTheme();
  const title = songTitleOnly(song.artist, song.title);
  const facts = [
    gaps === null ? null : gaps === 0 ? 'No gaps in this song' : `${gaps} ${gaps === 1 ? 'gap' : 'gaps'}`,
    best ? `Best ${best.toLocaleString('en-US')}` : null,
    playsWithVideo(song) ? null : 'No video',
  ].filter((fact): fact is string => fact !== null);
  let coverId = song.videoId;
  try {
    coverId = songArt(loadStarter(), song).coverId ?? song.videoId;
  } catch {
    // no album list: the video's own picture
  }
  return (
    <View accessible accessibilityLabel={[title, song.artist, ...facts].filter(Boolean).join(', ')} style={styles.chosen}>
      <AlbumCover videoId={coverId} side={COVER} colors={colors} />
      <View style={styles.chosenText}>
        <Text style={[styles.chosenTitle, { color: colors.text }]}>{title}</Text>
        {song.artist ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{song.artist}</Text> : null}
        {facts.length > 0 ? (
          <Text accessibilityLiveRegion="polite" style={[styles.detail, styles.numbers, { color: colors.textSecondary }]}>
            {facts.join(' · ')}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function SongRow({ song, place, selected, best, onPress }: { song: ReelSong; place: RowPlace; selected: boolean; best: number | undefined; onPress: () => void }) {
  const { colors } = useTheme();
  const title = songTitleOnly(song.artist, song.title);
  const facts = [
    place.underHeader ? null : song.artist || null,
    playsWithVideo(song) ? null : 'No video',
    best ? `Best ${best.toLocaleString('en-US')}` : null,
  ].filter((fact): fact is string => fact !== null);
  return (
    <ListRow
      title={title}
      detail={facts.join(' · ')}
      leading={<SongLead n={place.n} videoId={song.videoId} colors={colors} />}
      // a mark for the chosen song
      trailing={selected ? <Check size={IconSize.md} color={colors.indigo} strokeWidth={2} /> : null}
      chevron={false}
      checked={selected}
      accessibilityRole="radio"
      accessibilityLabel={[title, ...facts].join(', ')}
      onPress={onPress}
    />
  );
}

interface StartProps {
  songs: readonly ReelSong[];
  selectedId: number;
  bests: ReadonlyMap<number, number>;
  /** How many gaps the chosen song has at its level; null while unknown. */
  gaps: number | null;
  onSelect: (songId: number) => void;
  onPlay: () => void;
  onSettings: () => void;
  /** The close button of the full-screen start; left out inside the Songs tab (no title, no X: only the gear). */
  onClose?: () => void;
  topInset: number;
  bottomInset: number;
}

/**
 * Start: the chosen song (cover, artist, gaps) with the game's settings beside its heading, then the songs by album to
 * choose from, and one Play in a bar that stays in reach.
 */
export function GapStart({ songs, selectedId, bests, gaps, onSelect, onPlay, onSettings, onClose, topInset, bottomInset }: StartProps) {
  const { colors, isDark } = useTheme();
  // the album of the song it opened on: picking another song never folds a list under the thumb
  const [openAt] = useState(selectedId);
  const chosen = songs.find((s) => s.songId === selectedId) ?? songs[0];
  const canPlay = !!chosen && (gaps === null || gaps > 0);
  return (
    <View style={[styles.root, { paddingTop: topInset, backgroundColor: colors.background }]}>
      {onClose ? (
        <>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <View style={styles.header}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
              <X size={IconSize.lg} color={colors.text} />
            </Pressable>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header" numberOfLines={1}>
              Gap game
            </Text>
          </View>
        </>
      ) : null}
      <SongSections
        songs={songs}
        idOf={(song) => song.songId}
        openAt={openAt}
        header={
          <View style={styles.choice}>
            <View style={styles.heading}>
              <SectionTitle style={styles.headingTitle}>Chosen song</SectionTitle>
              <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel="Settings" style={({ pressed }) => [styles.settings, pressed && styles.pressed]}>
                <Settings size={IconSize.lg} color={colors.indigo} />
              </Pressable>
            </View>
            {chosen ? <ChosenSong song={chosen} best={bests.get(chosen.songId)} gaps={gaps} /> : null}
          </View>
        }
        renderSong={(song, place) => (
          <SongRow song={song} place={place} selected={song.songId === chosen?.songId} best={bests.get(song.songId)} onPress={() => onSelect(song.songId)} />
        )}
      />
      {/* inside the tab the bar below already keeps clear of the home indicator */}
      <ActionBar safeArea={bottomInset > 0}>
        <FilledButton label="Play" icon={Play} disabled={!canPlay} onPress={onPlay} />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    minHeight: 56,
  },
  title: {
    ...TextStyles.title,
    flex: 1,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  choice: {
    gap: Spacing.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headingTitle: {
    flex: 1,
  },
  settings: {
    width: 44,
    height: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: COVER,
  },
  chosenText: {
    flex: 1,
    gap: 2,
  },
  chosenTitle: {
    ...TextStyles.title,
  },
  detail: {
    ...TextStyles.rowDetail,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
