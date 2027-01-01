import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ParsedLyrics } from '../../../lyrics/types';
import { LrclibUnreachable, UNREACHABLE_NOTE, type LrclibLyrics } from '../../lrclib';
import type { AppleSong } from '../bridge';
import { APPLE_WAIT_MS, createSongController, lyricsRank, type AppleStatus, type ControllerDeps } from '../controller';

const HEAD = 'xmlns="http://www.w3.org/ns/ttml" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" xml:lang="ja"';
const TTML_WORD = `<tt ${HEAD} itunes:timing="Word"><body><div>
<p begin="1.000" end="3.000" itunes:key="L1"><span begin="1.000" end="2.000">さよ</span><span begin="2.000" end="3.000">なら</span></p>
</div></body></tt>`;
const TTML_LINE = `<tt ${HEAD} itunes:timing="Line"><body><div>
<p begin="1.000" end="3.000" itunes:key="L1">さよならだけだった</p>
</div></body></tt>`;
const TTML_NONE = `<tt ${HEAD} itunes:timing="None"><body><div>
<p itunes:key="L1">さよならだけだった</p>
</div></body></tt>`;
const LRC: LrclibLyrics = { lrc: '[00:01.00]さよならだけだった\n[00:05.00]その一言で', synced: true, trackName: 't', artistName: 'a' };

const song = (songId: string, over: Partial<AppleSong> = {}): AppleSong => ({
  songId,
  title: '夜に駆ける',
  artist: 'YOASOBI',
  durationMs: 261000,
  accountStorefront: 'bg',
  ...over,
});

function setup(opts: { lrclib?: LrclibLyrics | null; page?: string | null } = {}) {
  vi.useFakeTimers();
  const shown: { parsed: ParsedLyrics; source: string; current: () => boolean }[] = [];
  const statuses: AppleStatus[] = [];
  const lrclib = vi.fn(async () => opts.lrclib ?? null);
  const clear = vi.fn();
  const deps: ControllerDeps = {
    show: (parsed, info, isCurrent) => shown.push({ parsed, source: info.source, current: isCurrent }),
    clear,
    setStatus: (s) => statuses.push(s),
    lrclib,
    memory: { get: async () => ({}), set: vi.fn() },
    offerChanges: vi.fn(),
    pageStorefront: () => (opts.page === undefined ? 'bg' : opts.page),
    setTimeout: (run, ms) => setTimeout(run, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
  return { controller: createSongController(deps), shown, statuses, lrclib, clear };
}

afterEach(() => vi.useRealTimers());

describe('lyricsRank', () => {
  it('orders the sources as documented', () => {
    expect(lyricsRank('apple', 'Word', 'syllable-localized')).toBeGreaterThan(lyricsRank('apple', 'Word', 'syllable'));
    expect(lyricsRank('apple', 'Word', 'syllable')).toBeGreaterThan(lyricsRank('apple', 'Line', 'lines'));
    expect(lyricsRank('apple', 'Line', 'lines')).toBeGreaterThan(lyricsRank('lrclib', 'Line'));
    expect(lyricsRank('lrclib', 'Line')).toBeGreaterThan(lyricsRank('apple', 'None', 'lines'));
    expect(lyricsRank('apple', 'None', 'lines')).toBeGreaterThan(lyricsRank('lrclib', 'None'));
  });
});

describe('the song controller (S3)', () => {
  it('shows Apple lyrics for the playing song', () => {
    const { controller, shown, statuses } = setup();
    controller.onSong(song('1'));
    controller.onLyrics('1', 'syllable', TTML_WORD);
    expect(shown).toHaveLength(1);
    expect(shown[0].source).toBe('apple');
    expect(shown[0].parsed.timing).toBe('Word');
    expect(statuses.at(-1)).toEqual({ kind: 'shown' });
  });

  it('ignores lyrics of another song, and lyrics before any song', () => {
    const { controller, shown } = setup();
    controller.onLyrics('1', 'syllable', TTML_WORD);
    controller.onSong(song('2'));
    controller.onLyrics('1', 'syllable', TTML_WORD);
    expect(shown).toHaveLength(0);
  });

  it('replaces worse lyrics with better ones, never the reverse', () => {
    const { controller, shown } = setup();
    controller.onSong(song('1'));
    controller.onLyrics('1', 'lines', TTML_LINE);
    controller.onLyrics('1', 'syllable', TTML_WORD);
    controller.onLyrics('1', 'lines', TTML_LINE);
    expect(shown.map((s) => s.parsed.timing)).toEqual(['Line', 'Word']);
  });

  it('asks LRCLIB when the page side says Apple has none, and shows the result', async () => {
    const { controller, shown, lrclib } = setup({ lrclib: LRC });
    controller.onSong(song('1'));
    controller.onNoLyrics('1');
    await vi.waitFor(() => expect(shown).toHaveLength(1));
    expect(lrclib).toHaveBeenCalledWith({ artist: 'YOASOBI', title: '夜に駆ける', durationMs: 261000 });
    expect(shown[0].source).toBe('lrclib');
    expect(shown[0].parsed.lines).toHaveLength(2);
  });

  it('asks LRCLIB after the wait when Apple says nothing at all', async () => {
    const { controller, shown, lrclib } = setup({ lrclib: LRC });
    controller.onSong(song('1'));
    await vi.advanceTimersByTimeAsync(APPLE_WAIT_MS - 1);
    expect(lrclib).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(lrclib).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(shown).toHaveLength(1));
  });

  it('says LRCLIB was out of reach, and asks again on "Try again"', async () => {
    const { controller, shown, statuses, lrclib } = setup({ lrclib: LRC });
    lrclib.mockRejectedValueOnce(new LrclibUnreachable());
    controller.onSong(song('1'));
    controller.onNoLyrics('1');
    await vi.waitFor(() => expect(statuses.at(-1)).toMatchObject({ kind: 'error', message: UNREACHABLE_NOTE }));
    const last = statuses.at(-1)!;
    if (last.kind === 'error') last.retry?.();
    await vi.waitFor(() => expect(shown).toHaveLength(1));
  });

  it('says so when neither has lyrics', async () => {
    const { controller, statuses } = setup({ lrclib: null });
    controller.onSong(song('1'));
    controller.onNoLyrics('1');
    await vi.waitFor(() => expect(statuses.at(-1)).toEqual({ kind: 'none' }));
  });

  it('lets Apple word timing replace LRCLIB lyrics that arrived first', async () => {
    const { controller, shown } = setup({ lrclib: LRC });
    controller.onSong(song('1'));
    controller.onNoLyrics('1');
    await vi.waitFor(() => expect(shown).toHaveLength(1));
    controller.onLyrics('1', 'syllable', TTML_WORD);
    expect(shown.map((s) => s.source)).toEqual(['lrclib', 'apple']);
  });

  it('looks for synced lyrics on LRCLIB when Apple lyrics have no times', async () => {
    const { controller, shown, lrclib } = setup({ lrclib: LRC });
    controller.onSong(song('1'));
    controller.onLyrics('1', 'lines', TTML_NONE);
    await vi.waitFor(() => expect(lrclib).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(shown).toHaveLength(2));
    expect(shown.map((s) => s.source)).toEqual(['apple', 'lrclib']);
    expect(shown[1].parsed.timing).not.toBe('None');
  });

  it('forgets everything when the song changes, and a late answer for the old song is dropped', async () => {
    const { controller, shown, clear } = setup({ lrclib: LRC });
    controller.onSong(song('1'));
    controller.onNoLyrics('1');
    controller.onSong(song('2'));
    await Promise.resolve();
    await Promise.resolve();
    expect(shown).toHaveLength(0);
    expect(clear).toHaveBeenCalledTimes(2);
    controller.onLyrics('2', 'syllable', TTML_WORD);
    expect(shown).toHaveLength(1);
    expect(shown[0].current()).toBe(true);
    controller.onSong(song('3'));
    expect(shown[0].current()).toBe(false);
  });

  it('does not start over for the same song announced again', () => {
    const { controller, shown, clear } = setup();
    controller.onSong(song('1'));
    controller.onLyrics('1', 'syllable', TTML_WORD);
    controller.onSong(song('1'));
    expect(shown).toHaveLength(1);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('warns about the wrong storefront instead of waiting for lyrics that cannot come', () => {
    const { controller, statuses, lrclib } = setup({ page: 'jp' });
    controller.onSong(song('1'));
    expect(statuses.at(-1)).toMatchObject({ kind: 'notice' });
    vi.advanceTimersByTime(APPLE_WAIT_MS * 2);
    expect(lrclib).not.toHaveBeenCalled();
  });

  it('goes idle when nothing plays', () => {
    const { controller, statuses } = setup();
    controller.onSong(song('1'));
    controller.onSong(null);
    expect(statuses.at(-1)).toEqual({ kind: 'idle' });
    expect(controller.current()).toBeNull();
  });

  it('reports lyrics it cannot read, and falls to LRCLIB', async () => {
    const { controller, statuses, lrclib } = setup({ lrclib: LRC });
    controller.onSong(song('1'));
    controller.onLyrics('1', 'syllable', '<not ttml');
    expect(statuses.some((s) => s.kind === 'error')).toBe(true);
    await vi.waitFor(() => expect(lrclib).toHaveBeenCalledTimes(1));
  });
});

type Offer = NonNullable<Parameters<ControllerDeps['offerChanges']>[0]>;

/** A controller whose LRCLIB answers as the test says, with what it showed and offered. */
function identified(answer: (fresh: boolean) => LrclibLyrics | null | Promise<LrclibLyrics | null>) {
  const shown: [string, number | undefined][] = [];
  const asked: boolean[] = [];
  let offered: Offer | null = null;
  const controller = createSongController({
    show: (_parsed, info) => shown.push([info.source, info.lrclibId]),
    clear: vi.fn(),
    setStatus: vi.fn(),
    lrclib: async (_q, fresh) => {
      asked.push(fresh === true);
      return answer(fresh === true);
    },
    memory: { get: async () => ({}), set: vi.fn() },
    offerChanges: (o) => (offered = o),
    pageStorefront: () => 'bg',
    setTimeout: () => 0,
    clearTimeout: () => undefined,
  });
  const play = async () => {
    controller.onSong(song('1'));
    await vi.waitFor(() => expect(offered).not.toBeNull());
  };
  return { controller, shown, asked, play, offered: () => offered! };
}

/** An answer that is given when the test says. */
function held() {
  let give!: (value: LrclibLyrics | null) => void;
  const answer = new Promise<LrclibLyrics | null>((resolve) => (give = resolve));
  return { answer, give };
}

describe('the LRCLIB id on Apple Music', () => {
  it('is the one of the response shown, and a corrected search takes the new one', async () => {
    let id = 11;
    const t = identified(() => ({ ...LRC, id }));
    await t.play();
    t.controller.onNoLyrics('1');
    await vi.waitFor(() => expect(t.shown).toHaveLength(1));
    id = 22;
    await t.offered().search('YOASOBI', '群青');
    expect(t.shown).toEqual([['lrclib', 11], ['lrclib', 22]]);
  });

  it('is not on a file or on Apple’s lyrics, even when a late answer comes after them', async () => {
    for (const other of ['file', 'apple'] as const) {
      const late = held();
      const t = identified(() => late.answer);
      await t.play();
      t.controller.onNoLyrics('1');
      if (other === 'file') await t.offered().file('[00:01.00]もう一度');
      else t.controller.onLyrics('1', 'syllable', TTML_WORD);
      late.give({ ...LRC, id: 11 });
      await Promise.resolve();
      expect(t.shown).toEqual([[other, undefined]]);
      expect(await t.offered().identify()).toMatch(/./);
    }
  });

  it('is asked for afresh on the learner’s click, and Apple’s word timing can still replace it', async () => {
    const t = identified((fresh) => (fresh ? { ...LRC, id: 33 } : LRC));
    await t.play();
    t.controller.onNoLyrics('1');
    await vi.waitFor(() => expect(t.shown).toHaveLength(1));
    expect(await t.offered().identify()).toBeNull();
    expect(t.asked).toEqual([false, true]);
    expect(t.shown).toEqual([['lrclib', undefined], ['lrclib', 33]]);
    t.controller.onLyrics('1', 'syllable', TTML_WORD);
    expect(t.shown.at(-1)).toEqual(['apple', undefined]);
  });

  it('does nothing for a song that changed, or Apple’s lyrics that arrived, meanwhile', async () => {
    for (const meanwhile of ['song', 'apple'] as const) {
      const late = held();
      const t = identified((fresh) => (fresh ? late.answer : LRC));
      await t.play();
      t.controller.onNoLyrics('1');
      await vi.waitFor(() => expect(t.shown).toHaveLength(1));
      const done = t.offered().identify();
      if (meanwhile === 'song') t.controller.onSong(song('2'));
      else t.controller.onLyrics('1', 'syllable', TTML_WORD);
      const count = t.shown.length;
      late.give({ ...LRC, id: 44 });
      expect(await done).toBeNull();
      expect(t.shown).toHaveLength(count);
    }
  });
});
