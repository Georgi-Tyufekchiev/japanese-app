import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

import { linkUrl } from '../link/client';
import { InfoButton } from '../ui/InfoButton';
import { SONG_PHONE_KEY, SONG_PHONE_STOP_MESSAGE } from '../link/phoneSong';
import { LINK_STATUS_KEY, readLinkSettings, readLinkStatus, writeLinkSettings, type LinkSettings, type LinkStatus } from '../link/loop';

const STATE_TEXT: Record<LinkStatus['state'], string> = {
  off: 'Off.',
  searching: 'Looking for KanjiApp…',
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

/** A song the phone asked for, while it takes the PC's memory: how far, and Stop. */
function PhoneSong() {
  const [song, setSong] = useState<{ done: number; total: number } | null>(null);
  useEffect(() => {
    let changed = false;
    const onChange = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => {
      if (area !== 'local' || !(SONG_PHONE_KEY in changes)) return;
      changed = true;
      setSong((changes[SONG_PHONE_KEY].newValue as { done: number; total: number } | undefined) ?? null);
    };
    browser.storage.onChanged.addListener(onChange);
    void browser.storage.local.get(SONG_PHONE_KEY).then((stored) => {
      if (!changed) setSong((stored[SONG_PHONE_KEY] as { done: number; total: number } | undefined) ?? null);
    });
    return () => browser.storage.onChanged.removeListener(onChange);
  }, []);

  if (!song) return null;
  return (
    <p>
      Translating a song for the phone · {song.done} / {song.total}{' '}
      <button className="button small outline" onClick={() => void browser.runtime.sendMessage({ type: SONG_PHONE_STOP_MESSAGE })}>
        Stop
      </button>
    </p>
  );
}

/**
 * Data's link with KanjiApp (docs/pc-reader.md 5.4): the phone's address, typed once from KanjiApp's
 * Settings → Onigi Reader. The offscreen document does the syncing; this only edits and shows it.
 */
export function LinkSection() {
  const [settings, setSettings] = useState<LinkSettings | null>(null);
  const [status, setStatus] = useState<LinkStatus | null>(null);
  const [address, setAddress] = useState('');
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
    });
    void readLinkStatus().then(setStatus);
    const onChange = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => {
      if (area !== 'local' || !(LINK_STATUS_KEY in changes)) return;
      const next = changes[LINK_STATUS_KEY].newValue as LinkStatus | undefined;
      // Data that came in from the phone reloads the open pages through the offscreen document (dataChanges.ts).
      if (next) setStatus(next);
    };
    browser.storage.onChanged.addListener(onChange);
    return () => browser.storage.onChanged.removeListener(onChange);
  }, []);

  const addressOk = linkUrl(address) !== null;
  const save = async (enabled: boolean) => {
    const next = { enabled, address: address.trim() };
    await writeLinkSettings(next);
    setSettings(next);
    const url = linkUrl(next.address);
    if (enabled && url && network !== 'granted') askLocalNetwork(url);
  };

  if (!settings) return null;
  const dirty = address.trim() !== settings.address;
  return (
    <section className="data-action" aria-label="Link with KanjiApp">
      <div className="settings-heading">
        <h3 className="section-title">Link with KanjiApp</h3>
        <InfoButton label="Link with KanjiApp">
          On the phone, open Settings → Onigi Reader and turn on Link. Then type the address it shows here. The link only reaches addresses on your home network.
        </InfoButton>
      </div>
      <p className="muted">Syncs with KanjiApp over home Wi-Fi while the phone app is open.</p>
      <div className="setting">
        <div>
          <p className="setting-label">Phone address</p>
          <p className="muted setting-detail">As shown in KanjiApp</p>
        </div>
        <div className="setting-control">
          <input type="text" value={address} placeholder="192.168.1.23" aria-label="Phone address" onChange={(e) => setAddress(e.target.value)} />
        </div>
      </div>
      {address.trim() && !addressOk && <p className="error">That is not an address on your home network.</p>}
      <div className="data-buttons">
        {settings.enabled && !dirty ? (
          <button className="button outline" onClick={() => void save(false)}>
            Turn the link off
          </button>
        ) : (
          <button className="button outline" disabled={!addressOk} onClick={() => void save(true)}>
            {settings.enabled ? 'Save' : 'Link'}
          </button>
        )}
      </div>
      {settings.enabled && network === 'prompt' && (
        <p className="error">
          Chrome needs permission to reach your home network.{' '}
          <button className="button outline" onClick={() => askLocalNetwork(linkUrl(settings.address) ?? '')}>
            Allow
          </button>
        </p>
      )}
      {settings.enabled && network === 'denied' && (
        <p className="error">
          Chrome blocks your home network: set Local network access to Allow in the site settings, then reload.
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
      <PhoneSong />
    </section>
  );
}
