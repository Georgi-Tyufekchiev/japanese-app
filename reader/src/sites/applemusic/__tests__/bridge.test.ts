import { describe, expect, it } from 'vitest';

import { BRIDGE, lyricsOfResponse, pageStorefront, readFromPage, readToPage, songOfItem, storefrontNotice } from '../bridge';

const page = { bridge: BRIDGE, from: 'page' };
const song = { ...page, kind: 'song', songId: '1490256995', title: '夜に駆ける', artist: 'YOASOBI', durationMs: 261000, accountStorefront: 'bg' };

describe('readFromPage (pc-reader.md 10.3)', () => {
  it('accepts the messages of the right shape', () => {
    expect(readFromPage(song)).not.toBeNull();
    expect(readFromPage({ ...song, accountStorefront: null })).not.toBeNull();
    expect(readFromPage({ ...page, kind: 'idle' })).not.toBeNull();
    expect(readFromPage({ ...page, kind: 'nolyrics', songId: '1490256995' })).not.toBeNull();
    expect(readFromPage({ ...page, kind: 'lyrics', songId: '1490256995', lyrics: 'syllable', ttml: '<tt/>' })).not.toBeNull();
  });

  it('ignores other window messages and fakes of the wrong shape', () => {
    expect(readFromPage(null)).toBeNull();
    expect(readFromPage('hello')).toBeNull();
    expect(readFromPage({ ...song, bridge: 'other' })).toBeNull();
    expect(readFromPage({ ...song, from: 'content' })).toBeNull();
    expect(readFromPage({ ...song, songId: '../../x' })).toBeNull();
    expect(readFromPage({ ...song, title: 'x'.repeat(301) })).toBeNull();
    expect(readFromPage({ ...song, durationMs: -1 })).toBeNull();
    expect(readFromPage({ ...song, accountStorefront: '<img>' })).toBeNull();
    expect(readFromPage({ ...page, kind: 'lyrics', songId: '1', lyrics: 'eval', ttml: '<tt/>' })).toBeNull();
    expect(readFromPage({ ...page, kind: 'lyrics', songId: '1', lyrics: 'lines', ttml: '' })).toBeNull();
    expect(readFromPage({ ...page, kind: 'lyrics', songId: '1', lyrics: 'lines', ttml: 'x'.repeat(6 * 1024 * 1024) })).toBeNull();
    expect(readFromPage({ ...page, kind: 'sql', query: 'DELETE FROM srs_cards' })).toBeNull();
  });

  it('reads commands for the page side only from the content script', () => {
    expect(readToPage({ bridge: BRIDGE, from: 'content', kind: 'hello' })).not.toBeNull();
    expect(readToPage({ bridge: BRIDGE, from: 'content', kind: 'seek', ms: 61000 })).not.toBeNull();
    expect(readToPage({ bridge: BRIDGE, from: 'page', kind: 'seek', ms: 61000 })).toBeNull();
    expect(readToPage({ bridge: BRIDGE, from: 'content', kind: 'seek', ms: -5 })).toBeNull();
    expect(readToPage({ bridge: BRIDGE, from: 'content', kind: 'seek', ms: 'soon' })).toBeNull();
    expect(readToPage({ bridge: BRIDGE, from: 'content', kind: 'eval' })).toBeNull();
  });
});

describe('storefronts (spike S-AM: a store other than the account plays previews)', () => {
  it('reads the store from the path', () => {
    expect(pageStorefront('/jp/album/x/1')).toBe('jp');
    expect(pageStorefront('/')).toBeNull();
    expect(pageStorefront('/browse')).toBeNull();
  });

  it('warns only when both are known and differ', () => {
    expect(storefrontNotice('bg', 'jp')).toMatch(/music\.apple\.com\/bg/);
    expect(storefrontNotice('bg', 'bg')).toBeNull();
    expect(storefrontNotice(null, 'jp')).toBeNull();
    expect(storefrontNotice('bg', null)).toBeNull();
  });
});

describe('songOfItem', () => {
  it('takes the catalog id, then the plain id, and needs a title', () => {
    expect(songOfItem({ id: 'i.abc', title: ' 夜に駆ける ', artistName: 'YOASOBI', playbackDuration: 261000.4, playParams: { catalogId: '1490256995' } }, 'BG')).toEqual({
      songId: '1490256995',
      title: '夜に駆ける',
      artist: 'YOASOBI',
      durationMs: 261000,
      accountStorefront: 'bg',
    });
    expect(songOfItem({ id: '1490256995', title: 'x' }, null)?.songId).toBe('1490256995');
    expect(songOfItem({ id: 'i.abc', title: 'x' }, null)).toBeNull();
    expect(songOfItem({ id: '1', title: '  ' }, null)).toBeNull();
    expect(songOfItem(null, null)).toBeNull();
  });
});

describe('lyricsOfResponse', () => {
  const body = (attributes: Record<string, unknown>) => ({ data: [{ id: '1490256995', attributes }] });
  const base = 'https://amp-api.music.apple.com/v1/catalog/bg/songs/1490256995';

  it('tells the three answers apart and keeps the song id', () => {
    expect(lyricsOfResponse(`${base}/syllable-lyrics?l[lyrics]=en-gb&extend=ttmlLocalizations`, body({ ttmlLocalizations: '<tt a/>', ttml: '<tt b/>' }))).toEqual({
      songId: '1490256995',
      lyrics: 'syllable-localized',
      ttml: '<tt a/>',
    });
    expect(lyricsOfResponse(`${base}/syllable-lyrics`, body({ ttml: '<tt/>' }))?.lyrics).toBe('syllable');
    expect(lyricsOfResponse(`${base}/lyrics`, body({ ttml: '<tt/>' }))?.lyrics).toBe('lines');
  });

  it('works from a path alone (the page side asking itself)', () => {
    expect(lyricsOfResponse('/v1/catalog/bg/songs/42/lyrics', body({ ttml: '<tt/>' }))?.songId).toBe('42');
  });

  it('ignores other requests, other hosts, errors and empty answers', () => {
    expect(lyricsOfResponse(`${base}/syncedLyrics`, body({ ttml: '<tt/>' }))).toBeNull();
    expect(lyricsOfResponse(`${base}`, body({ ttml: '<tt/>' }))).toBeNull();
    expect(lyricsOfResponse('https://evil.example/v1/catalog/bg/songs/1/lyrics', body({ ttml: '<tt/>' }))).toBeNull();
    expect(lyricsOfResponse(`${base}/lyrics`, { errors: [{ status: '400' }] })).toBeNull();
    expect(lyricsOfResponse(`${base}/lyrics`, body({ ttml: '' }))).toBeNull();
    expect(lyricsOfResponse(`${base}/lyrics`, body({ ttml: 42 }))).toBeNull();
    expect(lyricsOfResponse(`${base}/lyrics`, null)).toBeNull();
    expect(lyricsOfResponse('not a url at all', {})).toBeNull();
  });
});
