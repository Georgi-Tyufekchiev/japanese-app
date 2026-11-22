import { navCall } from '../navTargets';

describe('navCall', () => {
  it('does nothing when the page is showing', () => {
    expect(navCall('/words/lists', '/words/lists')).toEqual({ method: 'none' });
  });

  it('goes back to the page when the learner is in the same tab stack', () => {
    expect(navCall('/words/lists', '/words/my-words')).toEqual({ method: 'dismissTo' });
    expect(navCall('/words/lists', '/words')).toEqual({ method: 'dismissTo' });
  });

  it('pushes with the anchor from another tab', () => {
    for (const from of ['/', '/kanji', '/lessons/3', '/review']) {
      expect(navCall('/words/lists', from)).toEqual({ method: 'push', options: { withAnchor: true } });
    }
  });

  it('pushes pages outside the tabs plainly', () => {
    expect(navCall('/settings', '/words')).toEqual({ method: 'push' });
    expect(navCall('/wordsmith', '/words')).toEqual({ method: 'push' });
  });
});
