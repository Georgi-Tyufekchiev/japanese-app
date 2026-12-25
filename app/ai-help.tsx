import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { OptionSheet } from '@/components/OptionSheet';
import { ReviewSheet } from '@/components/review/ReviewSheet';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { TextField } from '@/components/TextField';
import { IconSize, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LIMIT_CHOICES, loadExplain, removeAiKey, saveAiKey, setAiSettings, useExplain } from '@/services/explain';
import type { ProviderId } from '@/utils/explain';
import { centsText, lineCostUsd, songCostUsd, usdUp } from '@/utils/explainCost';
import { MODELS, type AiModel } from '@/utils/explainModels';

const SERVICES: readonly { id: ProviderId; name: string; keyUrl: string }[] = [
  { id: 'claude', name: 'Claude', keyUrl: 'https://platform.claude.com/settings/keys' },
  { id: 'openai', name: 'ChatGPT', keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'gemini', name: 'Gemini', keyUrl: 'https://aistudio.google.com/apikey' },
];
type Service = (typeof SERVICES)[number];

/** One line on a tap and whole songs each have their own model. */
const USES = [
  { setting: 'model', title: 'Explain', cost: (model: AiModel) => `about ${centsText(lineCostUsd(model))} a line` },
  { setting: 'songModel', title: 'Prepare songs', cost: (model: AiModel) => `about ${centsText(songCostUsd(model))} a song` },
] as const;

const money = (usd: number): string => `$${usd.toFixed(2)}`;
const save = (task: Promise<unknown>) => void task.catch(() => Alert.alert('Could not save'));

/** AI help: whose key explains lines, what it may cost, and the songs prepared for offline. */
export default function AiHelpScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { settings, usage, keys, storeOk, queue } = useExplain();
  /** Until the keychain has been asked, so the note for an old build never flashes. */
  const [loaded, setLoaded] = useState(false);
  // Kept while the sheet slides away, so its title and content stay.
  const [sheet, setSheet] = useState<{ service: Service; open: boolean } | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadExplain()
        .catch(() => undefined)
        .finally(() => setLoaded(true));
    }, []),
  );

  const prepared = [...queue.values()].filter((s) => s.state === 'done').length;
  const today = Object.values(usage.today).reduce((sum, n) => sum + n, 0);
  const noStore = loaded && !storeOk;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Section
        title="Service"
        action={
          <InfoButton
            title="AI help"
            text={[
              'An explanation sends the line, the two before and after it, its human English and the song’s name to the service you choose.',
              'Your key stays in the iPhone’s keychain, never in backups or sync.',
              'A Claude or ChatGPT subscription doesn’t include API use. The key is billed on its own.',
            ]}
          />
        }
      >
        <View>
          {noStore ? <Text style={[styles.note, { color: colors.textSecondary }]}>Needs a newer build of the app</Text> : null}
          {SERVICES.map((service, n) => (
            <ListRow
              key={service.id}
              title={service.name}
              value={!keys[service.id] ? undefined : settings.provider === service.id ? 'In use' : 'Key saved'}
              onPress={noStore || !loaded ? undefined : () => setSheet({ service, open: true })}
              last={n === SERVICES.length - 1}
            />
          ))}
        </View>
      </Section>

      <Section
        title="Limit"
        action={
          <InfoButton
            title="Limit"
            text={[
              'The app counts the highest possible cost before each request and refuses one that could pass the limit. The limit is at most $5.',
              'It counts a little high.',
              'At the service, also use a prepaid balance with automatic top-up off: the app can’t see other use of the key. VAT is extra.',
            ]}
          />
        }
      >
        <View>
          <ListRow title="Monthly limit" value={money(settings.monthlyLimitUsd)} onPress={() => setLimitOpen(true)} />
          <ListRow title="This month" value={`${usdUp(usage.monthUsd)} of ${money(settings.monthlyLimitUsd)}`} />
          <ListRow title="Requests today" value={today} last />
        </View>
      </Section>

      <Section title="Offline">
        <ListRow title="Prepare songs" value={`${prepared} ${prepared === 1 ? 'song' : 'songs'}`} onPress={() => router.push('/ai-songs' as Href)} last />
      </Section>

      <OptionSheet<number>
        visible={limitOpen}
        title="Monthly limit"
        options={LIMIT_CHOICES.map((usd) => ({ value: usd, label: money(usd) }))}
        selected={settings.monthlyLimitUsd}
        onSelect={(usd) => save(setAiSettings({ monthlyLimitUsd: usd }))}
        onClose={() => setLimitOpen(false)}
      />
      {sheet ? <ServiceSheet service={sheet.service} visible={sheet.open} onClose={() => setSheet({ ...sheet, open: false })} /> : null}
    </ScrollView>
  );
}

const RESULTS = {
  ok: () => 'Key checked and saved.',
  unknown: () => 'Saved. It couldn’t be checked now.',
  wrong: (name: string) => `${name} didn’t accept the key.`,
  other: () => 'That’s another service’s key.',
  admin: () => 'That’s an admin key. Make a normal API key.',
  shape: () => 'That doesn’t look like a key.',
  'no-store': () => 'This build can’t keep a key.',
} as const;

function ServiceSheet({ service, visible, onClose }: { service: Service; visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const { settings, keys } = useExplain();
  // The typed key lives here and nowhere else, until it is saved or the sheet or the app is left.
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [shownFor, setShownFor] = useState<ProviderId | null>(null);
  const shown = visible ? service.id : null;
  if (shown !== shownFor) {
    setShownFor(shown);
    setKey('');
    setMessage(null);
  }
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') setKey('');
    });
    return () => subscription.remove();
  }, []);

  const hasKey = keys[service.id];

  const saveKey = async () => {
    const typed = key;
    setKey('');
    setMessage(null);
    setSaving(true);
    const result = await saveAiKey(service.id, typed).catch(() => 'no-store' as const);
    setSaving(false);
    setMessage(RESULTS[result](service.name));
    if (result !== 'ok' && result !== 'unknown') return;
    // It was most likely pasted: it doesn't stay for another app to read.
    void Clipboard.setStringAsync('').catch(() => undefined);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const askRemove = () =>
    Alert.alert('Remove this key?', 'The explanations already made stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setMessage(null);
          save(removeAiKey(service.id));
        },
      },
    ]);

  const setFree = (on: boolean) => {
    void Haptics.selectionAsync();
    if (!on) {
      save(setAiSettings({ geminiFree: false }));
      return;
    }
    Alert.alert('Does this project have no billing?', 'Its requests then don’t count toward your limit.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'No billing', onPress: () => save(setAiSettings({ geminiFree: true })) },
    ]);
  };

  const isFree = service.id === 'gemini' && settings.geminiFree;

  return (
    <ReviewSheet visible={visible} title={service.name} onClose={onClose}>
      {hasKey ? (
        <>
          <Text style={[styles.fact, { color: colors.text }]}>{settings.provider === service.id ? 'Key saved · In use' : 'Key saved'}</Text>
          {settings.provider === service.id ? null : <FilledButton label="Use this" onPress={() => save(setAiSettings({ provider: service.id }))} />}
          {USES.map(({ setting, title, cost }) => (
            <Section key={setting} title={title}>
              <View>
                {MODELS.filter((m) => m.provider === service.id).map((model, n, own) => {
                  const chosen = settings[setting][service.id] === model.id;
                  return (
                    <ListRow
                      key={model.id}
                      title={model.name}
                      detail={isFree ? `free, ${model.freePerDay} requests a day` : cost(model)}
                      accessibilityRole="radio"
                      checked={chosen}
                      chevron={false}
                      trailing={chosen ? <Check color={colors.indigo} size={IconSize.md} /> : null}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        save(setAiSettings({ [setting]: { [service.id]: model.id } }));
                      }}
                      last={n === own.length - 1}
                    />
                  );
                })}
              </View>
            </Section>
          ))}
          {service.id === 'gemini' ? (
            <SettingRow
              name="No billing"
              info={[
                'Only for a Google project without billing. Google then stops requests by itself, and they don’t count toward the monthly limit.',
                'In the EEA, Switzerland and the UK, Google’s terms allow only the paid service for apps offered to people there.',
              ]}
            >
              <Switch value={settings.geminiFree} onValueChange={setFree} trackColor={{ true: colors.indigo }} />
            </SettingRow>
          ) : null}
        </>
      ) : (
        <>
          <TextField
            label={`${service.name} API key`}
            placeholder="API key"
            value={key}
            onChangeText={setKey}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            // Keeps iOS from offering to save it as a password.
            textContentType="oneTimeCode"
          />
          <FilledButton label={saving ? 'Saving…' : 'Save key'} disabled={saving || key.trim() === ''} onPress={() => void saveKey()} />
        </>
      )}
      {message ? (
        <Text style={[styles.note, { color: colors.text }]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      <FilledButton
        label={hasKey ? 'Remove key' : 'Get a key'}
        variant="plain"
        onPress={hasKey ? askRemove : () => void Linking.openURL(service.keyUrl).catch(() => undefined)}
      />
    </ReviewSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  note: {
    ...TextStyles.rowDetail,
  },
  fact: {
    ...TextStyles.body,
  },
});
