import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight, Download, History, Merge, Upload, Volume2, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { OptionSheet } from '@/components/OptionSheet';
import { ReviewSettingsSheet } from '@/components/review/ReviewSettingsSheet';
import { SettingRow } from '@/components/SettingRow';
import { LinkCard } from '@/components/LinkCard';
import { SyncCard } from '@/components/SyncCard';
import { Stepper } from '@/components/Stepper';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  exportUserDataToJson,
  getDatabaseInfo,
  getDataCounts,
  getSpeechSettings,
  getUiSettings,
  pickAndImportBackup,
  RestoreRefusedError,
  updateSpeechSettings,
  type DataCounts,
  type ImportResult,
} from '@/services/db';
import { hasSpeakingTest, voiceAvailability } from '@/services/voice';
import { listSafetyCopies, restoreSafetyCopy, saveSafetyCopy, type SafetyCopy } from '@/services/safetyCopies';
import { pickAndMergeBackup } from '@/services/sync';
import { getWidgetStatus } from '@/services/widget';
import { notifyDataChanged } from '@/store/dataRevision';
import { useDisplayStore } from '@/store/displayStore';
import { SPEECH_PITCH_RANGE, SPEECH_RATE_RANGE, type SpeechOptions } from '@/types/speech';
import { backupAgeText } from '@/utils/backupReminder';
import { getInstalledVoices, setSpeechOptions, speakJapanese } from '@/utils/speech';
import { japaneseVoices, resolveVoice, voiceLabel, type VoiceInfo } from '@/utils/voices';

type BusyAction = 'export' | 'import' | 'merge' | null;

const SAFETY_REASON_LABELS = { sync: 'before a sync', restore: 'before a restore', daily: 'daily' } as const;

const WIDGET_STATUS_TEXT = {
  ready: 'Add one from the Home or Lock Screen',
  'no-app-group': 'No shared storage. Reinstall with SideStore and keep app extensions.',
  unavailable: 'Needs the installed app',
} as const;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** One backup action: an icon, a label, a note under it and a chevron; at least 44 pt tall (the label says what is running while busy). */
function ActionRow({
  icon: Icon,
  label,
  note,
  destructive = false,
  disabled = false,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  note?: string;
  /** Replaces or removes data: the label is vermilion and the row sits in the group at the end. */
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const tint = destructive ? colors.vermilionText : colors.indigoText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.actionRow,
        { borderTopColor: colors.border, opacity: disabled ? 0.45 : pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Icon color={tint} size={IconSize.md} />
      <View style={styles.actionText}>
        <Text style={[styles.actionLabel, { color: destructive ? colors.vermilionText : colors.text }]}>{label}</Text>
        {note ? <Text style={[styles.actionNote, { color: colors.textSecondary }]}>{note}</Text> : null}
      </View>
      <ChevronRight color={colors.textSecondary} size={IconSize.md} />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [busy, setBusy] = useState<BusyAction>(null);
  const [info, setInfo] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<DataCounts | null>(null);
  const [speech, setSpeech] = useState<SpeechOptions | null>(null);
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [pickingVoice, setPickingVoice] = useState(false);
  const [reviewSettingsOpen, setReviewSettingsOpen] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null | undefined>(undefined);
  const refreshLastBackup = () =>
    getUiSettings()
      .then((ui) => setLastBackupAt(ui.lastBackupAt))
      .catch(() => undefined);

  useEffect(() => {
    getDatabaseInfo()
      .then(setInfo)
      .catch(() => setInfo({}));
    getSpeechSettings()
      .then(setSpeech)
      .catch(() => undefined);
    getInstalledVoices()
      .then((all) => setVoices(japaneseVoices(all)))
      .catch(() => undefined);
  }, []);

  // Counts change with every review, list and restore.
  useFocusEffect(
    useCallback(() => {
      getDataCounts()
        .then(setCounts)
        .catch(() => undefined);
      void refreshLastBackup();
    }, []),
  );

  const changeSpeech = (changes: Partial<SpeechOptions>) => {
    updateSpeechSettings(changes)
      .then((next) => {
        setSpeech(next);
        setSpeechOptions(next);
      })
      .catch((error: unknown) => Alert.alert('Could not save setting', errorMessage(error)));
  };

  const runExport = async () => {
    setBusy('export');
    try {
      await exportUserDataToJson();
      void refreshLastBackup();
    } catch (error) {
      Alert.alert('Export failed', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  /** After a restore (a backup file or a safety copy): show the new data and say what came back. */
  const restored = (result: ImportResult) => {
    notifyDataChanged();
    void refreshLastBackup();
      getDataCounts()
        .then(setCounts)
        .catch(() => undefined);
      getSpeechSettings()
        .then((next) => {
          setSpeech(next);
          setSpeechOptions(next);
        })
        .catch(() => undefined);
      getUiSettings()
        .then((ui) => {
          useDisplayStore.getState().setPoliteVerbs(ui.politeVerbs);
          useDisplayStore.getState().setListFurigana(ui.listFurigana);
        })
        .catch(() => undefined);
      const skipped = [
        result.unknownLiterals.length > 0
          ? `Skipped ${result.unknownLiterals.length} kanji not in this dictionary: ${result.unknownLiterals.join('')}`
          : null,
        result.unknownWords > 0 ? `Skipped ${result.unknownWords} words not in this dictionary` : null,
      ].filter(Boolean);
      Alert.alert(
        'Restored',
        `${result.leitner} kanji · ${result.srsCards} flashcards · ${result.reviewLog} reviews · ` +
          `${result.customLists} lists · ${result.myWords} My words · ${result.kanjiNotes + result.wordNotes} notes · ` +
          `${result.customSentences} sentences${skipped.length > 0 ? `\n\n${skipped.join('\n')}` : ''}`,
      );
  };

  const runImport = async () => {
    setBusy('import');
    try {
      // The data as it is now is kept as a safety copy once the file is accepted, just before it is applied, so the
      // restore can be undone (a cancelled or refused pick leaves no copy).
      const result = await pickAndImportBackup({ beforeApply: () => saveSafetyCopy('restore') });
      if (result) restored(result);
    } catch (error) {
      Alert.alert(error instanceof RestoreRefusedError ? 'Not restored' : 'Import failed', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const [copies, setCopies] = useState<SafetyCopy[] | null>(null);
  const openSafetyCopies = () => {
    try {
      setCopies(listSafetyCopies());
    } catch (error) {
      Alert.alert('Safety copies', errorMessage(error));
    }
  };
  const chooseSafetyCopy = (name: string) => {
    const copy = copies?.find((c) => c.name === name);
    setCopies(null);
    if (!copy) return;
    Alert.alert(
      'Restore this safety copy?',
      `Goes back to ${new Date(copy.at).toLocaleString()}. Your current data is kept as a safety copy.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: () => {
            setBusy('import');
            restoreSafetyCopy(name)
              .then(restored)
              .catch((error: unknown) => Alert.alert('Restore failed', errorMessage(error)))
              .finally(() => setBusy(null));
          },
        },
      ],
    );
  };

  const runMerge = async () => {
    setBusy('merge');
    try {
      const result = await pickAndMergeBackup();
      if (!result) return;
      getDataCounts()
        .then(setCounts)
        .catch(() => undefined);
      Alert.alert(
        'Merged',
        `${result.reviewsAdded} reviews added.`,
      );
    } catch (error) {
      Alert.alert('Merge failed', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const confirmMerge = () => {
    Alert.alert(
      'Merge a backup file?',
      'Nothing is replaced. A safety copy is kept first.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Choose file', onPress: () => void runMerge() },
      ],
    );
  };

  const confirmImport = () => {
    Alert.alert('Restore backup?', 'Replaces all current data. A safety copy is kept.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Choose file', style: 'destructive', onPress: () => void runImport() },
    ]);
  };

  const infoRows: [string, string | undefined][] = [
    ['Built', info.built_at?.slice(0, 10)],
    ['Schema', info.schema_version],
    ['KANJIDIC2', info.source_kanjidic2],
    ['KanjiVG', info.source_kanjivg],
    ['JMdict', info.source_jmdict],
    ['JmdictFurigana', info.source_jmdictFurigana],
    ['Tanaka corpus (index)', info.source_tanaka],
    ['Tatoeba sentences', info.source_tatoeba],
  ];

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Card title="Reviews">
        <SettingRow
          name="Review settings"
          onPress={() => setReviewSettingsOpen(true)}
        >
          <ChevronRight color={colors.textSecondary} size={IconSize.md} />
        </SettingRow>
      </Card>

      <Card
        title="Backup"
        style={styles.rowsCard}
        action={
          <InfoButton
            title="Backup"
            text={[
              'Export saves a file to Files or iCloud Drive. Do it regularly.',
              'Merge combines a file with your data like a sync: reviews from both count and the newer change wins.',
              'Restore replaces your data with the file.',
            ]}
          />
        }
      >
        <Text style={[styles.body, styles.cardNote, { color: colors.textSecondary }]}>
          Progress lives only on this device
        </Text>
        <ActionRow
          icon={Download}
          label={busy === 'export' ? 'Exporting…' : 'Export progress'}
          note={lastBackupAt !== undefined ? backupAgeText(lastBackupAt, new Date()) : undefined}
          disabled={busy !== null}
          onPress={() => void runExport()}
        />
        <ActionRow
          icon={Merge}
          label={busy === 'merge' ? 'Merging…' : 'Merge a backup file'}
          note="Nothing is replaced"
          disabled={busy !== null}
          onPress={confirmMerge}
        />
        <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>Replaces your data</Text>
        <ActionRow
          icon={Upload}
          label={busy === 'import' ? 'Restoring…' : 'Restore from backup'}
          note="A safety copy is kept first"
          destructive
          disabled={busy !== null}
          onPress={confirmImport}
        />
        <ActionRow
          icon={History}
          label="Restore a safety copy"
          note="Made before each sync and restore, and daily"
          destructive
          disabled={busy !== null}
          onPress={openSafetyCopies}
        />
      </Card>

      <OptionSheet<string>
        visible={copies !== null}
        title="Safety copies"
        options={(copies ?? []).map((copy) => ({
          value: copy.name,
          label: `${new Date(copy.at).toLocaleString()} · ${SAFETY_REASON_LABELS[copy.reason]}`,
        }))}
        selected=""
        onSelect={chooseSafetyCopy}
        onClose={() => setCopies(null)}
      />

      <OptionSheet
        visible={pickingVoice}
        title="Japanese voice"
        options={[
          { value: 'auto', label: `Automatic (most natural: ${voices[0] ? voiceLabel(voices[0]) : 'none'})` },
          ...voices.map((v) => ({ value: v.identifier, label: voiceLabel(v) })),
        ]}
        selected={speech?.voice ?? 'auto'}
        onSelect={(value) => {
          changeSpeech({ voice: value === 'auto' ? null : value });
        }}
        onClose={() => setPickingVoice(false)}
      />

      <Card title="Speech">
        <SettingRow
          name="Auto-play in reviews"
          note="Readings in writing, answers in flashcards"
        >
          <Switch
            value={speech?.autoPlay ?? true}
            onValueChange={(autoPlay) => changeSpeech({ autoPlay })}
            disabled={!speech}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        {/* Only where this build recognises speech (docs/speaking.md 5.4). */}
        {voiceAvailability().recognize ? (
          <SettingRow name="Answer cards aloud" note="A mic on reading and English → Japanese cards">
            <Switch
              value={speech?.answerAloud ?? true}
              onValueChange={(answerAloud) => changeSpeech({ answerAloud })}
              disabled={!speech}
              accessibilityLabel="Answer cards aloud"
              trackColor={{ true: colors.indigo }}
            />
          </SettingRow>
        ) : null}
        <SettingRow name="Speed">
          <Stepper
            value={speech?.rate ?? null}
            min={SPEECH_RATE_RANGE[0]}
            max={SPEECH_RATE_RANGE[1]}
            step={0.1}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(rate) => changeSpeech({ rate })}
            label="speech speed"
          />
        </SettingRow>
        <SettingRow name="Pitch">
          <Stepper
            value={speech?.pitch ?? null}
            min={SPEECH_PITCH_RANGE[0]}
            max={SPEECH_PITCH_RANGE[1]}
            step={0.1}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(pitch) => changeSpeech({ pitch })}
            label="speech pitch"
          />
        </SettingRow>
        <SettingRow name="Voice" onPress={() => setPickingVoice(true)} disabled={!speech || voices.length === 0}>
          <Text style={[styles.voiceValue, { color: colors.indigoText }]} numberOfLines={1}>
            {voices.length === 0
              ? 'System default'
              : `${speech?.voice ? '' : 'Auto: '}${voiceLabel(resolveVoice(voices, speech?.voice ?? null) ?? voices[0])}`}
          </Text>
          <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
        </SettingRow>
        {voices.every((v) => !/premium|enhanced/i.test(v.identifier) && v.quality !== 'Enhanced') ? (
          <SettingRow
            name="Basic voice only"
            info="For a natural voice, download Kyoko or Otoya (Enhanced or Premium, free) in iOS Settings → Accessibility → Spoken Content → Voices → Japanese. Then restart the app."
          />
        ) : null}
        <FilledButton
          label="Test: 日本語を勉強しています"
          icon={Volume2}
          variant="outline"
          onPress={() => void speakJapanese('日本語を勉強しています')}
        />
        {/* Temporary (docs/speaking.md 3): only in builds with the native side. */}
        {hasSpeakingTest ? (
          <SettingRow name="Speaking test" onPress={() => router.navigate('/speaking-test')}>
            <ChevronRight color={colors.textSecondary} size={IconSize.md} />
          </SettingRow>
        ) : null}
      </Card>

      <SyncCard />
      <LinkCard />

      <Card title="My words">
        <SettingRow
          name="My words & import"
          onPress={() => router.navigate('/words/my-words', { withAnchor: true })}
        >
          <ChevronRight color={colors.textSecondary} size={IconSize.md} />
        </SettingRow>
      </Card>

      <Card
        title="Widgets"
        action={
          <InfoButton
            title="Widgets"
            text="Long-press the Home Screen or Lock Screen, tap Edit, then Add Widget and search for KanjiApp. Without shared storage they can’t show your data; see docs/widgets.md."
          />
        }
      >
        <Text style={[styles.body, { color: colors.textSecondary }]}>{WIDGET_STATUS_TEXT[getWidgetStatus()]}</Text>
      </Card>

      <Card title="Your data">
        {counts ? (
          (
            [
              ['Flashcards', counts.flashcards],
              ['My words', counts.myWords],
              ['Words known', counts.knownWords],
              ['Reviews logged', counts.reviews],
              ['Lists', counts.customLists],
              ['Your sentences', counts.customSentences],
            ] as const
          ).map(([label, value]) => (
            <View key={label} style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{label}</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>{value.toLocaleString()}</Text>
            </View>
          ))
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </Card>

      <Card title="Dictionary data">
        {counts
          ? (
              [
                ['Kanji', counts.kanji],
                ['Words', counts.words],
                ['Example sentences', counts.sentences],
              ] as const
            ).map(([label, value]) => (
              <View key={label} style={styles.infoRow}>
                <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{label}</Text>
                <Text style={[styles.infoValue, { color: colors.text }]}>{value.toLocaleString()}</Text>
              </View>
            ))
          : null}
        {infoRows.map(([label, value]) =>
          value ? (
            <View key={label} style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{label}</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>{value}</Text>
            </View>
          ) : null,
        )}
        <Text style={[styles.attribution, { color: colors.textSecondary }]}>
          KANJIDIC2 and JMdict © EDRDG (CC BY-SA 4.0). KanjiVG © Ulrich Apel (CC BY-SA 3.0). JmdictFurigana © Doublevil
          (CC BY-SA 4.0). Example sentences from Tatoeba (tatoeba.org), CC BY 2.0 FR; word counts from the Tanaka Corpus. JLPT levels from
          kanji-data (MIT); word JLPT levels from Jonathan Waller’s JLPT Resources (tanos.co.uk, CC BY). Pitch accent from Kanjium © mifunetoshiro (CC BY-SA 4.0). Radical names from the Unicode
          Character Database (Unicode License v3). Synonyms and antonyms from the Japanese WordNet (© NICT, WordNet license) with English
          definitions from CILI (CC BY 4.0). Grammar notes checked against Irodori: Japanese for Life in Japan (The Japan
          Foundation) and Minna no Nihongo, written in our own words.
        </Text>
      </Card>
      <ReviewSettingsSheet visible={reviewSettingsOpen} onClose={() => setReviewSettingsOpen(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  rowsCard: {
    gap: 0,
  },
  cardNote: {
    paddingBottom: Spacing.sm,
  },
  groupLabel: {
    marginTop: Spacing.md,
    paddingBottom: Spacing.xs,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionText: {
    flex: 1,
    gap: 2,
  },
  actionLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  actionNote: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  voiceValue: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  infoLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  infoValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  attribution: {
    marginTop: Spacing.sm,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 17,
  },
});
