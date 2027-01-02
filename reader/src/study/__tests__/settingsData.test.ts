// The section list of Settings and Data (SectionNav.tsx): every section stays on the page, so leaving one keeps what
// was typed in it, and the trail brings the chosen one back. Static markup and the trail; no DOM here.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));

import { Sections, shownSection, type SectionGroup } from '../SectionNav';
import { createTrail } from '../trail';

const field = (name: string) => createElement('input', { name, defaultValue: '' });
const groups: SectionGroup[] = [
  { label: 'Shared', sections: [{ id: 'writing', label: 'Writing', content: field('new-kanji') }] },
  { label: 'This PC', sections: [{ id: 'speech', label: 'Speech', attention: 'Needs a click', content: field('voice') }] },
];
const markup = (current: string | undefined) =>
  renderToStaticMarkup(createElement(Sections, { label: 'Settings sections', groups, current, onChange: () => undefined }));

describe('the section list', () => {
  it('shows the section asked for while it is listed, else the first', () => {
    expect(shownSection(groups, 'speech')).toBe('speech');
    expect(shownSection(groups, 'lists')).toBe('writing');
    expect(shownSection(groups, undefined)).toBe('writing');
  });

  it('keeps every section’s fields on the page and only hides the others, whichever is chosen', () => {
    for (const current of ['writing', 'speech']) {
      const html = markup(current);
      expect(html).toContain('name="new-kanji"');
      expect(html).toContain('name="voice"');
      expect(html.match(/hidden=""/g)).toHaveLength(1);
      expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    }
    expect(markup('writing')).toContain('<div data-section="speech" hidden="">');
  });

  it('names the groups and says which section wants a look', () => {
    const html = markup('writing');
    expect(html).toContain('aria-label="This PC"');
    expect(html).toContain('Needs a click');
  });
});

describe('the chosen section in the trail', () => {
  it('is there again after another page', () => {
    const host = {
      location: { hash: '#/settings' },
      history: { state: null as unknown, pushState: () => {}, replaceState: () => {}, go: () => {} },
    };
    const trail = createTrail(() => host, 1);
    trail.arrive();
    trail.keepPlace('settings', { section: 'ai' });
    trail.goSection('data');
    trail.keepPlace('data', { section: 'folder' });
    trail.goSection('settings');
    expect(trail.placeOf('settings').section).toBe('ai');
    expect(trail.placeOf('data').section).toBe('folder');
  });
});
