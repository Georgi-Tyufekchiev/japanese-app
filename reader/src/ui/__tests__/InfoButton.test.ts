// The "?" (ui/InfoButton.tsx). The reader's tests run in Node with no DOM and no testing library, so what is checked is
// what needs none: the closed markup (names, aria wiring) and the store that makes one popover open at a time. Esc, the
// click outside and the focus return are DOM events, left to the learner's own Chrome.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';

import { InfoButton, setInfoOpen, useOpenInfo } from '../InfoButton';

const markup = () => renderToStaticMarkup(createElement(InfoButton, { label: 'Backup folder', children: 'Copies go to the folder you chose.' }));

beforeEach(() => useOpenInfo.setState({ open: null }));

describe('the closed button', () => {
  it('is a quiet small button named for what it explains, collapsed', () => {
    const html = markup();
    expect(html).toContain('type="button"');
    expect(html).toContain('class="button small quiet info-button"');
    expect(html).toContain('aria-label="About Backup folder"');
    expect(html).toContain('aria-expanded="false"');
  });

  it('points aria-controls at the popover, which holds the content', () => {
    const html = markup();
    const id = /aria-controls="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`id="${id}"`);
    expect(html).toContain('Copies go to the folder you chose.');
    expect(html).not.toContain('info-popover open');
  });
});

describe('one open at a time', () => {
  it('opens one, and opening a second closes the first', () => {
    setInfoOpen('a', true);
    expect(useOpenInfo.getState().open).toBe('a');
    setInfoOpen('b', true);
    expect(useOpenInfo.getState().open).toBe('b');
  });

  it('closes only the one that is open', () => {
    setInfoOpen('a', true);
    setInfoOpen('b', false);
    expect(useOpenInfo.getState().open).toBe('a');
    setInfoOpen('a', false);
    expect(useOpenInfo.getState().open).toBeNull();
  });
});
