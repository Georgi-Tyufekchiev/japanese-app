import { RefreshCw } from 'lucide-react-native';
import { useEffect } from 'react';
import { Alert, StyleSheet, Switch, Text } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { canSync, configureSync, getSyncSettings, syncNow, useSyncStore, type SyncStatus } from '@/services/sync';

const STATUS_TEXT: Record<SyncStatus, string> = {
  off: 'Off.',
  unavailable: 'Syncing needs the installed app on both devices (not Expo Go).',
  looking: 'Looking for your other device… Open KanjiApp on it, on the same Wi-Fi.',
  connected: 'Connected.',
  syncing: 'Syncing…',
  waiting: 'Will sync when this review ends.',
  error: 'The last sync did not finish.',
};

function ago(iso: string | null): string {
  if (!iso) return 'never';
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
}

/**
 * Settings → Sync: keeps the iPhone and iPad in step on the same Wi-Fi (services/sync.ts). With Sync on on
 * both, they sync whenever both have the app open.
 */
export function SyncCard() {
  const { colors } = useTheme();
  const { settings, status, peerName, message } = useSyncStore();
  useEffect(() => {
    getSyncSettings()
      .then((s) => useSyncStore.getState().setSettings(s))
      .catch(() => undefined);
  }, []);

  const fail = (e: unknown) => Alert.alert('Sync', e instanceof Error ? e.message : String(e));
  const enabled = settings?.enabled ?? false;
  const toggle = (on: boolean) => configureSync({ enabled: on }).catch(fail);

  return (
    <Card title="Sync">
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Keeps this device and your other iPhone or iPad in step: reviews, lists, My words, notes and settings.
        Turn it on on both; with the app open on the same Wi-Fi they find each other and sync, and again each
        time the app comes back to the front.
      </Text>
      <SettingRow name="Sync with my other device" note={canSync ? undefined : STATUS_TEXT.unavailable}>
        <Switch value={enabled} onValueChange={toggle} disabled={!canSync} trackColor={{ true: colors.indigo }} />
      </SettingRow>
      {canSync && enabled ? (
        <>
          <Text style={[styles.status, { color: status === 'error' ? colors.amberText : colors.text }]}>
            {status === 'connected' && peerName ? `Connected to ${peerName}.` : STATUS_TEXT[status]}
            {message ? ` ${message}` : ''}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Last synced {ago(settings?.lastSyncAt ?? null)}
            {settings?.lastPeer ? ` with ${settings.lastPeer}` : ''}.
          </Text>
          <FilledButton
            label="Sync now"
            icon={RefreshCw}
            variant="outline"
            disabled={status !== 'connected'}
            onPress={() => void syncNow().catch(fail)}
          />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  status: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
