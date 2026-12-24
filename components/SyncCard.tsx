import { RefreshCw } from 'lucide-react-native';
import { useEffect } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Spacing, SWITCH_ON, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { canSync, configureSync, getSyncSettings, syncNow, useSyncStore, type SyncStatus } from '@/services/sync';

const STATUS_TEXT: Record<SyncStatus, string> = {
  off: 'Off.',
  unavailable: 'Needs the installed app on both devices',
  looking: 'Looking for your other device…',
  connected: 'Connected',
  syncing: 'Syncing…',
  waiting: 'Syncs when this review ends',
  error: 'The last sync didn’t finish',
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
 * Settings → Sync & backups, the other device: keeps the iPhone and iPad in step on the same Wi-Fi
 * (services/sync.ts). With Sync on on both, they sync whenever both have the app open. A plain row; its state and
 * Sync now show under it while on.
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

  const open = canSync && enabled;

  return (
    <View>
      <SettingRow
        name="Sync with my other device"
        note={canSync ? undefined : STATUS_TEXT.unavailable}
        info="Keeps your iPhone and iPad in step: reviews, lists, My words, notes and settings. Turn it on on both. They sync on the same Wi-Fi when both have the app open."
        divider={!open}
      >
        <Switch
          value={enabled}
          onValueChange={toggle}
          disabled={!canSync}
          accessibilityLabel="Sync with my other device"
          trackColor={{ true: SWITCH_ON }}
        />
      </SettingRow>
      {open ? (
        <View style={[styles.state, { borderBottomColor: colors.border }]}>
          <Text style={[styles.status, { color: status === 'error' ? colors.amberText : colors.text }]}>
            {status === 'connected' && peerName ? `Connected to ${peerName}.` : STATUS_TEXT[status]}
            {message ? ` ${message}` : ''}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Last synced {ago(settings?.lastSyncAt ?? null)}
            {settings?.lastPeer ? ` with ${settings.lastPeer}` : ''}
          </Text>
          <FilledButton
            label="Sync now"
            icon={RefreshCw}
            variant="outline"
            size="small"
            disabled={status !== 'connected'}
            onPress={() => void syncNow().catch(fail)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  state: {
    gap: Spacing.xs,
    paddingBottom: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: {
    ...TextStyles.rowDetail,
  },
  status: {
    ...TextStyles.rowTitle,
    fontWeight: '600',
  },
});
