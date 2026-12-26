import { requireOptionalNativeModule, useEventListener } from 'expo';
import type { VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import type { ShownClip } from '@/utils/footage';
import type { Rect } from '@/utils/reelsView';

/** Only in the installed app; without it a card shows its album cover. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const video = requireOptionalNativeModule('ExpoVideo') ? (require('expo-video') as typeof import('expo-video')) : null;
export const canPlayOwn = video !== null;

/** iOS may hold a silent video when the song starts beside it: it is started again, this often per card. */
const RESTARTS = 3;
const RESTART_MS = 350;
const TIME_EVERY_SEC = 0.25;

interface OwnClipLayerProps {
  clip: ShownClip & { file: string };
  /** Where it stands on the screen (`clipFrame`). */
  frame: Rect;
  /** False while the learner has paused, or something is over the screen. */
  playing: boolean;
  /** Round and round; once under Reduce Motion. */
  loop: boolean;
  /** The clip that has a picture now, so its card can take the cover away; null: none. */
  onShown: (clipId: string | null) => void;
  onFailed: (clipId: string) => void;
}

/** One of the learner's own videos behind a card (docs/songs.md 20), from the phone and silent: the song's sound is the reels' own player's. */
export function OwnClipLayer(props: OwnClipLayerProps) {
  /** How far each has played; one that comes back goes on where it was. */
  const [places] = useState(() => new Map<string, number>());
  return video ? <Playing key={props.clip.id} {...props} places={places} kit={video} /> : null;
}

function Playing({ clip, frame, playing, loop, onShown, onFailed, places, kit }: OwnClipLayerProps & { places: Map<string, number>; kit: typeof import('expo-video') }) {
  const player: VideoPlayer = kit.useVideoPlayer(clip.file, (p) => {
    p.muted = true;
    // Never takes the sound from the song in the web view.
    p.audioMixingMode = 'mixWithOthers';
    p.timeUpdateEventInterval = TIME_EVERY_SEC;
    p.currentTime = places.get(clip.id) ?? 0;
  });
  const wants = useRef(playing);
  const restarts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- the player is a native object: this is how it is told
    player.loop = loop;
  }, [player, loop]);
  useEffect(() => {
    wants.current = playing;
    restarts.current = 0;
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  useEffect(() => {
    if (shown) onShown(clip.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, clip.id]);
  useEffect(() => {
    // iOS pauses it with the app.
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active' && wants.current) player.play();
    });
    return () => {
      back.remove();
      if (timer.current) clearTimeout(timer.current);
      onShown(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    places.set(clip.id, player.duration > 0 && currentTime > player.duration - 1 ? 0 : currentTime);
    if (currentTime > 0) setShown(true);
  });
  useEventListener(player, 'playToEnd', () => {
    if (!loop) wants.current = false; // its last picture stays
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying || !wants.current || restarts.current >= RESTARTS) return;
    restarts.current += 1;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (wants.current) player.play();
    }, RESTART_MS);
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onFailed(clip.id);
  });

  return (
    <View style={[StyleSheet.absoluteFill, styles.layer, { opacity: shown ? 1 : 0 }]} pointerEvents="none" testID="own-clip">
      <kit.VideoView
        player={player}
        nativeControls={false}
        allowsVideoFrameAnalysis={false}
        contentFit={clip.fill ? 'cover' : 'contain'}
        style={{ position: 'absolute', left: frame.x, top: frame.y, width: frame.width, height: frame.height }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    overflow: 'hidden',
  },
});
