import { useFocusEffect } from 'expo-router';
import { Download, Upload, Volume2 } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { OptionSheet } from '@/components/OptionSheet';
import { Stepper } from '@/components/Stepper';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  exportUserDataToJson,
  getDatabaseInfo,
  getDataCounts,
  getSpeechSettings,
  getUiSettings,
  pickAndImportBackup,
  updateSpeechSettings,
  type DataCounts,
} from '@/services/db';
import { SPEECH_PITCH_RANGE, SPEECH_RATE_RANGE, type SpeechOptions } from '@/types/speech';
import { backupAgeText } from '@/utils/backupReminder';
import { getInstalledVoices, setSpeechOptions, speakJapanese } from '@/utils/speech';
import { japaneseVoices, resolveVoice, voiceLabel, type VoiceInfo } from '@/utils/voices';

type BusyAction = 'export' | 'import' | null;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function SettingsScreen() {
  const { colors } = useTheme();
  const [busy, setBusy] = useState<BusyAction>(null);
  const [info, setInfo] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<DataCounts | null>(null);
  const [speech, setSpeech] = useState<SpeechOptions | null>(null);
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [pickingVoice, setPickingVoice] = useState(false);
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

  const runImport = async () => {
    setBusy('import');
    try {
      const result = await pickAndImportBackup();
      if (!result) return;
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
      const skipped =
        result.unknownLiterals.length > 0
          ? `\n\nSkipped ${result.unknownLiterals.length} kanji not in this dictionary: ${result.unknownLiterals.join('')}`
          : '';
      Alert.alert(
        'Backup restored',
        `${result.leitner} Leitner levels, ${result.srsCards} flashcards, ${result.reviewLog} reviews, ` +
          `${result.customSentences} sentences, ${result.customLists} lists, ${result.kanjiNotes} kanji notes and ` +
          `${result.wordNotes} word notes restored.${skipped}`,
      );
    } catch (error) {
      Alert.alert('Import failed', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const confirmImport = () => {
    Alert.alert('Restore backup?', 'All current progress, sentences and lists will be replaced by the backup.', [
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
    ['Tanaka corpus', info.source_tanaka],
  ];

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Card title="Backup">
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Expo Go can reset its storage. Export your progress to Files or iCloud Drive regularly.
        </Text>
        <ActionButton
          label="Export progress"
          icon={<Download color={colors.indigo} size={18} />}
          busy={busy === 'export'}
          disabled={busy !== null}
          onPress={() => void runExport()}
        />
        {lastBackupAt !== undefined ? (
          <Text style={[styles.body, { color: colors.textSecondary }]}>{backupAgeText(lastBackupAt, new Date())}</Text>
        ) : null}
        <ActionButton
          label="Restore from backup"
          icon={<Upload color={colors.indigo} size={18} />}
          busy={busy === 'import'}
          disabled={busy !== null}
          onPress={confirmImport}
        />
      </Card>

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
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={[styles.settingName, { color: colors.text }]}>Auto-play in reviews</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Say the word when a writing review starts a kanji and when a flashcard turns over.
            </Text>
          </View>
          <Switch
            value={speech?.autoPlay ?? true}
            onValueChange={(autoPlay) => changeSpeech({ autoPlay })}
            disabled={!speech}
            trackColor={{ true: colors.indigo }}
          />
        </View>
        <View style={styles.settingRow}>
          <Text style={[styles.settingName, { color: colors.text }]}>Speed</Text>
          <Stepper
            value={speech?.rate ?? null}
            min={SPEECH_RATE_RANGE[0]}
            max={SPEECH_RATE_RANGE[1]}
            step={0.1}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(rate) => changeSpeech({ rate })}
            label="speech speed"
          />
        </View>
        <View style={styles.settingRow}>
          <Text style={[styles.settingName, { color: colors.text }]}>Pitch</Text>
          <Stepper
            value={speech?.pitch ?? null}
            min={SPEECH_PITCH_RANGE[0]}
            max={SPEECH_PITCH_RANGE[1]}
            step={0.1}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(pitch) => changeSpeech({ pitch })}
            label="speech pitch"
          />
        </View>
        <Pressable
          onPress={() => setPickingVoice(true)}
          disabled={!speech || voices.length === 0}
          accessibilityRole="button"
          style={styles.settingRow}
        >
          <Text style={[styles.settingName, { color: colors.text }]}>Voice</Text>
          <Text style={[styles.voiceValue, { color: colors.indigo }]} numberOfLines={1}>
            {voices.length === 0
              ? 'System default'
              : `${speech?.voice ? '' : 'Auto: '}${voiceLabel(resolveVoice(voices, speech?.voice ?? null) ?? voices[0])}`}
          </Text>
        </Pressable>
        {voices.every((v) => !/premium|enhanced/i.test(v.identifier) && v.quality !== 'Enhanced') ? (
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Only the basic Japanese voice is installed, which sounds robotic. For a natural voice, download Kyoko or
            Otoya (Enhanced or Premium, free) in iOS Settings → Accessibility → Spoken Content → Voices → Japanese,
            then restart the app.
          </Text>
        ) : null}
        <ActionButton
          label="Test: 日本語を勉強しています"
          icon={<Volume2 color={colors.indigo} size={18} />}
          busy={false}
          disabled={false}
          onPress={() => void speakJapanese('日本語を勉強しています')}
        />
      </Card>

      <Card title="Your data">
        {counts ? (
          (
            [
              ['Flashcards', counts.flashcards],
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
          (CC BY-SA 4.0). Example sentences from the Tanaka Corpus via Tatoeba (CC BY 2.0 FR). JLPT levels from
          kanji-data (MIT). Synonyms and antonyms from the Japanese WordNet (© NICT, WordNet license) with English
          definitions from CILI (CC BY 4.0).
        </Text>
      </Card>
    </ScrollView>
  );
}

interface ActionButtonProps {
  label: string;
  icon: ReactNode;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}

function ActionButton({ label, icon, busy, disabled, onPress }: ActionButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      style={({ pressed }) => [
        styles.button,
        { borderColor: colors.border, opacity: disabled && !busy ? 0.5 : pressed ? 0.6 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={colors.indigo} /> : icon}
      <Text style={[styles.buttonLabel, { color: colors.indigo }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  buttonLabel: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '500',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  settingName: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
  settingText: {
    flex: 1,
    gap: 2,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
  voiceValue: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  infoLabel: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  infoValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  attribution: {
    marginTop: Spacing.sm,
    fontFamily: Fonts.latin,
    fontSize: 11,
    lineHeight: 16,
  },
});
