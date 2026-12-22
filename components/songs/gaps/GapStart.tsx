import { Check, EighthNote, Settings, X } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { SongLead } from '@/components/songs/SongLead';
import { SongSections, type RowPlace } from '@/components/songs/SongSections';
import { Gradient } from '@/components/songs/reels/Gradient';
import { Fonts, IconSize, imageOutline, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { songTitleOnly, titleGradient } from '@/utils/reelsView';
import type { ReelSong } from '@/services/db/songImport';

import { playsWithVideo } from './modes';
import { Game, R } from './palette';

const THUMB_WIDTH = 96;
const THUMB_HEIGHT = 54;

const thumbnailUrl = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

/** The song that Play starts. */
function ChosenSong({ song, best, gaps }: { song: ReelSong; best: number | undefined; gaps: number | null }) {
  const video = playsWithVideo(song);
  const [a, b, c] = titleGradient(song.title);
  const title = songTitleOnly(song.artist, song.title);
  const facts = [
    song.artist || null,
    gaps === null ? null : `${gaps} ${gaps === 1 ? 'gap' : 'gaps'}`,
    best ? `Best ${best.toLocaleString('en-US')}` : null,
  ].filter((fact): fact is string => fact !== null);
  const label = [title, ...facts, video ? null : 'No video'].filter(Boolean).join(', ');
  return (
    <View accessible accessibilityLabel={label} style={styles.card}>
      {song.videoId ? (
        <Image source={{ uri: thumbnailUrl(song.videoId) }} accessible={false} style={[styles.thumb, imageOutline(true)]} />
      ) : (
        <View style={[styles.thumb, styles.thumbBlank]}>
          <Gradient
            id={`gg${song.songId}`}
            from={[0, 0]}
            to={[1, 1]}
            stops={[
              { offset: 0, color: a },
              { offset: 0.5, color: b },
              { offset: 1, color: c },
            ]}
          />
          <EighthNote color={R.onSolid} size={IconSize.lg} />
        </View>
      )}
      <View style={styles.cardText}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {title}
        </Text>
        {facts.length > 0 || !video ? (
          <View style={styles.meta}>
            {!video ? (
              <View style={styles.chip}>
                <Text style={styles.chipLabel}>No video</Text>
              </View>
            ) : null}
            {facts.length > 0 ? (
              <Text style={styles.metaText} numberOfLines={2}>
                {facts.join(' · ')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function SongRow({ song, place, selected, best, onPress }: { song: ReelSong; place: RowPlace; selected: boolean; best: number | undefined; onPress: () => void }) {
  const title = songTitleOnly(song.artist, song.title);
  const facts = [
    place.underHeader ? null : song.artist || null,
    playsWithVideo(song) ? null : 'No video',
    best ? `Best ${best.toLocaleString('en-US')}` : null,
  ].filter((fact): fact is string => fact !== null);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={[title, ...facts].join(', ')}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <SongLead n={place.n} videoId={song.videoId} colors={R} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, selected && styles.rowTitleOn]} numberOfLines={2}>
          {title}
        </Text>
        {facts.length > 0 ? (
          <Text style={styles.metaText} numberOfLines={1}>
            {facts.join(' · ')}
          </Text>
        ) : null}
      </View>
      {/* a mark for the chosen song: not its colour alone */}
      {selected ? <Check size={IconSize.md} color={R.indigoText} strokeWidth={2} /> : null}
    </Pressable>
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

/** Start: the chosen song, then the songs by album, and one Play that stays in reach. */
export function GapStart({ songs, selectedId, bests, gaps, onSelect, onPlay, onSettings, onClose, topInset, bottomInset }: StartProps) {
  // the album of the song it opened on: picking another song never folds a list under the thumb
  const [openAt] = useState(selectedId);
  const chosen = songs.find((s) => s.songId === selectedId) ?? songs[0];
  const video = chosen ? playsWithVideo(chosen) : false;
  const canPlay = !!chosen && (gaps === null || gaps > 0);
  const title = chosen ? songTitleOnly(chosen.artist, chosen.title) : '';
  const hint = !chosen ? '' : gaps === 0 ? 'No gaps in this song' : !video ? `${title} · Text only` : title;
  return (
    <View style={[styles.root, { paddingTop: topInset }]}>
      <View style={styles.header}>
        {onClose ? (
          <>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
              <X size={IconSize.lg} color={R.text} />
            </Pressable>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
              Gap game
            </Text>
          </>
        ) : (
          <View style={styles.title} />
        )}
        <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel="Settings" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <Settings size={IconSize.lg} color={R.text} />
        </Pressable>
      </View>
      <SongSections
        songs={songs}
        idOf={(song) => song.songId}
        colors={R}
        openAt={openAt}
        header={
          <View style={styles.choices}>
            {chosen ? <ChosenSong song={chosen} best={bests.get(chosen.songId)} gaps={gaps} /> : null}
          </View>
        }
        renderSong={(song, place) => (
          <SongRow song={song} place={place} selected={song.songId === chosen?.songId} best={bests.get(song.songId)} onPress={() => onSelect(song.songId)} />
        )}
      />
      <View style={[styles.footer, { paddingBottom: Spacing.sm + bottomInset }]}>
        <SquishPressable
          onPress={onPlay}
          disabled={!canPlay}
          accessibilityRole="button"
          accessibilityLabel="Play"
          accessibilityState={{ disabled: !canPlay }}
          style={[styles.play, !canPlay && styles.off]}
        >
          <Text style={styles.playLabel}>Play</Text>
        </SquishPressable>
        <Text style={styles.footHint} accessibilityLiveRegion="polite">
          {hint}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: R.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    minHeight: 56,
  },
  title: {
    flex: 1,
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    color: R.text,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  choices: {
    gap: Spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 76,
    padding: Spacing.sm + Spacing.xs,
    borderRadius: Radius.lg,
    backgroundColor: R.indigoSoft,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: R.border,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
  },
  rowTitleOn: {
    fontFamily: Fonts.uiBold,
    color: R.indigoText,
  },
  thumb: {
    width: THUMB_WIDTH,
    height: THUMB_HEIGHT,
    borderRadius: Radius.sm,
    backgroundColor: R.surface,
  },
  thumbBlank: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardText: {
    flex: 1,
    gap: Spacing.xs,
  },
  cardTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: 25,
    color: R.text,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  metaText: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    backgroundColor: Game.soft,
  },
  chipLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.text,
  },
  footer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    backgroundColor: R.background,
  },
  play: {
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.lg,
    backgroundColor: R.indigoFill,
  },
  playLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    color: R.onSolid,
  },
  footHint: {
    marginTop: Spacing.xs,
    minHeight: 18,
    textAlign: 'center',
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  off: {
    opacity: 0.4,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
