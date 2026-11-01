import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LyricsActions } from '../../../lyrics/actions';
import type { SongMemory } from '../../../lyrics/memory';
import type { SongStatus } from '../../../lyrics/status';
import type { ParsedLyrics } from '../../../lyrics/types';
import type { LrclibLyrics } from '../../lrclib';
import type { VideoInfo } from '../song';
import { createYouTubeSongController, TRACKS_WAIT_MS } from '../songController';

const LRC: LrclibLyrics = { lrc: '[00:01.00]さよならだけだった\n[00:05.00]その一言で', synced: true, trackName: 't', artistName: 'a' };
const VIDEO: VideoInfo = { title: 'YOASOBI「夜に駆ける」 Official Music Video', author: 'YOASOBI', lengthSeconds: 261, category: 'Music', musicVideoType: '' };
const ID = 'abcdefghijk';

function setup(opts: { lrclib?: (q: { artist: string; title: string }) => LrclibLyrics | null; memory?: SongMemory } = {}) {
  vi.useFakeTimers();
  const shown: { parsed: ParsedLyrics; source: string; offsetMs: number }[] = [];
  const statuses: SongStatus[] = [];
  const queries: { artist: string; title: string; durationMs: number }[] = [];
  const saved: [string, unknown][] = [];
  let offered: LyricsActions | null = null;
  const c = createYouTubeSongController({
    show: (parsed, info, _current, offsetMs) => shown.push({ parsed, source: info.source, offsetMs }),
    clear: vi.fn(),
    setStatus: (s) => statuses.push(s),
    lrclib: async (q) => {
      queries.push(q);
      return opts.lrclib ? opts.lrclib(q) : LRC;
    },
    memory: { get: async () => opts.memory ?? {}, set: (k, p) => void saved.push([k, p]) },
    offerChanges: (o) => {
      offered = o;
    },
    setTimeout: (run, ms) => setTimeout(run, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  });
  return { c, shown, statuses, queries, saved, offered: () => offered };
}

afterEach(() => vi.useRealTimers());

describe('YouTube song lyrics', () => {
  it('asks LRCLIB for a music video with no captions of its own, with the length of the video', async () => {
    const t = setup();
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    t.c.onTracks(ID, false);
    await vi.runAllTimersAsync();
    expect(t.queries).toEqual([{ artist: 'YOASOBI', title: '夜に駆ける', durationMs: 261000 }]);
    expect(t.shown).toHaveLength(1);
    expect(t.shown[0].source).toBe('lrclib');
    expect(t.statuses.at(-1)).toEqual({ kind: 'shown' });
  });

  it('leaves the video to its own captions when it has Japanese ones made by people', async () => {
    const t = setup();
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    t.c.onTracks(ID, true);
    await vi.runAllTimersAsync();
    expect(t.queries).toEqual([]);
    expect(t.shown).toEqual([]);
    expect(t.statuses.at(-1)).toEqual({ kind: 'captions' });
    expect(t.offered()).not.toBeNull();
  });

  it('asks nothing for an ordinary video, and says nothing', async () => {
    const t = setup();
    t.c.onVideo(ID);
    t.c.onInfo(ID, { title: 'Part 1 - Intro', author: 'Teacher', lengthSeconds: 600, category: 'Education', musicVideoType: '' });
    t.c.onTracks(ID, false);
    await vi.runAllTimersAsync();
    expect(t.queries).toEqual([]);
    expect(t.statuses.at(-1)).toEqual({ kind: 'idle' });
    expect(t.offered()).toBeNull();
  });

  it('waits for the tracks, but not forever', async () => {
    const t = setup();
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    await vi.advanceTimersByTimeAsync(TRACKS_WAIT_MS - 100);
    expect(t.queries).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(t.queries).toHaveLength(1);
  });

  it('tries the other reading of Artist - Song when the first finds nothing', async () => {
    const t = setup({ lrclib: (q) => (q.title === 'A' ? LRC : null) });
    t.c.onVideo(ID);
    t.c.onInfo(ID, { ...VIDEO, title: 'A - B', author: 'Someone Else' });
    t.c.onTracks(ID, false);
    await vi.runAllTimersAsync();
    expect(t.queries.map((q) => q.title)).toEqual(['B', 'A']);
    expect(t.shown).toHaveLength(1);
  });

  it('says there are none when LRCLIB has nothing, and a corrected search is remembered', async () => {
    let found: LrclibLyrics | null = null;
    const t = setup({ lrclib: () => found });
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    t.c.onTracks(ID, false);
    await vi.runAllTimersAsync();
    expect(t.statuses.at(-1)).toEqual({ kind: 'none' });
    expect(await t.offered()!.search!('YOASOBI', 'Yoru ni Kakeru')).toMatch(/No synced lyrics/);
    found = LRC;
    expect(await t.offered()!.search!('YOASOBI', '夜に駆ける')).toBeNull();
    expect(t.shown).toHaveLength(1);
    expect(t.saved).toContainEqual([`youtube:${ID}`, { fix: { artist: 'YOASOBI', title: '夜に駆ける' }, lrc: null }]);
  });

  it('uses the remembered correction next time, and its timing', async () => {
    const t = setup({ memory: { fix: { artist: 'Ado', title: '唱' }, offsetMs: 800 } });
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    t.c.onTracks(ID, true);
    await vi.runAllTimersAsync();
    expect(t.queries).toEqual([{ artist: 'Ado', title: '唱', durationMs: 261000 }]);
    expect(t.shown[0].offsetMs).toBe(800);
  });

  it('shows a remembered file without asking anyone, and takes a new one', async () => {
    const t = setup({ memory: { lrc: '[00:02.00]こんにちは\n[00:06.00]さよなら' } });
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    t.c.onTracks(ID, false);
    await vi.runAllTimersAsync();
    expect(t.queries).toEqual([]);
    expect(t.shown[0].source).toBe('file');
    expect(await t.offered()!.file!('[00:01.00]もう一度')).toBeNull();
    expect(t.shown).toHaveLength(2);
    expect(await t.offered()!.file!('   ')).toMatch(/./);
  });

  it('saves the timing, and forgets it at zero', async () => {
    const t = setup();
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    t.c.onTracks(ID, false);
    await vi.runAllTimersAsync();
    t.offered()!.offset!(-400);
    t.offered()!.offset!(0);
    expect(t.saved).toEqual([
      [`youtube:${ID}`, { offsetMs: -400 }],
      [`youtube:${ID}`, { offsetMs: null }],
    ]);
  });

  it('drops the answer of a video that has been left', async () => {
    const t = setup();
    t.c.onVideo(ID);
    t.c.onInfo(ID, VIDEO);
    t.c.onTracks(ID, false);
    t.c.onVideo('lmnopqrstuv');
    await vi.runAllTimersAsync();
    expect(t.shown).toEqual([]);
  });
});
