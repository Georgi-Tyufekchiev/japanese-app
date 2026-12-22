import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ForwardRefExoticComponent,
  type RefAttributes,
} from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView as NativeWebView, type WebViewMessageEvent } from 'react-native-webview';

import { getVideoStrategy } from '@/services/db/deviceState';
import {
  buildPlayerLoad,
  DEFAULT_EMBED_STRATEGY,
  ERROR_WEBVIEW_LOAD,
  parseBridgeMessage,
  START_VOLUME,
  youtubeCommands,
  type EmbedStrategy,
  type PlayerState,
} from '@/utils/youtubeBridge';
import { allowNavigation } from '@/utils/youtubeTopPage';

export { DEFAULT_EMBED_STRATEGY, EMBED_STRATEGIES, type EmbedStrategy, type PlayerState } from '@/utils/youtubeBridge';

/** The few props and methods used here. react-native-webview 14's own prop type (iOS, Android and Windows props intersected) resolves to never. */
interface WebViewLiteProps {
  source: { html: string; baseUrl: string } | { uri: string; headers?: Record<string, string> };
  injectedJavaScript?: string;
  injectedJavaScriptBeforeContentLoaded?: string;
  userAgent?: string;
  style?: StyleProp<ViewStyle>;
  originWhitelist: string[];
  javaScriptEnabled: boolean;
  allowsInlineMediaPlayback: boolean;
  mediaPlaybackRequiresUserAction: boolean;
  allowsFullscreenVideo: boolean;
  scrollEnabled: boolean;
  bounces: boolean;
  onLoadStart: () => void;
  onLoadEnd: (event?: { nativeEvent?: { url?: string } }) => void;
  onMessage: (event: WebViewMessageEvent) => void;
  onError: (event?: { nativeEvent?: { description?: string } }) => void;
  onHttpError: (event?: { nativeEvent?: { statusCode?: number; description?: string } }) => void;
  onNavigationStateChange: (event?: { url?: string }) => void;
  onShouldStartLoadWithRequest: (request: { url: string; navigationType?: string; isTopFrame?: boolean }) => boolean;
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
  /** How the page is loaded (see `EmbedStrategy`). Without it, the one chosen in the Video test (stored on this phone). */
  strategy?: EmbedStrategy;
  /** Volume set when the player is ready; null leaves YouTube's own. Default 20. */
  startVolume?: number | null;
  /** Silent for good (a second player beside the one with the sound); `strategy` has to be one of our own pages. */
  muted?: boolean;
  onReady?: () => void;
  /** The video's position in ms, about every 250 ms while it plays, and once on a seek or a state change. */
  onTime?: (ms: number) => void;
  onState?: (state: PlayerState) => void;
  /**
   * YouTube's error code (101 / 150 no embedding, 152 / 153 player configuration), -1 page script blocked or an error
   * text on the page, -2 web view failed or never ready; `text` says more when the page or the web view has some.
   */
  onError?: (code: number, text?: string) => void;
  onDuration?: (sec: number) => void;
  /** The page the web view is on now (its top-level address). */
  onPage?: (url: string) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * The YouTube IFrame player in one `WebView`. It takes no touches (the reels cards scroll over it), so every control is
 * ours, through the ref. The page and its messages are in `utils/youtubeBridge.ts`.
 */
export const YouTubePlayer = forwardRef<YouTubePlayerHandle, YouTubePlayerProps>(function YouTubePlayer(
  { videoId, strategy: strategyProp, startVolume = START_VOLUME, muted = false, onReady, onTime, onState, onError, onDuration, onPage, style },
  ref,
) {
  // Without a `strategy` prop the stored choice; the web view mounts once it is read (a failed read is the default).
  const [stored, setStored] = useState<EmbedStrategy | null>(null);
  useEffect(() => {
    if (strategyProp) return;
    let alive = true;
    Promise.resolve()
      .then(() => getVideoStrategy())
      .then(
        (found) => alive && setStored(found ?? DEFAULT_EMBED_STRATEGY),
        () => alive && setStored(DEFAULT_EMBED_STRATEGY),
      );
    return () => {
      alive = false;
    };
  }, [strategyProp]);
  const strategy = strategyProp ?? stored;
  // `app-referer`: the Referer header goes only with the first request, so another video is a new source, not a navigation.
  const [swap, setSwap] = useState<{
    id: string;
    startSec: number;
    autoplay: boolean;
    from: string;
  } | null>(null);
  const current = swap && swap.from === videoId ? swap : null;
  const webView = useRef<WebViewLiteHandle>(null);
  const loaded = useRef(false);
  const pending = useRef<string[]>([]);
  const callbacks = useRef({
    onReady,
    onTime,
    onState,
    onError,
    onDuration,
    onPage,
  });
  callbacks.current = { onReady, onTime, onState, onError, onDuration, onPage };

  const load = useMemo(
    () =>
      strategy
        ? buildPlayerLoad({
            videoId: current?.id ?? videoId,
            strategy,
            startVolume,
            startSec: current?.startSec ?? 0,
            autoplay: current?.autoplay ?? false,
            muted,
          })
        : null,
    [videoId, strategy, startVolume, current, muted],
  );

  const reportError = useCallback((code: number, text?: string) => {
    const cb = callbacks.current.onError;
    if (text === undefined || text === '') cb?.(code);
    else cb?.(code, text);
  }, []);

  const send = useCallback((js: string) => {
    if (loaded.current) webView.current?.injectJavaScript(js);
    else pending.current.push(js);
  }, []);

  const strategyNow = useRef(strategy);
  strategyNow.current = strategy;

  useImperativeHandle(
    ref,
    () => ({
      cue: (id, startSec = 0) => {
        if (strategyNow.current === 'app-referer') setSwap({ id, startSec, autoplay: false, from: videoId });
        else send(youtubeCommands.cue(id, startSec));
      },
      load: (id, startSec = 0) => {
        if (strategyNow.current === 'app-referer') setSwap({ id, startSec, autoplay: true, from: videoId });
        else send(youtubeCommands.load(id, startSec));
      },
      seek: (sec) => send(youtubeCommands.seek(sec)),
      play: () => send(youtubeCommands.play()),
      pause: () => send(youtubeCommands.pause()),
      mute: () => send(youtubeCommands.mute()),
      unmute: () => send(youtubeCommands.unmute()),
      setVolume: (n) => send(youtubeCommands.setVolume(n)),
    }),
    [send, videoId],
  );

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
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
          reportError(message.code, message.text);
          break;
        case 'duration':
          cb.onDuration?.(message.sec);
          break;
      }
    },
    [reportError],
  );

  return (
    <View
      pointerEvents="none"
      style={[styles.box, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {load ? (
        <WebView
          ref={webView}
          source={load.source}
          injectedJavaScript={load.script}
          injectedJavaScriptBeforeContentLoaded={load.script}
          userAgent={load.userAgent}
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
          onLoadEnd={(event) => {
            const url = event?.nativeEvent?.url;
            if (url) callbacks.current.onPage?.(url);
            loaded.current = true;
            const queued = pending.current;
            pending.current = [];
            for (const js of queued) webView.current?.injectJavaScript(js);
          }}
          onMessage={onMessage}
          onNavigationStateChange={(nav) => {
            if (nav?.url) callbacks.current.onPage?.(nav.url);
          }}
          onShouldStartLoadWithRequest={(request) => allowNavigation(request)}
          onHttpError={(event) => {
            const { statusCode, description } = event?.nativeEvent ?? {};
            reportError(statusCode ?? ERROR_WEBVIEW_LOAD, `http ${description ?? ''}`.trim());
          }}
          onError={(event) => reportError(ERROR_WEBVIEW_LOAD, event?.nativeEvent?.description)}
        />
      ) : null}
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
