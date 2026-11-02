import { describe, expect, it } from 'vitest';

import { BRIDGE, describeTitle, imageOnly, pickEnglish, pickJapanese, readFromPage, readToPage, videoIdOf, type NetflixTrack } from '../bridge';

const track = (language: string, extra: Partial<NetflixTrack> = {}): NetflixTrack => ({ language, cc: false, forced: false, image: false, ...extra });

describe('Netflix bridge (docs/pc-reader.md 4.1.1)', () => {
  const page = { bridge: BRIDGE, from: 'page', videoId: '81651201' };

  it('accepts the page side messages of the right shape', () => {
    expect(readFromPage({ ...page, kind: 'tracks', tracks: [track('ja', { cc: true })] })).not.toBeNull();
    expect(readFromPage({ ...page, kind: 'timedtext', track: track('ja'), text: '<tt/>' })).not.toBeNull();
    expect(readFromPage({ ...page, kind: 'title', title: 'A show', episodeTitle: 'One', season: 1, episode: 13 })).not.toBeNull();
    expect(readFromPage({ ...page, kind: 'title', title: 'A film', episodeTitle: '', season: null, episode: null })).not.toBeNull();
  });

  it('refuses other scripts, wrong ids and wrong shapes', () => {
    expect(readFromPage({ ...page, bridge: 'onigi-reader:youtube', kind: 'tracks', tracks: [] })).toBeNull();
    expect(readFromPage({ ...page, from: 'content', kind: 'tracks', tracks: [] })).toBeNull();
    expect(readFromPage({ ...page, videoId: 'abc', kind: 'tracks', tracks: [] })).toBeNull();
    expect(readFromPage({ ...page, kind: 'tracks', tracks: [{ language: 'ja' }] })).toBeNull();
    expect(readFromPage({ ...page, kind: 'timedtext', track: track('<script>'), text: '' })).toBeNull();
    expect(readFromPage({ ...page, kind: 'title', title: 'x', episodeTitle: '', season: -1, episode: null })).toBeNull();
    expect(readFromPage(null)).toBeNull();
  });

  it('reads the content script messages, with a seek only to a real time', () => {
    const content = { bridge: BRIDGE, from: 'content', videoId: '1' };
    expect(readToPage({ ...content, kind: 'japanese' })).not.toBeNull();
    expect(readToPage({ ...content, kind: 'seek', ms: 60000 })).not.toBeNull();
    expect(readToPage({ ...content, kind: 'seek', ms: -1 })).toBeNull();
    expect(readToPage({ ...content, kind: 'seek', ms: Number.NaN })).toBeNull();
    expect(readToPage({ ...content, kind: 'restore' })).toBeNull();
  });

  it('takes the id from a watch URL only', () => {
    expect(videoIdOf('https://www.netflix.com/watch/81651201?trackId=254743534')).toBe('81651201');
    expect(videoIdOf('https://www.netflix.com/browse')).toBeNull();
    expect(videoIdOf('https://www.netflix.com/title/81564905')).toBeNull();
    expect(videoIdOf('not a url')).toBeNull();
  });
});

describe('choosing tracks', () => {
  it('reads Japanese text, plain subtitles before captions, never forced or image tracks', () => {
    expect(pickJapanese([track('en'), track('ja', { cc: true })])).toEqual(track('ja', { cc: true }));
    expect(pickJapanese([track('ja', { cc: true }), track('ja')])).toEqual(track('ja'));
    expect(pickJapanese([track('ja', { forced: true }), track('ja', { image: true })])).toBeNull();
  });

  it('says when the Japanese is only pictures', () => {
    expect(imageOnly([track('en'), track('ja', { image: true })])).toBe(true);
    expect(imageOnly([track('ja', { image: true }), track('ja', { cc: true })])).toBe(false);
    expect(imageOnly([track('en')])).toBe(false);
  });

  it('never takes the forced English track (signs only) for the English line', () => {
    expect(pickEnglish([track('en', { forced: true }), track('en', { cc: true }), track('en')])).toEqual(track('en'));
    expect(pickEnglish([track('en', { forced: true }), track('en', { cc: true })])).toEqual(track('en', { cc: true }));
    expect(pickEnglish([track('en', { forced: true })])).toBeNull();
  });
});

describe('describeTitle', () => {
  it('names an episode within its show, and a film by itself', () => {
    expect(describeTitle({ title: 'My Show', episodeTitle: 'The Start', season: 1, episode: 13 })).toEqual({
      title: 'My Show · S1 E13 The Start',
      show: 'My Show',
    });
    expect(describeTitle({ title: 'A Film', episodeTitle: '', season: null, episode: null })).toEqual({ title: 'A Film', show: 'A Film' });
  });
});
