import { describe, expect, it } from 'vitest';

import { BRIDGE, pickEnglish, pickJapanese, readFromPage, readToPage, videoIdOf } from '../bridge';

const page = { bridge: BRIDGE, from: 'page', videoId: 'SmxSCZzV7j0' };

describe('readFromPage (pc-reader.md 10.3)', () => {
  it('accepts the two messages of the right shape', () => {
    expect(readFromPage({ ...page, kind: 'tracks', tracks: [{ languageCode: 'ja', asr: false, name: '日本語' }] })).not.toBeNull();
    expect(readFromPage({ ...page, kind: 'timedtext', languageCode: 'ja', asr: true, text: '{}' })).not.toBeNull();
  });

  it('ignores other window messages and fakes of the wrong shape', () => {
    expect(readFromPage(null)).toBeNull();
    expect(readFromPage('hello')).toBeNull();
    expect(readFromPage({ ...page, bridge: 'other', kind: 'tracks', tracks: [] })).toBeNull();
    expect(readFromPage({ ...page, from: 'content', kind: 'tracks', tracks: [] })).toBeNull();
    expect(readFromPage({ ...page, videoId: '../../x', kind: 'tracks', tracks: [] })).toBeNull();
    expect(readFromPage({ ...page, kind: 'tracks', tracks: [{ languageCode: '<img>', asr: false, name: '' }] })).toBeNull();
    expect(readFromPage({ ...page, kind: 'timedtext', languageCode: 'ja', asr: 'yes', text: '' })).toBeNull();
    expect(readFromPage({ ...page, kind: 'timedtext', languageCode: 'ja', asr: false, text: 'x'.repeat(6 * 1024 * 1024) })).toBeNull();
    expect(readFromPage({ ...page, kind: 'sql', query: 'DELETE FROM srs_cards' })).toBeNull();
  });

  it('reads commands for the page side only from the content script', () => {
    expect(readToPage({ bridge: BRIDGE, from: 'content', kind: 'japanese', videoId: 'x' })).not.toBeNull();
    expect(readToPage({ bridge: BRIDGE, from: 'page', kind: 'japanese', videoId: 'x' })).toBeNull();
    expect(readToPage({ bridge: BRIDGE, from: 'content', kind: 'eval', videoId: 'x' })).toBeNull();
  });
});

describe('videoIdOf', () => {
  it('reads the watch page id and nothing else', () => {
    expect(videoIdOf('https://www.youtube.com/watch?v=SmxSCZzV7j0&t=10s')).toBe('SmxSCZzV7j0');
    expect(videoIdOf('https://www.youtube.com/')).toBeNull();
    expect(videoIdOf('https://www.youtube.com/results?search_query=a')).toBeNull();
    expect(videoIdOf('not a url')).toBeNull();
  });
});

describe('pickJapanese', () => {
  const t = (languageCode: string, asr = false) => ({ languageCode, asr, name: '' });
  it('prefers Japanese made by people, then auto-generated, else none', () => {
    expect(pickJapanese([t('en'), t('ja', true), t('ja')])).toEqual(t('ja'));
    expect(pickJapanese([t('en'), t('ja', true)])).toEqual(t('ja', true));
    expect(pickJapanese([t('en'), t('ko')])).toBeNull();
  });
});

describe('pickEnglish', () => {
  const t = (languageCode: string, asr = false) => ({ languageCode, asr, name: '' });
  it('takes English made by people only, en before its regional tracks', () => {
    expect(pickEnglish([t('ja'), t('en-GB'), t('en')])).toEqual(t('en'));
    expect(pickEnglish([t('ja'), t('en-US')])).toEqual(t('en-US'));
    expect(pickEnglish([t('ja'), t('en', true)])).toBeNull();
  });
});
