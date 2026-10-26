import { feedbackPhrase, greeting, reviewHeadline, sessionStamp, tamaNote } from '../encouragement';

describe('feedbackPhrase', () => {
  it('cycles through pass and miss phrases', () => {
    expect(feedbackPhrase(true, 0).ja).toBe('いいね！');
    expect(feedbackPhrase(true, 1).ja).toBe('すごい！');
    expect(feedbackPhrase(true, 5)).toEqual(feedbackPhrase(true, 0));
    expect(feedbackPhrase(false, 0).ja).toBe('ドンマイ');
  });

  it('accepts negative counts', () => {
    expect(feedbackPhrase(false, -1).ja.length).toBeGreaterThan(0);
  });
});

describe('greeting', () => {
  it('follows the time of day', () => {
    expect(greeting(7).ja).toBe('おはよう');
    expect(greeting(14).ja).toBe('こんにちは');
    expect(greeting(21).ja).toBe('こんばんは');
    expect(greeting(2).ja).toBe('こんばんは');
  });
});

describe('sessionStamp', () => {
  it('praises 80% or better and encourages otherwise', () => {
    expect(sessionStamp(8, 10)?.ja).toBe('よくできました');
    expect(sessionStamp(7, 10)?.ja).toBe('がんばりました');
    expect(sessionStamp(0, 0)).toBeNull();
  });
});

describe('reviewHeadline', () => {
  it('invites a first kanji, cheers a finished day, and encourages otherwise', () => {
    expect(reviewHeadline(0, 0).ja).toBe('はじめよう');
    expect(reviewHeadline(0, 12).ja).toBe('今日はばっちり！');
    expect(reviewHeadline(8, 12).ja).toBe('今日も一歩ずつ');
  });
});

describe('tamaNote', () => {
  it('stays the same all day and fits what Tama is up to', () => {
    expect(tamaNote('home', '2026-10-26')).toEqual(tamaNote('home', '2026-10-26'));
    expect(tamaNote('away', '2026-10-26').ja).toContain('ω');
    const week = ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30'].map((d) => tamaNote('home', d).en);
    expect(new Set(week).size).toBeGreaterThan(1);
  });
});
