// The text reader's start (TextPage.tsx): alone in the middle before anything was read, then the file button and the
// recent texts beside the editor. Static markup; no DOM here.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({
  browser: { runtime: {}, storage: { local: {}, onChanged: { addListener: () => {}, removeListener: () => {} } } },
}));

import type { RecentText } from '../recent';
import { TextStart } from '../TextPage';

const markup = (recent: RecentText[], error: string | null = null) =>
  renderToStaticMarkup(
    createElement(TextStart, { recent, error, onError: () => {}, onBook: () => {}, onOpen: () => {}, onRemove: () => {} }),
  );

describe('the text reader’s start', () => {
  it('stands alone with the file button and texts to try when nothing was read', () => {
    const html = markup([]);
    expect(html).toContain('tx-solo');
    expect(html).toContain('tx-try');
    expect(html).not.toContain('<aside');
    expect(html.match(/Open a .txt or .epub/g)).toHaveLength(1);
  });

  it('puts the file button and the recent texts, each removable, beside the editor', () => {
    const title = '長い題'.repeat(30);
    const html = markup([{ id: 't1', title, text: '日本語', at: 0, counts: { words: 4, known: 2, learning: 1 } }]);
    expect(html).toContain('class="columns"');
    expect(html.indexOf('<aside')).toBeLessThan(html.indexOf('Open a .txt or .epub'));
    expect(html).toContain('50% known · 75% with learning');
    expect(html).toContain(`aria-label="Remove ${title}"`);
    expect(html).not.toContain('tx-try');
  });

  it('says why a file was not read', () => {
    expect(markup([], 'There is no Japanese in this text.')).toContain('role="alert"');
  });
});
