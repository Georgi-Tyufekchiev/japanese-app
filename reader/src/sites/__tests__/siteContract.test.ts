import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

const registered: { excludeMatches?: string[] }[] = [];
vi.mock('wxt/browser', () => ({
  browser: {
    permissions: { contains: async () => true },
    scripting: {
      getRegisteredContentScripts: async () => [],
      registerContentScripts: async (scripts: { excludeMatches?: string[] }[]) => void registered.push(...scripts),
    },
  },
}));

import { SAVED_LINE_SOURCES, savedLineUrl, SOURCES } from '@/utils/savedLines';

import { syncAnyPage } from '../../anypage/registration';
import { sourceLabel } from '../../stats/watchLog';
import { memoryKeys } from '../../subtitles/fileMemory';
import * as apple from '../applemusic/bridge';
import * as netflix from '../netflix/bridge';
import { netflixAdapter } from '../netflix/contentSide';
import { isAllowedSender } from '../lrclibBackground';
import { isSiteUrl, originsOf, SITES } from '../registry';
import type { VideoAdapter } from '../shared/videoSite';
import * as youtube from '../youtube/bridge';
import { youtubeAdapter } from '../youtube/contentSide';

/**
 * Every site of the registry must be whole (docs/pc-reader.md 6.6, "Adding a service"). A new row fails here until it
 * has its entry below, its entrypoints, its messages' check and its way back from a saved line.
 */
const PARTS: Record<string, { bridge: string; matches: string[]; readFromPage: (data: unknown) => unknown; sample: string; adapter?: () => VideoAdapter; videoIdOf?: (href: string) => string | null }> = {
  youtube: { bridge: youtube.BRIDGE, matches: youtube.YOUTUBE_MATCHES, readFromPage: youtube.readFromPage, sample: 'abcdefghijk', adapter: youtubeAdapter, videoIdOf: youtube.videoIdOf },
  netflix: { bridge: netflix.BRIDGE, matches: netflix.NETFLIX_MATCHES, readFromPage: netflix.readFromPage, sample: '81000001', adapter: netflixAdapter, videoIdOf: netflix.videoIdOf },
  applemusic: { bridge: apple.BRIDGE, matches: apple.APPLE_MATCHES, readFromPage: apple.readFromPage, sample: '1000000001' },
};

const ENTRYPOINTS = resolve(import.meta.dirname, '../../../entrypoints');

describe.each(SITES)('$name', (site) => {
  const parts = PARTS[site.id];

  it('has its parts', () => {
    expect(parts, 'add this site to PARTS').toBeDefined();
    expect(parts.bridge).toBe(`onigi-reader:${site.id}`);
    expect(parts.matches).toEqual(site.matches);
    expect(existsSync(resolve(ENTRYPOINTS, `${site.id}.content/index.tsx`))).toBe(true);
    expect(readFileSync(resolve(ENTRYPOINTS, `${site.id}.content/index.tsx`), 'utf8')).toContain('mountOverlay(');
    expect(site.kind === 'music' || !!parts.adapter).toBe(true);
  });

  it('checks what its page says', () => {
    for (const data of [null, 1, { bridge: parts.bridge }, { bridge: parts.bridge, from: 'content', kind: 'tracks' }, { bridge: 'x', from: 'page', kind: 'idle' }])
      expect(parts.readFromPage(data)).toBeNull();
  });

  it('is a source of saved lines with a way back', () => {
    expect(SAVED_LINE_SOURCES).toContain(site.sourceKind);
    const url = savedLineUrl({ sourceKind: site.sourceKind, sourceRef: parts.sample, startMs: 61_000 })!;
    expect(originsOf(site).some((origin) => url.startsWith(origin))).toBe(true);
    if (parts.videoIdOf) expect(parts.videoIdOf(url)).toBe(parts.sample);
    expect(savedLineUrl({ sourceKind: site.sourceKind, sourceRef: 'javascript:1', startMs: 0 })).toBeNull();
    expect(SOURCES[site.sourceKind].untitled).toBeTruthy();
  });

  it('is known to Stats, the file timing, the background and the any-page script', async () => {
    expect(sourceLabel(new Map(), `${site.id}:1`)).toBe(site.untitled);
    expect(memoryKeys({ site: site.id, show: 'A show', videoId: '1' }).show !== null).toBe(site.series);
    const page = `${originsOf(site)[0]}page`;
    expect(isSiteUrl(page)).toBe(true);
    // Only a site that plays songs may ask for lyrics.
    if (site.kind === 'music') expect(isAllowedSender(page)).toBe(true);
    registered.length = 0;
    await syncAnyPage();
    for (const match of site.matches) expect(registered[0].excludeMatches).toContain(match);
  });
});

describe('the registry', () => {
  it('has no id twice, and no other site gets in', () => {
    expect(new Set(SITES.map((s) => s.id)).size).toBe(SITES.length);
    expect(isSiteUrl('https://www.youtube.com.example.org/watch')).toBe(false);
    expect(isSiteUrl(undefined)).toBe(false);
  });
});
