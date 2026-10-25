import { RefreshCw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { canSync, configureSync, getSyncSettings, syncNow, useSyncStore, type SyncStatus } from '@/services/sync';
import { newSyncCode } from '@/utils/syncCode';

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
 * Settings → Sync: keeps the iPhone and iPad in step on the same Wi-Fi (services/sync.ts). The same code
 * on both pairs them; then they sync whenever both have the app open.
 */
export function SyncCard() {
  const { colors } = useTheme();
  const { settings, status, peerName, message } = useSyncStore();
  const [code, setCode] = useState('');

  useEffect(() => {
    getSyncSettings()
      .then((s) => {
        useSyncStore.getState().setSettings(s);
        setCode(s.code);
      })
      .catch(() => undefined);
  }, []);

  const fail = (e: unknown) => Alert.alert('Sync', e instanceof Error ? e.message : String(e));
  const enabled = settings?.enabled ?? false;
  const toggle = (on: boolean) => {
    const next = code.trim() || newSyncCode();
    setCode(next);
    configureSync({ enabled: on, code: next }).catch(fail);
  };
  const saveCode = () => {
    if (code.trim() && code.trim() !== settings?.code) configureSync({ code: code.trim().toUpperCase() }).catch(fail);
  };

  return (
    <Card title="Sync">
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Keeps this device and your other iPhone or iPad in step: reviews, lists, My words, notes and settings.
        Both need the app open on the same Wi-Fi; it syncs when they find each other and each time the app
        comes back to the front.
      </Text>
      <SettingRow name="Sync with my other device" note={canSync ? undefined : STATUS_TEXT.unavailable}>
        <Switch value={enabled} onValueChange={toggle} disabled={!canSync} trackColor={{ true: colors.indigo }} />
      </SettingRow>
      {canSync && enabled ? (
        <>
          <View style={styles.codeRow}>
            <TextInput
              value={code}
              onChangeText={setCode}
              onEndEditing={saveCode}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="KANJI-1234"
              placeholderTextColor={colors.textSecondary}
              style={[styles.code, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
              accessibilityLabel="Sync code"
            />
            <FilledButton
              label="New code"
              size="small"
              variant="outline"
              onPress={() => {
                const next = newSyncCode();
                setCode(next);
                configureSync({ code: next }).catch(fail);
              }}
            />
          </View>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Use the same code on both devices: turn Sync on there and type this code.
          </Text>
          <Text style={[styles.status, { color: status === 'error' ? colors.amber : colors.text }]}>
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
    fontSize: 14,
    lineHeight: 20,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  code: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Fonts.ui,
    fontSize: 17,
    letterSpacing: 1,
  },
  status: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
});
