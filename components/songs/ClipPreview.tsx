import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Radius } from '@/constants/theme';
import { clipFrame, isTall, type ShownClip } from '@/utils/footage';

import { BlurredPicture, type CardSong } from './reels/CardBackdrop';
import { FancamLayer } from './reels/FancamLayer';
import { OwnClipLayer } from './reels/OwnClipLayer';
import { HEADER_HEIGHT, R } from './reels/palette';

/** The top row of Reels with the status bar over it. */
const TOP = HEADER_HEIGHT + 50;

interface ClipPreviewProps {
  clip: ShownClip;
  song: CardSong;
  height: number;
  /** The video would not play. */
  onFailed: () => void;
}

/** The phone's screen made small, with the clip where Reels puts it. */
export function ClipPreview({ clip, song, height, onFailed }: ClipPreviewProps) {
  const screen = useWindowDimensions();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(false);
  const scale = height / screen.height;
  const width = Math.round(screen.width * scale);
  const at = clipFrame(screen, clip, TOP);
  const frame = { x: at.x * scale, y: at.y * scale, width: at.width * scale, height: at.height * scale };
  const onShown = (id: string | null) => setShown(id !== null);
  return (
    <View style={[styles.screen, { width, height }]} accessible accessibilityLabel={shown ? 'Preview, playing' : 'Preview'}>
      {isTall(clip) ? null : <BlurredPicture song={song} pictureId={song.coverId ?? song.videoId} width={width} height={height} />}
      {clip.file ? (
        <OwnClipLayer clip={{ ...clip, file: clip.file }} frame={frame} playing loop={!reduced} onShown={onShown} onFailed={onFailed} />
      ) : (
        <FancamLayer clipId={clip.id} visible={shown} playing loop={!reduced} frame={frame} clear={!isTall(clip)} onShown={onShown} onFailed={onFailed} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    alignSelf: 'center',
    overflow: 'hidden',
    borderRadius: Radius.md,
    backgroundColor: R.background,
  },
});
