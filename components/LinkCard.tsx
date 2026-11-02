import { RefreshCw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  canLink,
  getPairingSecret,
  linkSyncNow,
  renewPairingSecret,
  setLinkEnabled,
  useLinkStore,
  type LinkStatus,
} from '@/services/link';
import { getSyncSettings, useSyncStore } from '@/services/sync';
import { LINK_PORT } from '@/utils/link';

const STATUS_TEXT: Record<LinkStatus, string> = {
  off: 'Off.',
  unavailable: 'Linking needs the installed app (not Expo Go).',
  listening: 'Waiting for Onigi Reader… It connects by itself while this app is open on the same Wi-Fi.',
  connected: 'Connected to Onigi Reader.',
  paused: 'Paused.',
  error: 'The last link sync did not finish.',
};

/**
 * Settings → Onigi Reader: the home Wi-Fi link with the PC (services/link.ts). Turn it on, type the address and
 * the pairing secret into Onigi Reader once; then they sync whenever this app is open at home.
 */
export function LinkCard() {
  const { colors } = useTheme();
  const { status, message, addresses } = useLinkStore();
  const settings = useSyncStore((s) => s.settings);
  const [secret, setSecret] = useState<string | null>(null);

  useEffect(() => {
    getSyncSettings()
      .then((s) => useSyncStore.getState().setSettings(s))
      .catch(() => undefined);
  }, []);

  const fail = (e: unknown) => Alert.alert('Onigi Reader', e instanceof Error ? e.message : String(e));
  const enabled = settings?.linkEnabled ?? false;
  const toggle = (on: boolean) => {
    setSecret(null);
    setLinkEnabled(on).catch(fail);
  };
  const renew = () =>
    Alert.alert('New pairing secret?', 'Onigi Reader will need the new one before it can sync again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'New secret', onPress: () => renewPairingSecret().then(setSecret).catch(fail) },
    ]);

  return (
    <Card title="Onigi Reader">
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Syncs with Onigi Reader on your PC over your home Wi-Fi, encrypted, whenever this app is open. Saved words
        come over as My words; what you review here shows in the reader.
      </Text>
      <SettingRow name="Link with Onigi Reader" note={canLink ? undefined : STATUS_TEXT.unavailable}>
        <Switch value={enabled} onValueChange={toggle} disabled={!canLink} trackColor={{ true: colors.indigo }} />
      </SettingRow>
      {canLink && enabled ? (
        <>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            In Onigi Reader, Data → Link with KanjiApp, type this address and the pairing secret.
          </Text>
          <Text style={[styles.value, { color: colors.text }]} selectable>
            {addresses.length > 0 ? addresses.map((a) => `${a}:${LINK_PORT}`).join('   ') : 'Not on Wi-Fi.'}
          </Text>
          <View style={styles.row}>
            {secret ? (
              <Text
                style={[styles.secret, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                selectable
                accessibilityLabel="Pairing secret"
              >
                {secret}
              </Text>
            ) : (
              <FilledButton
                label="Show pairing secret"
                size="small"
                variant="outline"
                onPress={() => getPairingSecret().then(setSecret).catch(fail)}
              />
            )}
            <FilledButton label="New secret" size="small" variant="outline" onPress={renew} />
          </View>
          <Text style={[styles.status, { color: status === 'error' || status === 'paused' ? colors.amber : colors.text }]}>
            {STATUS_TEXT[status]}
            {message ? ` ${message}` : ''}
          </Text>
          <FilledButton
            label="Sync now"
            icon={RefreshCw}
            variant="outline"
            disabled={status !== 'connected'}
            onPress={() => void linkSyncNow().catch(fail)}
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
  value: {
    fontFamily: Fonts.ui,
    fontSize: 17,
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  secret: {
    flexGrow: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Fonts.ui,
    fontSize: 17,
    letterSpacing: 1,
    overflow: 'hidden',
  },
  status: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
});
