// What Words and Kanji show in place of their lists: static markup, no DOM.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { KanjiState } from '../kanji/KanjiState';
import { WordsState } from '../words/WordsState';

const none = { loading: false, error: null, filtered: false, onRetry: () => undefined, onClear: () => undefined };
const words = (over: object) => renderToStaticMarkup(createElement(WordsState, { ...none, scope: 'mine', ...over }));
const kanji = (over: object) => renderToStaticMarkup(createElement(KanjiState, { ...none, ...over }));

describe.each([
  ['Words', words, 'No words match'],
  ['Kanji', kanji, 'No kanji match.'],
] as const)('%s with no rows', (_, draw, nothing) => {
  it('says a failed load failed, with Retry, and never that there is nothing', () => {
    const html = draw({ loading: true, error: 'No room.' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('No room.');
    expect(html).toContain('Retry');
    expect(html).not.toContain(nothing);
  });

  it('offers to clear the filters that hide everything', () => {
    const html = draw({ filtered: true });
    expect(html).toContain(nothing);
    expect(html).toContain('Clear filters');
  });

  it('offers nothing to clear when no filter is on', () => {
    expect(draw({})).not.toContain('Clear filters');
    expect(draw({ loading: true })).toContain('role="status"');
  });
});
