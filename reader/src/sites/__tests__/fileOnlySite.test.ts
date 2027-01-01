import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({
  browser: {
    storage: { local: { get: async () => ({}), set: async () => undefined, remove: async () => undefined }, onChanged: { addListener: () => undefined, removeListener: () => undefined } },
    runtime: { sendMessage: async () => null },
  },
}));

import { player } from '../../overlay/player';
import { useOverlay } from '../../overlay/store';
import { loadSubtitleFile } from '../../overlay/subtitleFile';
import type { SiteInfo } from '../registry';
import { FILE_ONLY_NOTE, startVideoSite, type VideoAdapter } from '../shared/videoSite';

/**
 * A made-up site whose captions can't be read: from the video, its id, its title and (in its entrypoint) where to mount,
 * it has the button, the keys and the learner's own subtitle file.
 */
const SITE: SiteInfo = { id: 'madeup', name: 'Made up', matches: ['*://video.example/*'], kind: 'video', sourceKind: 'file', series: true, clips: false, untitled: 'A video' };

const SRT = '1\n00:00:01,000 --> 00:00:03,000\n今日はいい天気ですね。\n\n2\n00:00:05,000 --> 00:00:07,000\n駅まで歩きましょう。\n';

function fakePage() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  vi.stubGlobal('window', { ...listeners, postMessage: () => undefined });
  vi.stubGlobal('document', { ...listeners, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] });
  vi.stubGlobal('requestAnimationFrame', () => 0);
}

const ctx = () => ({ isValid: true, setInterval: () => 0, addEventListener: () => undefined, onInvalidated: () => undefined }) as unknown as Parameters<typeof startVideoSite>[0];

const video = { paused: false, currentTime: 5.5, pause: vi.fn(), play: vi.fn(async () => undefined) } as unknown as HTMLVideoElement;
const adapter = (over: Partial<VideoAdapter> = {}): VideoAdapter => ({ site: SITE, video: () => video, videoId: () => 'ep1', title: () => 'Episode 1', show: () => 'A series', ...over });

afterEach(() => vi.unstubAllGlobals());

describe('a site with no captions to read', () => {
  it('takes the learner’s subtitle file and gives the player the video’s clock', async () => {
    fakePage();
    startVideoSite(ctx(), adapter());
    await vi.waitFor(() => expect(useOverlay.getState().status).toEqual({ kind: 'note', message: FILE_ONLY_NOTE }));
    await loadSubtitleFile(new File([SRT], 'ep1.srt'));
    expect(useOverlay.getState().cues.map((c) => c.text)).toEqual(['今日はいい天気ですね。', '駅まで歩きましょう。']);
    expect(player()!.source()).toEqual({ site: 'madeup', kind: 'file', videoId: 'ep1', title: 'Episode 1', show: 'A series' });
    expect(player()!.time()).toBe(5500);
    player()!.seek(1000);
    expect(video.currentTime).toBe(1);
  });

  it('uses the site’s own clock where the video’s is not the programme’s', () => {
    fakePage();
    const seek = vi.fn();
    startVideoSite(ctx(), adapter({ now: () => 42, seek }));
    expect(player()!.time()).toBe(42_000);
    player()!.seek(-5);
    expect(seek).toHaveBeenCalledWith(0);
  });
});
