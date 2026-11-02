import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

import { normalizePairingSecret } from '@/utils/link';

import { linkUrl } from '../link/client';
import { LINK_STATUS_KEY, readLinkSettings, readLinkStatus, writeLinkSettings, type LinkSettings, type LinkStatus } from '../link/loop';
import { useDataStore } from './dataStore';

const STATE_TEXT: Record<LinkStatus['state'], string> = {
  off: 'Off.',
  searching: 'Looking for KanjiApp… It syncs by itself whenever KanjiApp is open on the phone, on the same Wi-Fi.',
  connected: 'Connected to KanjiApp.',
  error: 'Not linked.',
};

type NetworkPermission = PermissionState | 'unknown';

/**
 * Chrome's Local Network Access: a connection to an address on the home network needs the learner's permission,
 * which only a visible page can ask for; the offscreen document and the background then share it (same origin).
 */
async function localNetworkPermission(): Promise<{ state: NetworkPermission; status: PermissionStatus | null }> {
  for (const name of ['local-network', 'local-network-access']) {
    try {
      const status = await navigator.permissions.query({ name: name as PermissionName });
      return { state: status.state, status };
    } catch {
      // Not this name in this Chrome.
    }
  }
  return { state: 'unknown', status: null };
}

/** Opens a connection from this page, so Chrome asks for the permission here (it can't from the background). */
function askLocalNetwork(url: string): void {
  try {
    const socket = new WebSocket(url);
    const close = () => socket.close();
    socket.onopen = close;
    socket.onerror = () => undefined;
    setTimeout(close, 15_000);
  } catch {
    // A bad address: the form says so.
  }
}

function ago(iso: string | null): string {
  if (!iso) return 'never';
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : new Date(iso).toLocaleDateString();
}

/**
 * Data's link with KanjiApp (docs/pc-reader.md 5.4): the phone's address and pairing secret, typed once from
 * KanjiApp's Settings → Onigi Reader. The offscreen document does the syncing; this only edits and shows it.
 */
export function LinkSection() {
  const changed = useDataStore((s) => s.changed);
  const [settings, setSettings] = useState<LinkSettings | null>(null);
  const [status, setStatus] = useState<LinkStatus | null>(null);
  const [address, setAddress] = useState('');
  const [secret, setSecret] = useState('');
  const [network, setNetwork] = useState<NetworkPermission>('unknown');

  useEffect(() => {
    let status: PermissionStatus | null = null;
    const update = () => status && setNetwork(status.state);
    void localNetworkPermission().then((result) => {
      setNetwork(result.state);
      status = result.status;
      status?.addEventListener('change', update);
    });
    return () => status?.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    void readLinkSettings().then((s) => {
      setSettings(s);
      setAddress(s.address);
      setSecret(s.secret);
    });
    void readLinkStatus().then(setStatus);
    const onChange = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => {
      if (area !== 'local' || !(LINK_STATUS_KEY in changes)) return;
      const next = changes[LINK_STATUS_KEY].newValue as LinkStatus | undefined;
      const before = changes[LINK_STATUS_KEY].oldValue as LinkStatus | undefined;
      if (next) setStatus(next);
      // Data came in from the phone: open views load again.
      if (next?.lastSyncAt && next.lastSyncAt !== before?.lastSyncAt) changed();
    };
    browser.storage.onChanged.addListener(onChange);
    return () => browser.storage.onChanged.removeListener(onChange);
  }, [changed]);

  const addressOk = linkUrl(address) !== null;
  const secretOk = normalizePairingSecret(secret) !== null;
  const save = async (enabled: boolean) => {
    const next = { enabled, address: address.trim(), secret: normalizePairingSecret(secret) ?? secret.trim() };
    await writeLinkSettings(next);
    setSettings(next);
    setSecret(next.secret);
    const url = linkUrl(next.address);
    if (enabled && url && network !== 'granted') askLocalNetwork(url);
  };

  if (!settings) return null;
  const dirty = address.trim() !== settings.address || (normalizePairingSecret(secret) ?? secret.trim()) !== settings.secret;
  return (
    <section className="card data-action" aria-label="Link with KanjiApp">
      <h2 className="section-title">Link with KanjiApp</h2>
      <p>
        Syncs with KanjiApp over your home Wi-Fi, encrypted, whenever KanjiApp is open on the phone: no files to move. On
        the phone, Settings → Onigi Reader → turn on Link, then type its address and pairing secret here.
      </p>
      <div className="setting">
        <div>
          <p className="setting-label">Phone address</p>
          <p className="muted setting-detail">As KanjiApp shows it, like 192.168.1.23. Only addresses on your home network.</p>
        </div>
        <div className="setting-control">
          <input type="text" value={address} placeholder="192.168.1.23" aria-label="Phone address" onChange={(e) => setAddress(e.target.value)} />
        </div>
      </div>
      <div className="setting">
        <div>
          <p className="setting-label">Pairing secret</p>
          <p className="muted setting-detail">16 letters and digits. Kept on this PC only, never in a backup.</p>
        </div>
        <div className="setting-control">
          <input
            type="password"
            value={secret}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            autoComplete="off"
            aria-label="Pairing secret"
            onChange={(e) => setSecret(e.target.value)}
          />
        </div>
      </div>
      {address.trim() && !addressOk && <p className="error">That is not an address on your home network.</p>}
      {secret.trim() && !secretOk && <p className="error">A pairing secret has 16 letters and digits (XXXX-XXXX-XXXX-XXXX).</p>}
      <div className="data-buttons">
        {settings.enabled && !dirty ? (
          <button className="button outline" onClick={() => void save(false)}>
            Turn the link off
          </button>
        ) : (
          <button className="button" disabled={!addressOk || !secretOk} onClick={() => void save(true)}>
            {settings.enabled ? 'Save' : 'Link'}
          </button>
        )}
      </div>
      {settings.enabled && network === 'prompt' && (
        <p className="error">
          Chrome needs your permission for Onigi Reader to reach devices on your home network.{' '}
          <button className="button outline" onClick={() => askLocalNetwork(linkUrl(settings.address) ?? '')}>
            Allow
          </button>
        </p>
      )}
      {settings.enabled && network === 'denied' && (
        <p className="error">
          Chrome blocks Onigi Reader from your home network. Allow it again: the icon at the left of the address bar →
          Site settings → Local network access → Allow, then reload this page.
        </p>
      )}
      {settings.enabled && status && (
        <>
          <p className={status.state === 'error' ? 'error' : undefined}>
            {STATE_TEXT[status.state]}
            {status.message ? ` ${status.message}` : ''}
          </p>
          <p className="muted">Last synced {ago(status.lastSyncAt)}.</p>
        </>
      )}
    </section>
  );
}
