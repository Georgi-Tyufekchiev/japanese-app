import { RefreshCw } from 'lucide-react-native';
import { useEffect } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Fonts, Spacing, SWITCH_ON, TextStyles, Type } from '@/constants/theme';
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
 * Settings → Sync & backups, Onigi Reader: the home Wi-Fi link with the PC (services/link.ts). Turn it on and type
 * the address into Onigi Reader once; then they sync whenever this app is open at home. A plain row; the address,
 * state and Sync now show under it while on.
 */
export function OnigiReaderRows() {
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

  const open = canLink && enabled;

  return (
    <View>
      <SettingRow
        name="Link with Onigi Reader"
        note={canLink ? undefined : STATUS_TEXT.unavailable}
        info={[
          'Syncs with Onigi Reader on your PC over your home Wi-Fi whenever this app is open. Saved words come over as My words, and what you review here shows in the reader.',
          'Type the address below once in Onigi Reader, under Data → Link with KanjiApp.',
        ]}
        divider={!open}
      >
        <Switch
          value={enabled}
          onValueChange={toggle}
          disabled={!canLink}
          accessibilityLabel="Link with Onigi Reader"
          trackColor={{ true: SWITCH_ON }}
        />
      </SettingRow>
      {open ? (
        <View style={[styles.state, { borderBottomColor: colors.border }]}>
          <Text style={[styles.body, { color: colors.textSecondary }]}>Address for Onigi Reader</Text>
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
            size="small"
            disabled={status !== 'connected'}
            onPress={() => void linkSyncNow().catch(fail)}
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
  value: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    letterSpacing: 0.5,
  },
  status: {
    ...TextStyles.rowTitle,
    fontWeight: '600',
  },
});
