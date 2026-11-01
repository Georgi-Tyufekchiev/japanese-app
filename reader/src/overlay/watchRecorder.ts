import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { localDateString } from '@/services/srs/dates';

import { withComprehension, withWatched, type WatchSource } from '../stats/watchLog';
import { updateWatchLog } from '../stats/watchStore';
import { player } from './player';
import { useOverlay } from './store';

const TICK_MS = 5000;
const FLUSH_MS = 30000;

/**
 * Stats' source (docs/pc-reader.md 4.10), for every site: counts the seconds the video actually plays while a track
 * is read, and records the share of its words the learner knew once the words are read. Kept in storage, a few
 * writes a minute.
 */
export function startWatchRecorder(ctx: ContentScriptContext): void {
  let pending = 0;
  let pendingSource: WatchSource | null = null;
  let last = performance.now();
  let recordedFor = '';

  const sourceNow = (): WatchSource | null => {
    const s = player()?.source();
    return s?.videoId ? { site: s.site, videoId: s.videoId, title: s.title, show: s.show } : null;
  };

  const flush = () => {
    const now = new Date();
    const seconds = pending;
    const source = pendingSource;
    pending = 0;
    const status = useOverlay.getState().status;
    const current = sourceNow();
    const comprehension = current && status.kind === 'loaded' && status.words > 0 ? { source: current, status } : null;
    if (!(seconds > 0 && source) && !comprehension) return;
    void updateWatchLog((log) => {
      let next = log;
      if (seconds > 0 && source) next = withWatched(next, source, localDateString(now), seconds, now.toISOString());
      if (comprehension) next = withComprehension(next, comprehension.source, comprehension.status.words, comprehension.status.known, now.toISOString());
      return next;
    }).catch(() => undefined);
  };

  ctx.setInterval(() => {
    const elapsed = Math.min((performance.now() - last) / 1000, TICK_MS / 500);
    last = performance.now();
    const p = player();
    const status = useOverlay.getState().status;
    if (!p || p.paused() || (status.kind !== 'loaded' && status.kind !== 'reading')) return;
    const source = sourceNow();
    if (!source) return;
    if (pendingSource && pendingSource.videoId !== source.videoId) flush();
    pendingSource = source;
    pending += elapsed;
  }, TICK_MS);
  ctx.setInterval(flush, FLUSH_MS);

  // Words just read: record the share known once per video, without waiting for the next flush.
  const unsubscribe = useOverlay.subscribe((state) => {
    if (state.status.kind !== 'loaded') return;
    const source = sourceNow();
    if (source && recordedFor !== watchId(source)) {
      recordedFor = watchId(source);
      flush();
    }
  });
  ctx.addEventListener(window, 'pagehide', flush);
  ctx.onInvalidated(() => {
    unsubscribe();
    flush();
  });
}

const watchId = (s: WatchSource) => `${s.site}:${s.videoId}`;
