import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { browser } from 'wxt/browser';

import { ANY_PAGE_ORIGINS, INJECT_MESSAGE, NO_STATUS, PAGE_MESSAGE, type PageCommand, type PageStatus } from './messages';

/**
 * The toolbar popup's "this page" part (docs/pc-sources.md V6): turn Shift + hover on every page on or off (an optional
 * permission, asked for here and removable), and underline the page you are on with the comprehension % it gives. The
 * underline works on the current tab alone, through the click on the toolbar button, even with the permission off.
 */

const BUTTON: CSSProperties = {
  font: 'inherit',
  padding: '8px 12px',
  borderRadius: 8,
  border: '1px solid currentColor',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
};
const NOTE: CSSProperties = { margin: 0, fontSize: 12, opacity: 0.75, lineHeight: 1.4 };

/** The tab the learner is on. */
async function activeTab(): Promise<number | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

const send = (tabId: number, command: PageCommand): Promise<PageStatus> =>
  browser.tabs.sendMessage(tabId, { type: PAGE_MESSAGE, command }, { frameId: 0 }) as Promise<PageStatus>;

/** Asks the page's script, loading it first when it is not there yet. */
async function ask(tabId: number, command: PageCommand): Promise<PageStatus | null> {
  try {
    return await send(tabId, command);
  } catch {
    if (command === 'status' || command === 'clear') return NO_STATUS;
  }
  const loaded = (await browser.runtime.sendMessage({ type: INJECT_MESSAGE, tabId }).catch(() => false)) as boolean;
  if (!loaded) return null;
  try {
    return await send(tabId, command);
  } catch {
    return null;
  }
}

export const percent = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function AnyPageSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [status, setStatus] = useState<PageStatus>(NO_STATUS);
  const [blocked, setBlocked] = useState(false);
  const tab = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  const poll = (tabId: number) => {
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      void ask(tabId, 'status').then((next) => {
        if (!next) return;
        setStatus(next);
        if (next.state !== 'reading') clearInterval(timer.current);
      });
    }, 400);
  };

  useEffect(() => {
    void browser.permissions.contains({ origins: ANY_PAGE_ORIGINS }).then(setEnabled, () => setEnabled(false));
    void activeTab().then(async (id) => {
      tab.current = id;
      if (id === null) return;
      const current = await ask(id, 'status');
      if (current) {
        setStatus(current);
        if (current.state === 'reading') poll(id);
      }
    });
    return () => clearInterval(timer.current);
  }, []);

  const toggle = async () => {
    try {
      const on = enabled
        ? !(await browser.permissions.remove({ origins: ANY_PAGE_ORIGINS }))
        : await browser.permissions.request({ origins: ANY_PAGE_ORIGINS });
      setEnabled(on);
    } catch {
      // Chrome refused the request (it needs the click that made it).
    }
  };

  const underline = async () => {
    const id = tab.current ?? (await activeTab());
    if (id === null) return;
    tab.current = id;
    setBlocked(false);
    const next = await ask(id, 'underline');
    if (!next) return setBlocked(true);
    setStatus(next);
    poll(id);
  };

  const clear = async () => {
    if (tab.current !== null) await ask(tab.current, 'clear');
    setStatus(NO_STATUS);
  };

  const reading = status.state === 'reading';
  return (
    <div style={{ display: 'grid', gap: 8, borderTop: '1px solid rgba(128,128,128,0.35)', paddingTop: 10 }}>
      {status.state === 'done' ? (
        <>
          <p style={{ margin: 0, fontWeight: 600 }} lang="en">
            {status.words === 0
              ? 'No Japanese words found here'
              : `${percent(status.known, status.words)}% known · ${percent(status.known + status.learning, status.words)}% with learning`}
          </p>
          {status.words > 0 && (
            <p style={NOTE} lang="en">
              {status.words} different words{status.truncated ? ' in the start of this page' : ''}. Underlined: new (solid), learning
              (dotted).
            </p>
          )}
          <button style={BUTTON} onClick={() => void clear()}>
            Remove underlines
          </button>
        </>
      ) : (
        <button style={BUTTON} disabled={reading} onClick={() => void underline()}>
          {reading ? 'Reading this page…' : 'Underline this page'}
        </button>
      )}
      {status.state === 'error' && (
        <p style={NOTE} lang="en">
          Couldn't read this page: {status.message}
        </p>
      )}
      {blocked && (
        <p style={NOTE} lang="en">
          Chrome doesn't let extensions read this page.
        </p>
      )}
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
        <input type="checkbox" checked={enabled === true} disabled={enabled === null} onChange={() => void toggle()} style={{ marginTop: 3 }} />
        <span>
          Shift + hover on every page
          <span style={{ ...NOTE, display: 'block' }} lang="en">
            {enabled
              ? 'On. Pages already open need a reload.'
              : 'Chrome will ask to let Onigi Reader read all sites. It reads the sentence under the pointer when you hold Shift, and the whole page when you underline it, and sends nothing anywhere.'}
          </span>
        </span>
      </label>
    </div>
  );
}
