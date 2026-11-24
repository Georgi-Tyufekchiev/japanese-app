import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import { changesData, DATA_CHANGED_MESSAGE, isDataChanged } from '../../db/protocol';
import { dataChangeWatcher } from '../dataChanges';

describe('data changed outside Study (a link sync, the overlay)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('takes the message only from the offscreen document', () => {
    const offscreen = { id: 'ext', url: 'chrome-extension://ext/offscreen.html' };
    const message = { type: DATA_CHANGED_MESSAGE };
    expect(isDataChanged(message, offscreen, 'ext')).toBe(true);
    expect(isDataChanged(message, { ...offscreen, tab: { id: 3 } }, 'ext')).toBe(false);
    expect(isDataChanged(message, { id: 'other', url: offscreen.url }, 'ext')).toBe(false);
    expect(isDataChanged(message, { id: 'ext', url: 'chrome-extension://ext/study.html' }, 'ext')).toBe(false);
    expect(isDataChanged({ type: 'other' }, offscreen, 'ext')).toBe(false);
  });

  it('announces the overlay calls that write, not the ones that read', () => {
    expect(['setKnown', 'setKnownMany', 'save', 'saveLine', 'deleteLine', 'saveClip'].every((c) => changesData(c as never))).toBe(true);
    expect(['breakdown', 'knowledge', 'places', 'minedKeys', 'getClip'].some((c) => changesData(c as never))).toBe(false);
  });

  it('loads a page on screen once the writes settle', () => {
    const changed = vi.fn();
    const watcher = dataChangeWatcher({ visible: () => true, changed, settleMs: 1000 });
    watcher.changedElsewhere();
    vi.advanceTimersByTime(500);
    watcher.changedElsewhere();
    vi.advanceTimersByTime(999);
    expect(changed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('notes a change while the tab is hidden and loads once when it is shown', () => {
    const changed = vi.fn();
    let visible = false;
    const watcher = dataChangeWatcher({ visible: () => visible, changed });
    watcher.changedElsewhere();
    watcher.changedElsewhere();
    vi.runAllTimers();
    expect(changed).not.toHaveBeenCalled();
    visible = true;
    watcher.shown();
    watcher.shown();
    expect(changed).toHaveBeenCalledTimes(1);
  });
});
