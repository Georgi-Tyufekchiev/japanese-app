import { browser } from 'wxt/browser';

import { normalizePairingSecret } from '@/utils/link';

import { linkUrl, runLinkConnection, type LinkDeps, type LinkOutcome, type LinkSocket } from './client';

/**
 * The link's settings and status in `chrome.storage.local` (never `storage.sync`, and never in user.db: the secret
 * stays out of backups, pc-reader.md 10.5), and the connect loop the offscreen document runs: every 15 s while the
 * database worker is up; the background script checks once a minute otherwise (`probeLink`).
 */

export const LINK_KEY = 'link';
export const LINK_STATUS_KEY = 'linkStatus';
const RETRY_MS = 15_000;

export interface LinkSettings {
  enabled: boolean;
  /** The phone's address as typed ("192.168.1.23"). */
  address: string;
  secret: string;
}

export interface LinkStatus {
  state: 'off' | 'searching' | 'connected' | 'error';
  message: string | null;
  lastSyncAt: string | null;
  /** The address and secret KanjiApp refused (`targetKey`): not tried again, by the loop or the probe, until they change. */
  rejectedFor: string | null;
}

export async function readLinkSettings(): Promise<LinkSettings> {
  const raw = ((await browser.storage.local.get(LINK_KEY))[LINK_KEY] ?? {}) as Partial<LinkSettings>;
  return {
    enabled: raw.enabled === true,
    address: typeof raw.address === 'string' ? raw.address : '',
    secret: typeof raw.secret === 'string' ? raw.secret : '',
  };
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
    rejectedFor: raw.rejectedFor ?? null,
  };
}

async function setStatus(changes: Partial<LinkStatus>): Promise<void> {
  await browser.storage.local.set({ [LINK_STATUS_KEY]: { ...(await readLinkStatus()), ...changes } });
}

// ---------------------------------------------------------------------------
// Through the background script: an offscreen document can use only chrome.runtime, not chrome.storage
// ---------------------------------------------------------------------------

export const LINK_MESSAGE = 'kanjiapp-link';

type LinkRequest = { type: typeof LINK_MESSAGE; op: 'target' } | { type: typeof LINK_MESSAGE; op: 'status'; changes: Partial<LinkStatus> };

/**
 * The background script's answer to the offscreen document. Only that document may ask: the settings hold the
 * pairing secret, and a content script runs inside a website.
 */
export function answerLinkRequest(message: unknown, sender: { id?: string; tab?: unknown; url?: string }): Promise<unknown> | undefined {
  const request = message as Partial<LinkRequest> | null;
  if (request?.type !== LINK_MESSAGE) return undefined;
  if (sender.id !== browser.runtime.id || sender.tab || !sender.url?.endsWith('/offscreen.html')) return Promise.resolve(null);
  if (request.op === 'target') return currentTarget().then(async (target) => ({ target, enabled: (await readLinkSettings()).enabled }));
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
  target: () =>
    browser.runtime.sendMessage({ type: LINK_MESSAGE, op: 'target' }) as Promise<{
      target: { url: string; secret: string; key: string } | null;
      enabled: boolean;
    } | null>,
  setStatus: (changes: Partial<LinkStatus>) => browser.runtime.sendMessage({ type: LINK_MESSAGE, op: 'status', changes }).then(() => undefined),
};

/** The URL and secret to use, or null when the link is off or not set up. */
export function linkTarget(settings: LinkSettings): { url: string; secret: string } | null {
  const url = linkUrl(settings.address);
  const secret = normalizePairingSecret(settings.secret);
  return settings.enabled && url && secret ? { url, secret } : null;
}

const targetKey = (target: { url: string; secret: string }) => `${target.url} ${target.secret}`;

/** The target to try now: null when off, or when KanjiApp refused these very settings (the phone counts each try). */
async function currentTarget(): Promise<{ url: string; secret: string; key: string } | null> {
  const target = linkTarget(await readLinkSettings());
  if (!target) return null;
  const key = targetKey(target);
  return (await readLinkStatus()).rejectedFor === key ? null : { ...target, key };
}

let running = false;

/** Whether a connection is open or being tried (the offscreen document stays while it is). */
export const linkBusy = () => running;

async function attempt(deps: Omit<LinkDeps, 'connect'>): Promise<void> {
  if (running) return;
  const answer = await remote.target();
  const target = answer?.target ?? null;
  if (!target) {
    // Off, or refused with these settings (the status already says so).
    if (!answer?.enabled) await remote.setStatus({ state: 'off', message: null });
    return;
  }
  running = true;
  const report = (outcome: LinkOutcome) => {
    if (outcome.kind === 'synced') void remote.setStatus({ state: 'connected', message: outcome.note, lastSyncAt: outcome.at });
  };
  try {
    const outcome = await runLinkConnection(target.url, target.secret, { ...deps, connect: (url) => new WebSocket(url) as unknown as LinkSocket }, report);
    if (outcome.kind === 'rejected' || outcome.kind === 'refused') {
      await remote.setStatus({ state: 'error', message: outcome.message, rejectedFor: outcome.kind === 'rejected' ? target.key : null });
    } else if (outcome.kind === 'failed') {
      await remote.setStatus({ state: 'searching', message: outcome.message });
    } else {
      await remote.setStatus({ state: 'searching', message: outcome.kind === 'synced' ? outcome.note : null });
    }
  } finally {
    running = false;
  }
}

/** Starts the loop (in the offscreen document); a change of settings (forwarded by the background) tries at once. */
export function startLinkLoop(deps: Omit<LinkDeps, 'connect'>): void {
  const tryNow = () => void attempt(deps).catch(() => undefined);
  tryNow();
  setInterval(tryNow, RETRY_MS);
  browser.runtime.onMessage.addListener((message: unknown) => {
    const request = message as { type?: unknown; op?: unknown } | null;
    if (request?.type === LINK_MESSAGE && request.op === 'changed') tryNow();
    return undefined;
  });
}

/**
 * For the background script, once a minute while no offscreen document runs: whether the phone answers at all
 * (a WebSocket that opens). Only then is the database started, and the offscreen document does the real link.
 */
export async function probeLink(): Promise<boolean> {
  const target = await currentTarget();
  if (!target) return false;
  return new Promise((resolve) => {
    const socket = new WebSocket(target.url);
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
