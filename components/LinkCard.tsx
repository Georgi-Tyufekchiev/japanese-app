import { RefreshCw } from 'lucide-react-native';
import { useEffect } from 'react';
import { Alert, StyleSheet, Switch, Text } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { SettingRow } from '@/components/SettingRow';
import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { canLink, linkSyncNow, setLinkEnabled, useLinkStore, type LinkStatus } from '@/services/link';
import { getSyncSettings, useSyncStore } from '@/services/sync';
import { LINK_PORT } from '@/utils/link';

const STATUS_TEXT: Record<LinkStatus, string> = {
  off: 'Off.',
  unavailable: 'Needs the installed app',
  listening: 'Waiting for Onigi Reader…',
  connected: 'Connected',
  error: 'The last sync didn’t finish',
};

/**
 * Settings → Onigi Reader: the home Wi-Fi link with the PC (services/link.ts). Turn it on and type the address into
 * Onigi Reader once; then they sync whenever this app is open at home.
 */
export function LinkCard() {
  const { colors } = useTheme();
  const { status, message, addresses } = useLinkStore();
  const settings = useSyncStore((s) => s.settings);

  useEffect(() => {
    getSyncSettings()
      .then((s) => useSyncStore.getState().setSettings(s))
      .catch(() => undefined);
  }, []);

  const fail = (e: unknown) => Alert.alert('Onigi Reader', e instanceof Error ? e.message : String(e));
  const enabled = settings?.linkEnabled ?? false;
  const toggle = (on: boolean) => setLinkEnabled(on).catch(fail);

  return (
    <Card
      title="Onigi Reader"
      action={
        <InfoButton
          title="Onigi Reader"
          text={[
            'Syncs with Onigi Reader on your PC over your home Wi-Fi whenever this app is open. Saved words come over as My words, and what you review here shows in the reader.',
            'Type the address below once in Onigi Reader, under Data → Link with KanjiApp.',
          ]}
        />
      }
    >
      <SettingRow name="Link with Onigi Reader" note={canLink ? undefined : STATUS_TEXT.unavailable}>
        <Switch value={enabled} onValueChange={toggle} disabled={!canLink} trackColor={{ true: colors.indigo }} />
      </SettingRow>
      {canLink && enabled ? (
        <>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Address for Onigi Reader
          </Text>
          <Text style={[styles.value, { color: colors.text }]} selectable>
            {addresses.length > 0 ? addresses.map((a) => `${a}:${LINK_PORT}`).join('   ') : 'Not on Wi-Fi.'}
          </Text>
          <Text style={[styles.status, { color: status === 'error' ? colors.amberText : colors.text }]}>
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
    fontSize: Type.sm,
    lineHeight: 20,
  },
  value: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    letterSpacing: 0.5,
  },
  status: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
