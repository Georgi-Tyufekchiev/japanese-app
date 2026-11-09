import { createRoot } from 'react-dom/client';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { ControlButton } from '../../src/overlay/ControlButton';
import { Overlay } from '../../src/overlay/Overlay';
import { Panel } from '../../src/overlay/Panel';
import lyricsCss from '../../src/lyrics/lyrics.css?inline';
import wordsCss from '../../src/lyrics/words.css?inline';
import grammarCss from '../../src/overlay/grammar.css?inline';
import mineCss from '../../src/overlay/mine.css?inline';
import baseCss from '../../src/ui/base.css?inline';
import overlayThemeCss from '../../src/ui/overlay-theme.css?inline';
import { YOUTUBE_MATCHES } from '../../src/sites/youtube/bridge';
import { watchPageTheme } from '../../src/sites/youtube/pageTheme';
import { YouTubeLyrics } from '../../src/sites/youtube/YouTubeLyrics';
import { startYouTube } from '../../src/sites/youtube/contentSide';
import controlCss from './control.css?inline';
import lyricsPlayerCss from './lyrics-player.css?inline';
import lyricsSideCss from './lyrics-side.css?inline';
import panelCss from './panel.css?inline';
import css from './style.css?inline';

/** The overlay on YouTube (docs/pc-reader.md 6.1): in a closed shadow root inside the player, so it follows full screen. */
export default defineContentScript({
  matches: YOUTUBE_MATCHES,
  // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
  cssInjectionMode: 'manual',
  async main(ctx) {
    startYouTube(ctx);
    ctx.onInvalidated(watchPageTheme());
    const ui = await createShadowRootUi(ctx, {
      name: 'onigi-overlay',
      css: [overlayThemeCss, baseCss, css, grammarCss, mineCss].join('\n'),
      mode: 'closed',
      position: 'inline',
      anchor: '#movie_player',
      append: 'last',
      onMount(container) {
        container.className = 'onigi-root';
        // Clicks on the line and the popup are ours: YouTube must not also play, pause or open its menu on them.
        for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'wheel'])
          container.addEventListener(type, (event) => event.stopPropagation());
        const root = createRoot(container);
        root.render(<Overlay />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    ui.autoMount();

    // The overlay's one button, in YouTube's control bar beside CC and the settings: it hides with the controls.
    const control = await createShadowRootUi(ctx, {
      name: 'onigi-control',
      css: [overlayThemeCss, controlCss].join('\n'),
      mode: 'closed',
      position: 'inline',
      anchor: '#movie_player .ytp-right-controls',
      append: 'first',
      onMount(container) {
        // Clicks in the menu are ours: YouTube's player must not also act on them.
        for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu'])
          container.addEventListener(type, (event) => event.stopPropagation());
        const root = createRoot(container);
        root.render(<ControlButton />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    control.autoMount();

    // The transcript, at the top of the column of recommendations (they stay below it: hiding them makes YouTube
    // rearrange the page). The full path: a bare #secondary also matches the loading skeleton's.
    const panel = await createShadowRootUi(ctx, {
      name: 'onigi-panel',
      css: [overlayThemeCss, baseCss, panelCss, grammarCss, mineCss].join('\n'),
      mode: 'closed',
      position: 'inline',
      anchor: 'ytd-watch-flexy #secondary-inner',
      append: 'first',
      onMount(container) {
        const root = createRoot(container);
        root.render(<Panel />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    panel.autoMount();

    // A music video's lyrics: beside the video, above the transcript (which gives way to them), and over the video in
    // full screen. The same component in two places; each shows only where it belongs.
    const mountLyrics = (name: string, where: 'side' | 'player', anchor: string, append: 'first' | 'last', css: string) =>
      createShadowRootUi(ctx, {
        name,
        css,
        mode: 'closed',
        position: 'inline',
        anchor,
        append,
        onMount(container) {
          container.className = 'onigi-root';
          // Clicks in the lyrics are ours: YouTube must not also play, pause or open its menu on them.
          for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'wheel'])
            container.addEventListener(type, (event) => event.stopPropagation());
          const root = createRoot(container);
          root.render(<YouTubeLyrics where={where} />);
          return root;
        },
        onRemove: (root) => root?.unmount(),
      });
    const side = await mountLyrics('onigi-lyrics', 'side', 'ytd-watch-flexy #secondary-inner', 'first', [overlayThemeCss, baseCss, panelCss, grammarCss, mineCss, wordsCss, lyricsCss, lyricsSideCss].join('\n'));
    side.autoMount();
    const inPlayer = await mountLyrics('onigi-lyrics-player', 'player', '#movie_player', 'last', [overlayThemeCss, baseCss, panelCss, grammarCss, mineCss, wordsCss, lyricsCss, lyricsPlayerCss].join('\n'));
    inPlayer.autoMount();
  },
});
