import { ImagePlus, Smartphone, SquarePlay, Trash } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { ListRow } from '@/components/ListRow';
import { SegmentedControl } from '@/components/SegmentedControl';
import { openInYouTube } from '@/components/songs/AppClipRow';
import { ClipPreview } from '@/components/songs/ClipPreview';
import type { CardSong } from '@/components/songs/reels/CardBackdrop';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { playableClip } from '@/services/clipFiles';
import { sizeText, type SongClip } from '@/utils/songClips';

const PREVIEW = 300;
const FITS = [
  { key: 'whole', label: 'Whole picture' },
  { key: 'fill', label: 'Fill screen' },
] as const;

interface ClipSheetProps {
  clip: SongClip | null;
  /** Its bytes on this phone; null: not here. */
  bytes: number | null;
  song: CardSong;
  onClose: () => void;
  onFill: (fill: boolean) => void;
  /** Choose the video again (called once the sheet is gone: Photos opens over the page). */
  onPutBack: (clip: SongClip) => void;
  onDrop: (clip: SongClip) => void;
  onDelete: (clip: SongClip) => void;
}

/** One of the learner's videos on a song: how it looks in Reels, its fit, its space on the phone, and Delete. */
export function ClipSheet({ clip, bytes, song, onClose, onFill, onPutBack, onDrop, onDelete }: ClipSheetProps) {
  const { colors } = useTheme();
  // Drawn while the sheet slides away.
  const [last, setLast] = useState(clip);
  if (clip && clip !== last) setLast(clip);
  const [failed, setFailed] = useState<string | null>(null);
  const afterClose = useRef<(() => void) | null>(null);
  const shown = clip ? playableClip(clip) : null;

  const confirm = (title: string, message: string, label: string, then: () => void) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: label, style: 'destructive', onPress: then },
    ]);

  return (
    <BottomSheet
      visible={clip !== null}
      title={last?.name || 'Video'}
      onClose={onClose}
      onDismiss={() => {
        const next = afterClose.current;
        afterClose.current = null;
        next?.();
      }}
    >
      {last ? (
        <ScrollView contentContainerStyle={styles.body}>
          {clip && shown && failed !== clip.id ? <ClipPreview clip={shown} song={song} height={PREVIEW} onFailed={() => setFailed(clip.id)} /> : null}
          {clip && failed === clip.id ? (
            <Text style={[styles.note, { color: colors.amberText }]} accessibilityLiveRegion="polite">
              This video can’t play here.
            </Text>
          ) : null}
          {last.videoId === null && bytes !== null ? (
            <SegmentedControl segments={FITS} selected={last.fill ? 'fill' : 'whole'} onSelect={(key) => onFill(key === 'fill')} accessibilityLabel="Fit" />
          ) : null}
          {last.videoId === null && bytes === null ? (
            <ListRow
              title="Choose it again"
              detail="Not on this phone"
              icon={ImagePlus}
              onPress={() => {
                afterClose.current = () => onPutBack(last);
                onClose();
              }}
            />
          ) : null}
          {last.videoId === null && bytes !== null ? (
            <ListRow
              title="Free up space"
              value={sizeText(bytes)}
              icon={Smartphone}
              chevron={false}
              onPress={() => confirm('Remove from this phone?', 'Check that the video is still in Photos: you can choose it again from there.', 'Remove', () => onDrop(last))}
            />
          ) : null}
          {last.videoId ? <ListRow title="Open in YouTube" icon={SquarePlay} chevron={false} onPress={() => openInYouTube(last.videoId ?? '')} /> : null}
          <ListRow
            title="Delete"
            icon={Trash}
            chevron={false}
            last
            onPress={() =>
              confirm('Delete this video?', last.videoId ? 'The song won’t show it any more.' : 'The song won’t show it any more. Photos keeps its own.', 'Delete', () => onDelete(last))
            }
          />
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  note: {
    ...TextStyles.rowDetail,
  },
});
