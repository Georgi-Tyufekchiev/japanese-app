import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { OptionSheet } from '@/components/OptionSheet';
import { ReviewSettingsSheet } from '@/components/review/ReviewSettingsSheet';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { BackupRows, type BusyAction } from '@/components/settings/BackupRows';
import { DictionaryData, YourData } from '@/components/settings/DataSections';
import { OnigiReaderRows } from '@/components/settings/OnigiReaderRows';
import { SpeechSection } from '@/components/settings/SpeechSection';
import { SyncCard } from '@/components/SyncCard';
import { ReadingColumn, Spacing } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import {
  exportUserDataToJson,
  getDatabaseInfo,
  getDataCounts,
  getLastBackupAt,
  getSpeechSettings,
  getUiSettings,
  pickAndImportBackup,
  RestoreRefusedError,
  updateSpeechSettings,
  type DataCounts,
  type ImportResult,
} from '@/services/db';
import { loadExplain, useExplain } from '@/services/explain';
import { readProblems } from '@/services/problemLog';
import { shareLearningReport } from '@/services/shareLearningReport';
import { listSafetyCopies, restoreSafetyCopy, saveSafetyCopy, type SafetyCopy } from '@/services/safetyCopies';
import { pickAndMergeBackup } from '@/services/sync';
import { getWidgetStatus } from '@/services/widget';
import { notifyDataChanged } from '@/store/dataRevision';
import { useDisplayStore } from '@/store/displayStore';
import { type SpeechOptions } from '@/types/speech';
import { getInstalledVoices, setSpeechOptions } from '@/utils/speech';
import { japaneseVoices, type VoiceInfo } from '@/utils/voices';

const SAFETY_REASON_LABELS = { sync: 'before a sync', restore: 'before a restore', daily: 'daily' } as const;

const AI_SERVICES = [
  { id: 'openai', name: 'ChatGPT' },
  { id: 'claude', name: 'Claude' },
] as const;

const WIDGET_STATUS_TEXT = {
  ready: 'Ready to add',
  'no-app-group': 'No shared storage. Reinstall with SideStore and keep app extensions.',
  unavailable: 'Needs the installed app',
} as const;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function SettingsScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [busy, setBusy] = useState<BusyAction>(null);
  const [info, setInfo] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<DataCounts | null>(null);
  const [speech, setSpeech] = useState<SpeechOptions | null>(null);
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [reviewSettingsOpen, setReviewSettingsOpen] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null | undefined>(undefined);
  const aiService = useExplain((s) => AI_SERVICES.filter(({ id }) => s.keys[id]).map(({ name }) => name).join(', ') || 'Off');
  const [problems, setProblems] = useState(0);
  const refreshLastBackup = () =>
    getLastBackupAt()
      .then(setLastBackupAt)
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
      loadExplain().catch(() => undefined);
      setProblems(readProblems().length);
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

  const runLearningReportExport = async () => {
    setBusy('report');
    try {
      await shareLearningReport();
    } catch (error) {
      Alert.alert('Could not share learning report', errorMessage(error));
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
    Alert.alert('Restore backup?', 'Replaces current data after saving a safety copy. Older backups without translation edits keep the edits on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Choose file', style: 'destructive', onPress: () => void runImport() },
    ]);
  };

  /** Hidden on purpose, as the learner asked: held down, the last row opens the videos behind the songs. */
  const openReelVideos = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/reel-videos' as Href);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Section title="Reviews">
        <ListRow
          title="Review settings"
          detail="Daily limits, cards and retention"
          onPress={() => setReviewSettingsOpen(true)}
        />
      </Section>

      <Section
        title="Learning report"
        action={
          <InfoButton
            title="Learning report privacy"
            text="The last 14 days of learning activity are exported as JSON. It includes anonymized item results, grammar pattern IDs, and daily metrics. It does not include API keys, lyrics, or personal text. The report is built on this device and shared through the system share sheet."
          />
        }
      >
        <ListRow
          title={busy === 'report' ? 'Preparing report…' : 'Export learning report'}
          detail="Last 14 days · JSON"
          disabled={busy !== null}
          onPress={() => void runLearningReportExport()}
        />
      </Section>

      <SpeechSection speech={speech} voices={voices} onChange={changeSpeech} />

      <ListRow title="AI help" detail={aiService} onPress={() => router.push('/ai-help' as Href)} />

      <Section title="My words">
        <ListRow
          title="Browse and import"
          value={counts?.myWords.toLocaleString()}
          onPress={() => router.push(routes.myWords())}
        />
      </Section>

      <Section
        title="Widgets"
        action={
          <InfoButton
            title="Widgets"
            text="Long-press the Home Screen or Lock Screen, tap Edit, then Add Widget and search for KanjiApp. Without shared storage they can’t show your data; see docs/widgets.md."
          />
        }
      >
        <SettingRow name="Home and Lock Screen" note={WIDGET_STATUS_TEXT[getWidgetStatus()]} divider />
      </Section>

      <Section
        title="Sync & backups"
        action={
          <InfoButton
            title="Sync & backups"
            text={[
              'Progress lives only on your devices. Export saves a file to Files or iCloud Drive; do it regularly.',
              'Merge combines a file with your data like a sync: reviews from both count and the newer change wins.',
              'Restore replaces your data with the file.',
              'A safety copy is made before each sync and restore, and daily.',
            ]}
          />
        }
      >
        <View>
          <SyncCard />
          <OnigiReaderRows />
          <BackupRows
            busy={busy}
            lastBackupAt={lastBackupAt}
            onExport={() => void runExport()}
            onMerge={confirmMerge}
            onRestore={confirmImport}
            onSafetyCopies={openSafetyCopies}
          />
        </View>
      </Section>

      <YourData counts={counts} />
      <DictionaryData counts={counts} info={info} />

      <ListRow title="Problem log" value={problems || 'None'} onPress={() => router.push('/problem-log' as Href)} onLongPress={openReelVideos} />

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
      <ReviewSettingsSheet visible={reviewSettingsOpen} onClose={() => setReviewSettingsOpen(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
});
