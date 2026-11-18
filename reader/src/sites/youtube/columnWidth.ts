import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { useLyrics } from '../../lyrics/store';
import { useSongsUi } from '../../lyrics/ui';
import { usePanelShare } from '../../overlay/panelWidth';
import { useOverlay } from '../../overlay/store';

/** YouTube's own variable for the width of the column beside the video; the player takes the rest (checked in Chrome). */
export const SIDEBAR_VAR = '--ytd-watch-flexy-sidebar-width';

/**
 * Whether the transcript or the lyrics are shown in the column (the same conditions as `Panel` and `YouTubeLyrics`),
 * so the column is only widened when there is something of ours in it.
 */
export function columnHasPanel(): boolean {
  const o = useOverlay.getState();
  const song = useLyrics.getState().song !== null;
  if (o.enabled !== true) return false;
  if (song) return useSongsUi.getState().open && useSongsUi.getState().status.kind === 'shown';
  return o.panelOpen && (o.status.kind === 'loaded' || o.status.kind === 'reading');
}

/**
 * The learner's panel width on YouTube (docs/pc-redesign.md P9): the column beside the video is set to the same share
 * of the window as the panels on every other site, and given back when nothing of ours is in it. YouTube lays the
 * player out from this variable, so the picture shrinks beside the panel as it does on the local player. In theatre
 * mode the column is under the video and YouTube's own layout stays.
 */
export function startColumnWidth(ctx: ContentScriptContext): void {
  const apply = () => {
    const flexy = document.querySelector<HTMLElement>('ytd-watch-flexy');
    if (!flexy) return;
    // Theatre mode: the column is under the video at YouTube's own width, so there is no width to set (and no relayout).
    if (columnHasPanel() && !flexy.hasAttribute('theater')) flexy.style.setProperty(SIDEBAR_VAR, `${Math.round(usePanelShare.getState().share * 1000) / 10}vw`, 'important');
    else flexy.style.removeProperty(SIDEBAR_VAR);
  };
  apply();
  const unsubscribe = [usePanelShare.subscribe(apply), useOverlay.subscribe(apply), useLyrics.subscribe(apply), useSongsUi.subscribe(apply)];
  ctx.addEventListener(document, 'yt-navigate-finish', apply);
  ctx.setInterval(apply, 2000);
  ctx.onInvalidated(() => {
    for (const stop of unsubscribe) stop();
    document.querySelector<HTMLElement>('ytd-watch-flexy')?.style.removeProperty(SIDEBAR_VAR);
  });
}
