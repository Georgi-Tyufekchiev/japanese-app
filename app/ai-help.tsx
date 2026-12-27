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
import { TextField } from '@/components/TextField';
import { IconSize, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getReviewConsent, setReviewConsent } from '@/services/translationReview';
import { getExplainStyle } from '@/services/db/explainStyle';
import { LIMIT_CHOICES, loadExplain, removeAiKey, saveAiKey, setAiSettings, useExplain } from '@/services/explain';
import { DEFAULT_STYLE, type ProviderId } from '@/utils/explain';
import { centsText, usdUp, usualCostUsd } from '@/utils/explainCost';
import { EFFORTS, MODELS, modelFor, type AiModel, type AiUse, type Effort } from '@/utils/explainModels';

const SERVICES: readonly { id: ProviderId; name: string; keyUrl: string }[] = [
  { id: 'openai', name: 'ChatGPT', keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'claude', name: 'Claude', keyUrl: 'https://platform.claude.com/settings/keys' },
];
type Service = (typeof SERVICES)[number];

const USES: readonly { use: AiUse; title: string }[] = [
  { use: 'line', title: 'Explain' },
  { use: 'again', title: 'Ask again' },
  { use: 'songs', title: 'Prepare songs' },
];

const EFFORT_NAMES: Record<Effort, string> = { low: 'Low', medium: 'Medium', high: 'High' };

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
  const [reviewConsent, setConsent] = useState<boolean | null>(null);
  const [savingConsent, setSavingConsent] = useState(false);
  useEffect(() => {
    void getReviewConsent().then(setConsent).catch(() => setConsent(false));
  }, []);
  const changeConsent = (allowed: boolean) => {
    setSavingConsent(true);
    save(setReviewConsent(allowed).then(() => setConsent(allowed)).finally(() => setSavingConsent(false)));
  };
  const [limitOpen, setLimitOpen] = useState(false);
  const [choice, setChoice] = useState<{ use: AiUse; open: boolean }>({ use: 'line', open: false });
  const [style, setStyle] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadExplain()
        .catch(() => undefined)
        .finally(() => setLoaded(true));
      getExplainStyle()
        .then(setStyle)
        .catch(() => undefined);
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
              'An explanation sends the line, the lines around it, its breakdown and human English, the song’s name and your lesson to the service you choose.',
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
              value={keys[service.id] ? 'Key saved' : undefined}
              onPress={noStore || !loaded ? undefined : () => setSheet({ service, open: true })}
              last={n === SERVICES.length - 1}
            />
          ))}
        </View>
      </Section>

      {modelFor(settings.models, 'line', keys) ? (
        <Section
          title="Models"
          action={<InfoButton title="Models" text={['Explain is the first answer. Ask again is for a difficult line.', 'With more effort a model thinks longer and costs more.', 'With a key for one service only, that service does all three.']} />}
        >
          <View>
            {USES.map(({ use, title }) => (
              <ListRow key={use} title={title} value={`${modelFor(settings.models, use, keys)?.name} · ${EFFORT_NAMES[settings.efforts[use]]}`} onPress={() => setChoice({ use, open: true })} />
            ))}
            <ListRow title="How it explains" value={style === null ? undefined : style === DEFAULT_STYLE ? 'Default' : 'Yours'} onPress={() => router.push('/ai-style' as Href)} last />
          </View>
        </Section>
      ) : null}

      <Section
        title="Limit"
        action={
          <InfoButton
            title="Limit"
            text={[
              'The app counts the highest possible cost before each request and refuses one that could pass the limit. The limit is at most $20.',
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

      <Section title="Translation review">
        <ListRow
          title="Include private wording"
          accessory={<Switch accessibilityLabel="Include private wording" value={reviewConsent === true} disabled={reviewConsent === null || savingConsent} onValueChange={changeConsent} />}
          last
        />
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          When you ask for explanations or reviews, allow your AI service to see your edits and PC or Apple translations alongside the lyrics. Leave this off to compare only human translations. Suggestions never replace your wording automatically.
        </Text>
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
      <UseSheet use={choice.use} visible={choice.open} onClose={() => setChoice({ ...choice, open: false })} />
      {sheet ? <ServiceSheet service={sheet.service} visible={sheet.open} onClose={() => setSheet({ ...sheet, open: false })} /> : null}
    </ScrollView>
  );
}

function UseSheet({ use, visible, onClose }: { use: AiUse; visible: boolean; onClose: () => void }) {
  const { settings, keys } = useExplain();
  const effort = settings.efforts[use];
  const asked = modelFor(settings.models, use, keys);
  const costOf = (model: AiModel): string => `about ${centsText(usualCostUsd(model, use, effort))} a ${use === 'songs' ? 'song' : 'line'}`;
  return (
    <ReviewSheet visible={visible} title={USES.find((u) => u.use === use)!.title} onClose={onClose}>
      <Section title="Model">
        <View accessibilityRole="radiogroup">
          {MODELS.filter((m) => keys[m.provider]).map((model, n, all) => (
            <Choice key={model.id} title={model.name} detail={costOf(model)} chosen={model === asked} onPress={() => save(setAiSettings({ models: { [use]: model.id } }))} last={n === all.length - 1} />
          ))}
        </View>
      </Section>
      <Section title="Effort">
        <View accessibilityRole="radiogroup">
          {EFFORTS.map((e, n) => (
            <Choice key={e} title={EFFORT_NAMES[e]} chosen={e === effort} onPress={() => save(setAiSettings({ efforts: { [use]: e } }))} last={n === EFFORTS.length - 1} />
          ))}
        </View>
      </Section>
    </ReviewSheet>
  );
}

function Choice({ title, detail, chosen, onPress, last }: { title: string; detail?: string; chosen: boolean; onPress: () => void; last: boolean }) {
  const { colors } = useTheme();
  return (
    <ListRow
      title={title}
      detail={detail}
      accessibilityRole="radio"
      checked={chosen}
      chevron={false}
      trailing={chosen ? <Check color={colors.indigo} size={IconSize.md} /> : null}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      last={last}
    />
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
  const { keys } = useExplain();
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

  return (
    <ReviewSheet visible={visible} title={service.name} onClose={onClose}>
      {hasKey ? (
        <Text style={[styles.fact, { color: colors.text }]}>Key saved</Text>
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
