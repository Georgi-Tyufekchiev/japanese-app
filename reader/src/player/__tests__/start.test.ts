// The local video page before a video plays (PlayerPage.tsx): one filled choice, and the folders opened before beside
// it. Static markup; no DOM here.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({
  browser: { runtime: {}, storage: { local: {}, onChanged: { addListener: () => {}, removeListener: () => {} } } },
}));

import { PlayerStart } from '../PlayerPage';

const markup = (recents: Parameters<typeof PlayerStart>[0]['recents']) =>
  renderToStaticMarkup(
    createElement(PlayerStart, { dragging: false, notice: null, recents, onVideo: () => {}, onFolder: () => {}, onRecent: () => {} }),
  );

describe('the local video start', () => {
  it('has one filled button, the video first, and no second column without folders', () => {
    const html = markup([]);
    expect(html.match(/pl-button primary/g)).toHaveLength(1);
    expect(html).not.toContain('pl-recents');
    expect(html).not.toContain(' columns ');
  });

  it('lists the folders opened before beside it', () => {
    const html = markup([{ id: 'f', name: 'A show', last: 'Episode 2' } as unknown as Parameters<typeof PlayerStart>[0]['recents'][number]]);
    expect(html).toContain('columns pl-start-columns');
    expect(html).toContain('A show');
    expect(html).toContain('Episode 2');
  });
});
