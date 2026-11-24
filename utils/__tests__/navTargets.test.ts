import { navCall, stackHolds, stackTab } from '../navTargets';

describe('navCall', () => {
  it('does nothing when the page is showing', () => {
    expect(navCall('/words/lists', '/words/lists', true)).toEqual({ method: 'none' });
  });

  it('goes back to the page when the same tab stack holds it', () => {
    expect(navCall('/words/lists', '/words/my-words', true)).toEqual({ method: 'dismissTo' });
  });

  it('pushes in the same tab stack when the stack does not hold the page, keeping the page under it', () => {
    // dismissTo would replace Words with Lists: the Words tab would have nothing to go back to.
    expect(navCall('/words/lists', '/words', false)).toEqual({ method: 'push' });
  });

  it('pushes with the anchor from another tab', () => {
    for (const from of ['/', '/kanji', '/lessons/3', '/review']) {
      expect(navCall('/words/lists', from, false)).toEqual({ method: 'push', options: { withAnchor: true } });
    }
  });

  it('pushes pages outside the tabs plainly', () => {
    expect(navCall('/settings', '/words', false)).toEqual({ method: 'push' });
    expect(navCall('/wordsmith', '/words', false)).toEqual({ method: 'push' });
  });
});

describe('stackHolds', () => {
  it("finds a page among a tab stack's route names", () => {
    expect(stackHolds('/words/lists', ['index', 'lists/index', 'lists/[id]'])).toBe(true);
    expect(stackHolds('/words/lists', ['index', 'my-words'])).toBe(false);
    expect(stackHolds('/words/my-words', ['index', 'my-words'])).toBe(true);
    expect(stackHolds('/words', ['lists/index'])).toBe(false);
    expect(stackHolds('/settings', ['index'])).toBe(false);
  });

  it('names the tab a stack lives in', () => {
    expect(stackTab('/words/lists')).toBe('words');
    expect(stackTab('/settings')).toBeNull();
  });
});
