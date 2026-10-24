import { feedbackPhrase, greeting, reviewHeadline, sessionStamp } from '../encouragement';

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
