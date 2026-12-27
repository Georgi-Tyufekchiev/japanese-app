import { browser } from 'wxt/browser';

import { linkUrl, runLinkConnection, type LinkDeps, type LinkOutcome, type LinkSocket } from './client';

/**
 * The link's settings and status in `chrome.storage.local`, and the connect loop the offscreen document runs: every
 * 15 s while the database worker is up; the background script checks once a minute otherwise (`probeLink`).
 */

export const LINK_KEY = 'link';
export const LINK_STATUS_KEY = 'linkStatus';
const RETRY_MS = 15_000;

export interface LinkSettings {
  enabled: boolean;
  /** The phone's address as typed ("192.168.1.23"). */
  address: string;
}

export interface LinkStatus {
  state: 'off' | 'searching' | 'connected' | 'error';
  message: string | null;
  lastSyncAt: string | null;
}

/** Settings as stored (or as a PC file holds them), checked: anything missing or odd falls back to off and no address. */
export function parseLinkSettings(stored: unknown): LinkSettings {
  const raw = (stored ?? {}) as Partial<LinkSettings>;
  return {
    enabled: raw.enabled === true,
    address: typeof raw.address === 'string' ? raw.address : '',
  };
}

export async function readLinkSettings(): Promise<LinkSettings> {
  return parseLinkSettings((await browser.storage.local.get(LINK_KEY))[LINK_KEY]);
}

export async function writeLinkSettings(settings: LinkSettings): Promise<void> {
  await browser.storage.local.set({ [LINK_KEY]: settings });
}

export async function readLinkStatus(): Promise<LinkStatus> {
  const raw = ((await browser.storage.local.get(LINK_STATUS_KEY))[LINK_STATUS_KEY] ?? {}) as Partial<LinkStatus>;
  return {
    state: raw.state ?? 'off',
    message: raw.message ?? null,
    lastSyncAt: raw.lastSyncAt ?? null,
  };
}

async function setStatus(changes: Partial<LinkStatus>): Promise<void> {
  await browser.storage.local.set({ [LINK_STATUS_KEY]: { ...(await readLinkStatus()), ...changes } });
}

/** The URL to connect to, or null when the link is off or not set up. */
export function linkTarget(settings: LinkSettings): string | null {
  return settings.enabled ? linkUrl(settings.address) : null;
}

// ---------------------------------------------------------------------------
// Through the background script: an offscreen document can use only chrome.runtime, not chrome.storage
// ---------------------------------------------------------------------------

export const LINK_MESSAGE = 'kanjiapp-link';

type LinkRequest = { type: typeof LINK_MESSAGE; op: 'target' } | { type: typeof LINK_MESSAGE; op: 'status'; changes: Partial<LinkStatus> };

/** The background script's answer to the offscreen document (only that document may ask). */
export function answerLinkRequest(message: unknown, sender: { id?: string; tab?: unknown; url?: string }): Promise<unknown> | undefined {
  const request = message as Partial<LinkRequest> | null;
  if (request?.type !== LINK_MESSAGE) return undefined;
  if (sender.id !== browser.runtime.id || sender.tab || !sender.url?.endsWith('/offscreen.html')) return Promise.resolve(null);
  if (request.op === 'target') return readLinkSettings().then(linkTarget);
  if (request.op === 'status' && request.changes) return setStatus(request.changes).then(() => true);
  return Promise.resolve(null);
}

/** Tells a running offscreen document that the settings changed (from the background script). */
export function forwardLinkChanges(): void {
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && LINK_KEY in changes) void browser.runtime.sendMessage({ type: LINK_MESSAGE, op: 'changed' }).catch(() => undefined);
  });
}

const remote = {
  target: () => browser.runtime.sendMessage({ type: LINK_MESSAGE, op: 'target' }) as Promise<string | null>,
  setStatus: (changes: Partial<LinkStatus>) => browser.runtime.sendMessage({ type: LINK_MESSAGE, op: 'status', changes }).then(() => undefined),
};

// ---------------------------------------------------------------------------
// The loop (offscreen document)
// ---------------------------------------------------------------------------

let running = false;
/** The open connection: closed when the link is turned off or the address changes. */
let current: { url: string; controller: AbortController } | null = null;
/** After a sync that failed (not a phone that isn't there): wait longer each time, up to 15 min, so a failure that
 * repeats doesn't make the phone merge and save a safety copy every 15 s. */
let failures = 0;
let nextTryAt = 0;
const BACKOFF_MAX_MS = 15 * 60_000;

/** Whether a connection is open or being tried (the offscreen document stays while it is). */
export const linkBusy = () => running;

async function attempt(deps: Omit<LinkDeps, 'connect'>): Promise<void> {
  if (running || Date.now() < nextTryAt) return;
  const url = await remote.target();
  if (!url) {
    await remote.setStatus({ state: 'off', message: null });
    return;
  }
  running = true;
  const controller = new AbortController();
  current = { url, controller };
  const report = (outcome: LinkOutcome) => {
    if (outcome.kind === 'synced') void remote.setStatus({ state: 'connected', message: outcome.note, lastSyncAt: outcome.at });
  };
  try {
    const outcome = await runLinkConnection(
      url,
      { ...deps, connect: (to) => new WebSocket(to) as unknown as LinkSocket },
      report,
      controller.signal,
    );
    if (outcome.kind === 'failed') {
      failures += 1;
      nextTryAt = Date.now() + Math.min(RETRY_MS * 2 ** failures, BACKOFF_MAX_MS);
    } else if (outcome.kind === 'synced') {
      failures = 0;
      nextTryAt = 0;
    }
    if (outcome.kind === 'refused') await remote.setStatus({ state: 'error', message: outcome.message });
    else if (outcome.kind === 'failed') await remote.setStatus({ state: 'searching', message: outcome.message });
    else await remote.setStatus({ state: 'searching', message: outcome.kind === 'synced' ? outcome.note : null });
  } finally {
    running = false;
    current = null;
  }
}

/** A sync is held by an open review session (hold.ts): say so, or it would look like nothing is happening. */
export function linkWaiting(): void {
  void remote.setStatus({ state: 'connected', message: 'Waiting for the review to end.' });
}

/** The settings changed: close a connection they no longer allow, and try again at once. */
async function settingsChanged(deps: Omit<LinkDeps, 'connect'>): Promise<void> {
  failures = 0;
  nextTryAt = 0;
  if (current && (await remote.target()) !== current.url) current.controller.abort();
  await attempt(deps);
}

/** Starts the loop (in the offscreen document); a change of settings (forwarded by the background) tries at once. */
export function startLinkLoop(deps: Omit<LinkDeps, 'connect'>): void {
  const tryNow = () => void attempt(deps).catch(() => undefined);
  tryNow();
  setInterval(tryNow, RETRY_MS);
  browser.runtime.onMessage.addListener((message: unknown) => {
    const request = message as { type?: unknown; op?: unknown } | null;
    if (request?.type === LINK_MESSAGE && request.op === 'changed') void settingsChanged(deps).catch(() => undefined);
    return undefined;
  });
}

/**
 * For the background script, once a minute while no offscreen document runs: whether the phone answers at all
 * (a WebSocket that opens). Only then is the database started, and the offscreen document does the real link.
 */
export async function probeLink(): Promise<boolean> {
  const url = linkTarget(await readLinkSettings());
  if (!url) return false;
  return new Promise((resolve) => {
    const socket = new WebSocket(url);
    const done = (answered: boolean) => {
      clearTimeout(timer);
      socket.onopen = socket.onerror = null;
      socket.close();
      resolve(answered);
    };
    const timer = setTimeout(() => done(false), 3_000);
    socket.onopen = () => done(true);
    socket.onerror = () => done(false);
  });
}
