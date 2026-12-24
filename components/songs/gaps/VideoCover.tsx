import { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

import { posterFrame, posterUrl } from '@/utils/reelsView';

import { Game, R } from './palette';

const FADE_MS = 180;

/**
 * Our own picture over the video band whenever the video is not playing, so YouTube's overlay (title, share, "More
 * videos", its logo and play button) is never seen. It comes at once, fades out (at once with Reduce Motion) and takes the touches.
 */
export function VideoCover({ videoId, width, height, shown, reduceMotion }: { videoId: string; width: number; height: number; shown: boolean; reduceMotion: boolean }) {
  const [opacity] = useState(() => new Animated.Value(shown ? 1 : 0));
  useEffect(() => {
    // It covers at once (a fade would show YouTube's button for a moment) and fades only when the video takes over.
    if (reduceMotion || shown) {
      opacity.setValue(shown ? 1 : 0);
      return;
    }
    const animation = Animated.timing(opacity, { toValue: 0, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [shown, reduceMotion, opacity]);
  const poster = posterFrame({ width, height });
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.cover, { opacity }]}
      pointerEvents={shown ? 'auto' : 'none'}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={shown ? 'video-cover' : 'video-cover-gone'}
    >
      <Image
        source={{ uri: posterUrl(videoId) }}
        style={{ position: 'absolute', left: poster.x, top: poster.y, width: poster.width, height: poster.height }}
        accessibilityIgnoresInvertColors
      />
      <View style={[StyleSheet.absoluteFill, styles.dim]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: {
    backgroundColor: R.background, // behind the picture while it loads
    overflow: 'hidden',
  },
  dim: {
    backgroundColor: Game.veil,
  },
});
