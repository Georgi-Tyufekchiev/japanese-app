import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';

import lyricsCss from '../lyrics/lyrics.css?inline';
import wordsCss from '../lyrics/words.css?inline';
import { SongColumn } from '../sites/shared/SongColumn';
import baseCss from '../ui/base.css?inline';
import overlayThemeCss from '../ui/overlay-theme.css?inline';
import { ControlButton } from './ControlButton';
import controlCss from './control.css?inline';
import grammarCss from './grammar.css?inline';
import { keepKeys, ourRoots } from './inside';
import mineCss from './mine.css?inline';
import { Overlay } from './Overlay';
import overlayCss from './overlay.css?inline';
import { watchPageTheme } from './pageTheme';
import { Panel } from './Panel';
import panelCss from './panel.css?inline';

/** Where one of our pieces goes on a site, and the site's own placing of it (later CSS wins). */
export interface Spot {
  anchor: string;
  append?: 'first' | 'last' | 'before';
  css?: string[];
  /** This panel is dark whatever the page is (a panel over a picture, Apple Music's lyrics: pc-redesign.md P9). */
  dark?: boolean;
}

export interface OverlayPlaces {
  /** A music site: lyrics, the button and the keys, with no line on a picture and no transcript. */
  music?: boolean;
  /** The line over the video and the word's card (on a music site, only the keys' card and notes). */
  line: Spot;
  /** The 鬼 button. */
  button: Spot;
  /** The transcript; `fitTo` gives the element whose height it takes (its own host when left out). */
  panel?: Spot & { fitTo?: () => Element | null; least?: number };
  /** A song's lyrics: beside the page, and over the video in full screen. */
  lyrics?: (Spot & { name: string; where?: 'side' | 'player'; videoLine?: boolean; hides?: string })[];
}

/** Clicks on what is ours: the site must not also play, pause or open its menu on them. */
const CLICKS = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'wheel'];

async function mount(ctx: ContentScriptContext, name: string, spot: Spot, css: string[], render: (host: Element) => ReactNode): Promise<void> {
  const ui = await createShadowRootUi(ctx, {
    name,
    // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
    css: [overlayThemeCss, ...css, ...(spot.css ?? [])].join('\n'),
    mode: 'closed',
    position: 'inline',
    anchor: spot.anchor,
    append: spot.append ?? 'last',
    onMount(container) {
      container.className = spot.dark ? 'onigi-root onigi-dark' : 'onigi-root';
      for (const type of CLICKS) container.addEventListener(type, (event) => event.stopPropagation());
      keepKeys(container);
      const shadow = container.getRootNode() as ShadowRoot;
      ourRoots.add(shadow);
      const root = createRoot(container);
      root.render(render(shadow.host));
      return { root, shadow };
    },
    onRemove: (mounted) => {
      if (!mounted) return;
      ourRoots.delete(mounted.shadow);
      mounted.root.unmount();
    },
  });
  // Sites redraw their pages: mounted again whenever the anchor comes back.
  ui.autoMount();
}

/** The overlay's interface, in closed shadow roots at the places a site gives (docs/pc-reader.md 6.1, 6.6). */
export async function mountOverlay(ctx: ContentScriptContext, places: OverlayPlaces): Promise<void> {
  ctx.onInvalidated(watchPageTheme());
  const words = [grammarCss, mineCss];
  await mount(ctx, 'onigi-overlay', places.line, [baseCss, overlayCss, ...words], () => <Overlay music={places.music} />);
  await mount(ctx, 'onigi-control', places.button, [controlCss], () => <ControlButton music={places.music} />);
  const panel = places.panel;
  if (panel) await mount(ctx, 'onigi-panel', panel, [baseCss, panelCss, ...words], (host) => <Panel fitTo={panel.fitTo ?? (() => host)} least={panel.least} />);
  for (const spot of places.lyrics ?? [])
    await mount(ctx, spot.name, spot, [baseCss, panelCss, ...words, wordsCss, lyricsCss], () => <SongColumn where={spot.where} videoLine={spot.videoLine} hides={spot.hides} />);
}
