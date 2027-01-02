// The frame's shared parts (docs/pc-next/README.md D1): the header every page has, the states, the layers that keep
// keys from the page, and where focus goes. The pure parts, and static markup (no DOM here).
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { headingMayTakeFocus, PageHeader } from '../../ui/PageHeader';
import { Failed, FilteredEmpty, Loading } from '../../ui/States';
import { choiceForKey } from '../../ui/theme';
import { isSearchKey, keptFromPage } from '../CommandPaletteKeys';
import { giveBackFocus } from '../opener';
import { RAIL } from '../sections';

const element = (tagName: string, inRail = false) => ({ tagName, closest: (s: string) => (inRail && s === '.rail' ? {} : null) });

describe('the page header', () => {
  const markup = (props: Parameters<typeof PageHeader>[0]) => renderToStaticMarkup(createElement(PageHeader, props));

  it('has one h1 that can take the focus, then the fact, the actions and a second line', () => {
    const html = markup({ title: 'Grammar', note: '3 lines', actions: 'Back', children: 'tabs' as ReactNode });
    expect(html).toMatch(/<h1 tabindex="-1">Grammar<\/h1><p class="muted view-note">3 lines<\/p><div class="view-actions">Back<\/div>/);
    expect(html).toContain('<div class="view-row">tabs</div>');
  });

  it('leaves out what it was not given', () => {
    const html = markup({ title: 'Data', note: false, actions: null });
    expect(html).not.toMatch(/view-note|view-actions|view-row/);
  });

  it('gives the title the focus only when nothing else has or is about to get it', () => {
    expect(headingMayTakeFocus(null, false)).toBe(true);
    expect(headingMayTakeFocus(element('BODY'), false)).toBe(true);
    expect(headingMayTakeFocus(element('BUTTON', true), false)).toBe(true);
    expect(headingMayTakeFocus(element('TEXTAREA'), false)).toBe(false);
    expect(headingMayTakeFocus(element('BODY'), true)).toBe(false);
  });
});

describe('the states', () => {
  it('announce loading and failure, and offer a way on', () => {
    expect(renderToStaticMarkup(createElement(Loading))).toContain('role="status"');
    const failed = renderToStaticMarkup(createElement(Failed, { message: 'No room.', onRetry: () => undefined }));
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('Retry');
    expect(renderToStaticMarkup(createElement(FilteredEmpty, { onClear: () => undefined }))).toContain('Clear filters');
  });
});

describe('the keys and the layers', () => {
  it('keeps every key from the page under a layer, but not the search’s', () => {
    expect(isSearchKey({ key: 'K', ctrlKey: true })).toBe(true);
    expect(keptFromPage({ key: 'k', ctrlKey: true })).toBe(false);
    for (const key of ['ArrowDown', ' ', '1', 'u', 'Escape']) expect(keptFromPage({ key, ctrlKey: false })).toBe(true);
  });

  it('moves the theme switch with the arrows, round the ends', () => {
    expect(choiceForKey('system', 'ArrowRight')).toBe('light');
    expect(choiceForKey('system', 'ArrowLeft')).toBe('dark');
    expect(choiceForKey('dark', 'ArrowDown')).toBe('system');
    expect(choiceForKey('dark', 'Enter')).toBeNull();
  });

  it('gives the focus back to the opener only while it is still on the page', () => {
    const focus = vi.fn();
    giveBackFocus({ isConnected: true, focus } as unknown as Element);
    giveBackFocus({ isConnected: false, focus } as unknown as Element);
    giveBackFocus(null);
    expect(focus).toHaveBeenCalledTimes(1);
  });
});

describe('the rail', () => {
  it('has Mined lines under Read and watch, after the two pages that open in a tab', () => {
    const read = RAIL.find((group) => group.label === 'Read and watch')!;
    expect(read.items.map((item) => item.id)).toEqual(['breakdown', 'player', 'text', 'mined']);
    expect(RAIL.flatMap((group) => group.items).map((item) => item.id).at(-1)).toBe('settings');
  });
});
