import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  type ForwardRefExoticComponent,
  type RefAttributes,
} from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView as NativeWebView, type WebViewMessageEvent } from 'react-native-webview';

import {
  buildPlayerHtml,
  DEFAULT_EMBED_STRATEGY,
  embedConfig,
  ERROR_WEBVIEW_LOAD,
  parseBridgeMessage,
  START_VOLUME,
  youtubeCommands,
  type EmbedStrategy,
  type PlayerState,
} from '@/utils/youtubeBridge';

export { DEFAULT_EMBED_STRATEGY, EMBED_STRATEGIES, type EmbedStrategy, type PlayerState } from '@/utils/youtubeBridge';

/** The few props and methods used here. react-native-webview 14's own prop type (iOS, Android and Windows props intersected) resolves to never. */
interface WebViewLiteProps {
  source: { html: string; baseUrl: string };
  style?: StyleProp<ViewStyle>;
  originWhitelist: string[];
  javaScriptEnabled: boolean;
  allowsInlineMediaPlayback: boolean;
  mediaPlaybackRequiresUserAction: boolean;
  allowsFullscreenVideo: boolean;
  scrollEnabled: boolean;
  bounces: boolean;
  onLoadStart: () => void;
  onLoadEnd: () => void;
  onMessage: (event: WebViewMessageEvent) => void;
  onError: () => void;
}
interface WebViewLiteHandle {
  injectJavaScript: (js: string) => void;
}
const WebView = NativeWebView as unknown as ForwardRefExoticComponent<WebViewLiteProps & RefAttributes<WebViewLiteHandle>>;

export interface YouTubePlayerHandle {
  /** Load a video without playing it. */
  cue: (videoId: string, startSec?: number) => void;
  /** Load a video and play it. */
  load: (videoId: string, startSec?: number) => void;
  seek: (sec: number) => void;
  play: () => void;
  pause: () => void;
  mute: () => void;
  unmute: () => void;
  setVolume: (n: number) => void;
}

interface YouTubePlayerProps {
  /** The video the page is built with. A new id or strategy reloads the page; to change video in place use `cue` / `load`. */
  videoId: string;
  /** How the page gets an origin (see `EmbedStrategy`). */
  strategy?: EmbedStrategy;
  /** Volume set when the player is ready; null leaves YouTube's own. Default 20. */
  startVolume?: number | null;
  onReady?: () => void;
  /** The video's position in ms, about every 250 ms while it plays, and once on a seek or a state change. */
  onTime?: (ms: number) => void;
  onState?: (state: PlayerState) => void;
  /** YouTube's error code (101 / 150 no embedding, 152 / 153 player configuration), -1 page script blocked, -2 web view failed. */
  onError?: (code: number) => void;
  onDuration?: (sec: number) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * The YouTube IFrame player in one `WebView`. It takes no touches (the reels cards scroll over it), so every control is
 * ours, through the ref. The page and its messages are in `utils/youtubeBridge.ts`.
 */
export const YouTubePlayer = forwardRef<YouTubePlayerHandle, YouTubePlayerProps>(function YouTubePlayer(
  {
    videoId,
    strategy = DEFAULT_EMBED_STRATEGY,
    startVolume = START_VOLUME,
    onReady,
    onTime,
    onState,
    onError,
    onDuration,
    style,
  },
  ref,
) {
  const webView = useRef<WebViewLiteHandle>(null);
  const loaded = useRef(false);
  const pending = useRef<string[]>([]);
  const callbacks = useRef({ onReady, onTime, onState, onError, onDuration });
  callbacks.current = { onReady, onTime, onState, onError, onDuration };

  const source = useMemo(
    () => ({ html: buildPlayerHtml({ videoId, strategy, startVolume }), baseUrl: embedConfig(strategy).baseUrl }),
    [videoId, strategy, startVolume],
  );

  const send = useCallback((js: string) => {
    if (loaded.current) webView.current?.injectJavaScript(js);
    else pending.current.push(js);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      cue: (id, startSec) => send(youtubeCommands.cue(id, startSec)),
      load: (id, startSec) => send(youtubeCommands.load(id, startSec)),
      seek: (sec) => send(youtubeCommands.seek(sec)),
      play: () => send(youtubeCommands.play()),
      pause: () => send(youtubeCommands.pause()),
      mute: () => send(youtubeCommands.mute()),
      unmute: () => send(youtubeCommands.unmute()),
      setVolume: (n) => send(youtubeCommands.setVolume(n)),
    }),
    [send],
  );

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    const message = parseBridgeMessage(event.nativeEvent.data);
    if (!message) return;
    const cb = callbacks.current;
    switch (message.type) {
      case 'ready':
        cb.onReady?.();
        break;
      case 'time':
        cb.onTime?.(message.ms);
        break;
      case 'state':
        cb.onState?.(message.state);
        break;
      case 'error':
        cb.onError?.(message.code);
        break;
      case 'duration':
        cb.onDuration?.(message.sec);
        break;
    }
  }, []);

  return (
    <View pointerEvents="none" style={[styles.box, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView
        ref={webView}
        source={source}
        style={styles.web}
        originWhitelist={['*']}
        javaScriptEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo={false}
        scrollEnabled={false}
        bounces={false}
        onLoadStart={() => {
          loaded.current = false;
        }}
        onLoadEnd={() => {
          loaded.current = true;
          const queued = pending.current;
          pending.current = [];
          for (const js of queued) webView.current?.injectJavaScript(js);
        }}
        onMessage={onMessage}
        onError={() => callbacks.current.onError?.(ERROR_WEBVIEW_LOAD)}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
    backgroundColor: '#000', // the video's own black while it loads
  },
  web: {
    flex: 1,
    backgroundColor: '#000', // the video's own black while it loads
  },
});
