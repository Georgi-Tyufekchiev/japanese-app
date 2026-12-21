import { formatTrial, judgeTrial } from '../videoTrial';

describe('judgeTrial', () => {
  it('plays when the time moved after the seek to 30 s', () => {
    const r = judgeTrial({ strategy: 'embed-top', samples: [29900, 31000, 34000, 36100], error: null, ready: true });
    expect(r.ok).toBe(true);
    expect(formatTrial(r)).toBe('embed-top: plays ✓ (time moved 30→36 s)');
  });

  it('playing wins over an error that came late', () => {
    const r = judgeTrial({ strategy: 'html-local', samples: [30000, 35000], error: { code: -2, text: 'no ready' }, ready: true });
    expect(r.ok).toBe(true);
  });

  it('names the error code and its text', () => {
    expect(formatTrial(judgeTrial({ strategy: 'html-youtube', samples: [], error: { code: 153 }, ready: false }))).toBe('html-youtube: error 153');
    const withText = judgeTrial({ strategy: 'watch-mobile', samples: [], error: { code: -1, text: 'Video unavailable' }, ready: false });
    expect(withText.ok).toBe(false);
    expect(formatTrial(withText)).toBe('watch-mobile: error -1 (Video unavailable)');
  });

  it('says when nothing came, or the time stood still', () => {
    expect(judgeTrial({ strategy: 'nocookie', samples: [], error: null, ready: false }).summary).toBe('no ready');
    expect(judgeTrial({ strategy: 'nocookie', samples: [], error: null, ready: true }).summary).toBe('ready, time did not move');
    expect(judgeTrial({ strategy: 'nocookie', samples: [30000, 30000, 30500], error: null, ready: true }).ok).toBe(false);
  });

  it('counts the move from the first sample when the seek never landed', () => {
    const r = judgeTrial({ strategy: 'html-app', samples: [1000, 4000], error: null, ready: true });
    expect(r.summary).toBe('plays ✓ (time moved 1→4 s)');
  });
});
