import { useAudioPlayer } from 'expo-audio';
import { useRouter } from 'expo-router';
import { ChevronRight, MessageCircle, Mic, Play, Repeat, Share2, SkipForward, Sparkles, Volume2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { OptionSheet } from '@/components/OptionSheet';
import { LineNotes } from '@/components/speakingTest/LineNotes';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarSettings } from '@/services/db/grammar';
import {
  getDialogueLineWords,
  getDialogueSources,
  getDialogueSourceWords,
  getHeardReadings,
  getSpeakingWords,
  type DialogueLineWords,
  type DialogueSource,
  type DialogueSourceOption,
} from '@/services/db/speakingTest';
import {
  deviceDescription,
  generateFields,
  languageModelAvailability,
  legacyOnDevice,
  prepareRecognition,
  recognizeSpeech,
  recordSamples,
  renderSpeech,
  requestMicrophone,
  requestSpeechRecognition,
  type RecognitionEngine,
} from '@/services/nativeInput';
import { deleteFiles, shareRecordings, shareResultsText } from '@/services/speakingTest';
import { katakanaToHiragana } from '@/utils/kana';
import {
  DIALOGUE_FIELDS,
  DIALOGUE_OPTIONS,
  dialogueFromFields,
  dialoguePrompt,
  fitsContext,
  grammarAfter,
  grammarUpTo,
  pickDialogueWords,
  type DialogueLine,
  type DialogueSourceWord,
} from '@/utils/dialoguePrompt';
import { currentVoice, speakJapanese } from '@/utils/speech';
import { MODEL_ERRORS, modelErrorMessage } from '@/utils/talkChecks';
import {
  RECORD_WORDS,
  SPEAKING_TEST_MAX,
  SPEAKING_WORDS,
  chooseEngine,
  heardMatches,
  readingMatches,
  resultLabel,
  resultTimes,
  skippedResult,
  speakingSummary,
  speakingTally,
  type SpeakingResult,
  type SpeakingWord,
} from '@/utils/speakingTest';

/**
 * The speaking test (docs/speaking.md 3): a temporary screen, Settings → Speech → Speaking test, shown only when the
 * build has the native side. Record and play back (3.1), offline recognition (3.2), Apple's on-device model (3.3),
 * and sharing the recordings (3.4). Nothing it records outlives the screen.
 */

const RECORD_SECONDS = 5;
const LISTEN_SECONDS = 6;

const ENGINES: readonly { value: RecognitionEngine; label: string }[] = [
  { value: 'transcriber', label: 'SpeechTranscriber' },
  { value: 'legacy', label: 'SFSpeechRecognizer' },
];


const sourceKey = (source: DialogueSource) => (source.kind === 'mine' ? 'mine' : `list:${source.id}`);
const stampNow = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

interface Recorded {
  text: string;
  uri: string;
}

interface Dialogue {
  lines: DialogueLine[];
  words: DialogueLineWords[];
  raw: string;
  ms: number;
}

export default function SpeakingTestScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const player = useAudioPlayer(null);
  const files = useRef<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  // 3.1: record and play back.
  const [recordWord, setRecordWord] = useState(RECORD_WORDS[0].text);
  const [pickingWord, setPickingWord] = useState(false);
  const [recordings, setRecordings] = useState<Recorded[]>([]);
  const [recordNote, setRecordNote] = useState<string | null>(null);

  // 3.2: recognition.
  // SFSpeechRecognizer where it has on-device Japanese (it starts at once), else SpeechTranscriber; the learner can pick.
  const [engine, setEngine] = useState<RecognitionEngine>(() => chooseEngine(legacyOnDevice()));
  const [pickingEngine, setPickingEngine] = useState(false);
  const [results, setResults] = useState<SpeakingResult[]>([]);
  // Which words (the fixed list or the learner's) and how they are shown (the word, or its English to answer with it).
  const [testWords, setTestWords] = useState<{ key: string; name: string; words: readonly SpeakingWord[] }>({
    key: 'test',
    name: 'Test list',
    words: SPEAKING_WORDS,
  });
  const [pickingTestWords, setPickingTestWords] = useState(false);
  const [fromEnglish, setFromEnglish] = useState(false);
  const next = testWords.words[results.length] ?? null;

  // 3.3: the on-device model.
  const [modelState] = useState(languageModelAvailability);
  const [sources, setSources] = useState<DialogueSourceOption[]>([]);
  const [source, setSource] = useState<DialogueSource>({ kind: 'mine' });
  const [pickingSource, setPickingSource] = useState(false);
  const [lesson, setLesson] = useState<number | null>(null);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [modelNote, setModelNote] = useState<string | null>(null);

  useEffect(() => {
    getDialogueSources()
      .then((found) => {
        setSources(found);
        // My words when it has any, else the first list.
        const first = found.find((s) => s.wordCount > 0);
        if (first) setSource(first.source);
      })
      .catch(() => undefined);
    getGrammarSettings()
      .then((settings) => setLesson(settings.lesson))
      .catch(() => undefined);
    const made = files.current;
    return () => deleteFiles(made);
  }, []);

  // The engine's slow setup now, so the first Listen starts at once (a failure shows again on Listen).
  useEffect(() => {
    void prepareRecognition(engine);
  }, [engine]);

  const keep = (uri: string) => {
    files.current.push(uri);
  };

  const record = async () => {
    if (!(await requestMicrophone())) {
      setRecordNote('Allow the microphone in iOS Settings.');
      return;
    }
    setBusy('record');
    setRecordNote(null);
    const result = await recordSamples(RECORD_SECONDS);
    setBusy(null);
    if (!result.ok) {
      setRecordNote(result.message);
      return;
    }
    keep(result.uri);
    setRecordings((list) => [...list, { text: recordWord, uri: result.uri }]);
    setRecordNote(result.heardSpeech ? `${(result.durationMs / 1000).toFixed(1)} s` : 'Nothing heard.');
  };

  const mine = [...recordings].reverse().find((r) => r.text === recordWord) ?? null;
  // Plays a file and resolves when it ends (or after maxMs, should the end never be reported).
  const playToEnd = (uri: string, maxMs = 15000) =>
    new Promise<void>((resolve) => {
      let settled = false;
      const sub = player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) done();
      });
      const timer = setTimeout(done, maxMs);
      function done() {
        if (settled) return;
        settled = true;
        sub.remove();
        clearTimeout(timer);
        resolve();
      }
      player.replace({ uri });
      void player.seekTo(0);
      player.play();
    });

  // Repeat after me (docs/speaking.md 4.1): the voice says it, the learner says it, then both play back to back.
  const repeatAfterMe = async () => {
    if (!(await requestMicrophone())) {
      setRecordNote('Allow the microphone in iOS Settings.');
      return;
    }
    setBusy('repeat');
    try {
      const voice = currentVoice();
      const rendered = await renderSpeech(recordWord, voice.identifier, voice.rate);
      if (!rendered.ok) {
        setRecordNote(rendered.message);
        return;
      }
      keep(rendered.uri);
      setRecordNote('Listen…');
      await playToEnd(rendered.uri);
      setRecordNote('Your turn…');
      const result = await recordSamples(RECORD_SECONDS);
      if (!result.ok) {
        setRecordNote(result.message);
        return;
      }
      keep(result.uri);
      setRecordings((list) => [...list, { text: recordWord, uri: result.uri }]);
      if (!result.heardSpeech) {
        setRecordNote('Nothing heard.');
        return;
      }
      setRecordNote('The voice, then you');
      await playToEnd(rendered.uri);
      await playToEnd(result.uri);
      setRecordNote(`${(result.durationMs / 1000).toFixed(1)} s`);
    } finally {
      setBusy(null);
    }
  };

  const playMine = () => {
    if (!mine) return;
    player.replace({ uri: mine.uri });
    void player.seekTo(0);
    player.play();
  };

  const listen = async () => {
    if (!next) return;
    if (!(await requestMicrophone()) || !(await requestSpeechRecognition())) {
      Alert.alert('Microphone and speech recognition', 'Allow both in iOS Settings → KanjiApp.');
      return;
    }
    setBusy('listen');
    const heard = await recognizeSpeech(LISTEN_SECONDS, engine);
    let result: SpeakingResult;
    if (heard.ok) {
      const spelled = heardMatches(next, heard.transcript, heard.alternatives);
      const sounded =
        !spelled && readingMatches(next, await getHeardReadings([heard.transcript, ...heard.alternatives]).catch(() => []));
      result = {
        word: next,
        heard: heard.transcript,
        alternatives: heard.alternatives,
        ms: heard.ms,
        startMs: heard.startMs ?? null,
        matched: spelled || sounded,
        ...(sounded ? { byReading: true as const } : {}),
      };
    } else {
      result = { word: next, heard: null, alternatives: [], ms: null, matched: false, error: `${heard.error}: ${heard.message}` };
    }
    setBusy(null);
    setResults((list) => [...list, result]);
  };

  const chooseTestWords = async (key: string) => {
    setResults([]);
    if (key === 'test') {
      setTestWords({ key, name: 'Test list', words: SPEAKING_WORDS });
      return;
    }
    const found = sources.find((s) => sourceKey(s.source) === key);
    if (!found) return;
    const words = await getSpeakingWords(found.source).catch(() => []);
    setTestWords({ key, name: found.name, words });
  };

  const skip = () => {
    if (next) setResults((list) => [...list, skippedResult(next)]);
  };

  const shareResults = async () => {
    const text = speakingSummary({
      engine: ENGINES.find((e) => e.value === engine)?.label ?? engine,
      device: deviceDescription(),
      date: new Date().toISOString().slice(0, 10),
      setup: `${testWords.name}${fromEnglish ? ' · English → Japanese' : ''}`,
      results,
    });
    try {
      keep(await shareResultsText(text, stampNow()));
    } catch (error) {
      Alert.alert('Couldn’t share', error instanceof Error ? error.message : String(error));
    }
  };

  const writeDialogue = async () => {
    setBusy('model');
    setModelNote(null);
    try {
      const words: DialogueSourceWord[] = pickDialogueWords(await getDialogueSourceWords(source));
      if (words.length === 0) {
        setModelNote('No words in this source.');
        return;
      }
      const request = dialoguePrompt(
        words.map((w) => w.form),
        grammarUpTo(lesson),
        grammarAfter(lesson),
      );
      if (!fitsContext(request, DIALOGUE_FIELDS, DIALOGUE_OPTIONS)) {
        setModelNote('The prompt is too long for the model.');
        return;
      }
      const answer = await generateFields(request.instructions, request.prompt, DIALOGUE_FIELDS, DIALOGUE_OPTIONS);
      if (!answer.ok) {
        setModelNote(modelErrorMessage(answer));
        return;
      }
      const items = Array.isArray(answer.fields.lines) ? answer.fields.lines.filter((l): l is string => typeof l === 'string') : [];
      const lines = dialogueFromFields(items);
      const lineWords = await getDialogueLineWords(lines.map((l) => l.text), words);
      setDialogue({ lines, words: lineWords, raw: items.join('\n'), ms: answer.ms });
    } catch (error) {
      setModelNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const shareFiles = async () => {
    setBusy('share');
    try {
      const voice = currentVoice();
      const named: { name: string; uri: string }[] = recordings.map((r, i) => ({
        name: `${String(i + 1).padStart(2, '0')} ${r.text} mine.wav`,
        uri: r.uri,
      }));
      for (const text of [...new Set(recordings.map((r) => r.text))]) {
        const rendered = await renderSpeech(text, voice.identifier, voice.rate);
        if (rendered.ok) {
          keep(rendered.uri);
          named.push({ name: `${text} voice.wav`, uri: rendered.uri });
        }
      }
      keep(await shareRecordings(named, stampNow()));
    } catch (error) {
      Alert.alert('Couldn’t share', error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const sourceName = sources.find((s) => sourceKey(s.source) === sourceKey(source))?.name ?? 'My words';
  const last = results[results.length - 1] ?? null;
  const modelReady = modelState === 'available';
  const textStyle = [styles.body, { color: colors.text }];
  const noteStyle = [styles.note, { color: colors.textSecondary }];

  return (
    <>
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
        <Section title="Record">
          <SettingRow name="Word" onPress={() => setPickingWord(true)} disabled={busy !== null}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{recordWord}</Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
          <View style={styles.buttons}>
            <FilledButton label="Hear it" icon={Volume2} variant="outline" size="small" onPress={() => void speakJapanese(recordWord)} />
            <FilledButton
              label={busy === 'record' ? 'Listening…' : 'Record'}
              icon={Mic}
              variant="outline"
              size="small"
              disabled={busy !== null}
              onPress={() => void record()}
            />
            <FilledButton label="Play mine" icon={Play} variant="outline" size="small" disabled={!mine || busy !== null} onPress={playMine} />
            <FilledButton
              label={busy === 'repeat' ? 'Repeating…' : 'Repeat after me'}
              icon={Repeat}
              variant="outline"
              size="small"
              disabled={busy !== null}
              onPress={() => void repeatAfterMe()}
            />
          </View>
          {recordNote ? <Text style={noteStyle}>{recordNote}</Text> : null}
        </Section>

        <Section title="Recognition">
          <SettingRow name="Engine" onPress={() => setPickingEngine(true)} disabled={busy !== null}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{ENGINES.find((e) => e.value === engine)?.label}</Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
          <SettingRow name="Words" onPress={() => setPickingTestWords(true)} disabled={busy !== null}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{testWords.name}</Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
          <SettingRow name="Show" onPress={() => setFromEnglish((on) => !on)} disabled={busy !== null}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{fromEnglish ? 'English' : 'Japanese'}</Text>
          </SettingRow>
          {next ? (
            <View style={styles.prompt}>
              <Text style={noteStyle}>
                Say · {results.length + 1} of {testWords.words.length}
              </Text>
              {fromEnglish ? (
                <Text style={[styles.sayEnglish, { color: colors.text }]}>{next.english}</Text>
              ) : (
                <>
                  <Text style={[styles.say, { color: colors.text }]}>{next.text}</Text>
                  <Text style={noteStyle}>
                    {next.reading !== katakanaToHiragana(next.text) ? `${next.reading} · ` : ''}
                    {next.english}
                  </Text>
                </>
              )}
              <View style={styles.buttons}>
                <FilledButton
                  label={busy === 'listen' ? 'Listening…' : 'Listen'}
                  icon={Mic}
                  disabled={busy !== null}
                  onPress={() => void listen()}
                />
                <FilledButton label="Skip" icon={SkipForward} variant="outline" disabled={busy !== null} onPress={skip} />
              </View>
            </View>
          ) : null}
          {last && last.skipped ? (
            <Text style={noteStyle} accessibilityLiveRegion="polite">
              {last.word.text} · skipped
            </Text>
          ) : last ? (
            <Text style={textStyle} accessibilityLiveRegion="polite">
              {fromEnglish ? `${last.word.english} · ` : ''}
              {last.word.text} → {last.heard === null ? last.error : last.heard || '(nothing)'}
              {resultTimes(last)} ·{' '}
              <Text style={{ color: last.matched ? colors.sageText : colors.vermilionText }}>{last.matched ? 'Match' : 'Miss'}</Text>
              {last.byReading ? <Text style={{ color: colors.textSecondary }}> by reading</Text> : null}
            </Text>
          ) : testWords.words.length === 0 ? (
            <Text style={noteStyle}>No words here.</Text>
          ) : null}
          {results.length > 0 ? (
            <>
              <Text style={[noteStyle, styles.tabular]}>{speakingTally(results)}</Text>
              <View style={styles.list}>
                {results.slice(0, -1).map((r, i) => (
                  <Text key={i} style={noteStyle}>
                    {r.skipped ? `${r.word.text} · skipped` : `${r.word.text} → ${r.heard === null ? 'failed' : r.heard || '(nothing)'} · ${resultLabel(r)}`}
                  </Text>
                ))}
              </View>
              <View style={styles.buttons}>
                <FilledButton label="Share results" icon={Share2} variant="outline" size="small" disabled={busy !== null} onPress={() => void shareResults()} />
                <FilledButton label="Start again" variant="outline" size="small" disabled={busy !== null} onPress={() => setResults([])} />
              </View>
            </>
          ) : null}
        </Section>

        <Section title="On-device model">
          {modelReady ? null : <Text style={noteStyle}>{MODEL_ERRORS[modelState] ?? modelState}</Text>}
          <SettingRow name="Words" onPress={() => setPickingSource(true)} disabled={busy !== null || sources.length === 0}>
            <Text style={[styles.value, { color: colors.indigoText }]} numberOfLines={1}>
              {sourceName}
            </Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
          <SettingRow name="Grammar">
            <Text style={[styles.value, { color: colors.textSecondary }]}>{lesson === null ? 'Basic N5' : `Up to lesson ${lesson}`}</Text>
          </SettingRow>
          <View style={styles.buttons}>
            <FilledButton
              label={busy === 'model' ? 'Writing…' : 'Write a dialogue'}
              icon={Sparkles}
              variant="outline"
              size="small"
              disabled={!modelReady || busy !== null}
              onPress={() => void writeDialogue()}
            />
            <FilledButton
              label="Talk"
              icon={MessageCircle}
              variant="outline"
              size="small"
              disabled={!modelReady || busy !== null}
              onPress={() => router.push({ pathname: '/speaking-test/talk' })}
            />
          </View>
          {modelNote ? <Text style={noteStyle}>{modelNote}</Text> : null}
          {dialogue ? (
            <View style={styles.list}>
              <Text style={[noteStyle, styles.tabular]}>{(dialogue.ms / 1000).toFixed(1)} s</Text>
              {dialogue.lines.length === 0 ? <Text style={textStyle}>{dialogue.raw}</Text> : null}
              {dialogue.lines.map((line, i) => {
                const words = dialogue.words[i];
                return (
                  <View key={i} style={styles.lineRow}>
                    <Pressable
                      onPress={() => router.push({ pathname: '/speaking-test/breakdown', params: { text: line.text }})}
                      accessibilityRole="button"
                      accessibilityLabel={`${line.speaker ? `${line.speaker}: ` : ''}${line.text}, open breakdown`}
                      style={({ pressed }) => [styles.line, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                    >
                      {line.speaker ? <Text style={noteStyle}>{line.speaker}</Text> : null}
                      {words && words.furigana.length > 0 ? (
                        <RubyText segments={words.furigana} fontSize={Type.lg} />
                      ) : (
                        <Text style={[styles.lineText, { color: colors.text }]}>{line.text}</Text>
                      )}
                      {words ? <LineNotes words={words} lesson={lesson} /> : null}
                    </Pressable>
                    <AudioButton text={line.text} box={44} label="Hear this line" />
                  </View>
                );
              })}
            </View>
          ) : null}
        </Section>

        <Section title="Recordings">
          <Text style={[noteStyle, styles.tabular]}>
            {recordings.length === 1 ? '1 recording' : `${recordings.length} recordings`}
          </Text>
          <FilledButton
            label={busy === 'share' ? 'Preparing…' : 'Share recordings'}
            icon={Share2}
            variant="outline"
            disabled={recordings.length === 0 || busy !== null}
            onPress={() => void shareFiles()}
          />
        </Section>
      </ScrollView>

      <OptionSheet
        visible={pickingWord}
        title="Word"
        options={SPEAKING_WORDS.map((w) => ({ value: w.text, label: `${w.text} · ${w.english}` }))}
        selected={recordWord}
        onSelect={setRecordWord}
        onClose={() => setPickingWord(false)}
      />
      <OptionSheet
        visible={pickingTestWords}
        title="Words"
        options={[
          { value: 'test', label: `Test list · ${SPEAKING_WORDS.length}` },
          ...sources.map((s) => ({ value: sourceKey(s.source), label: `${s.name} · ${Math.min(s.wordCount, SPEAKING_TEST_MAX)}` })),
        ]}
        selected={testWords.key}
        onSelect={(key) => void chooseTestWords(key)}
        onClose={() => setPickingTestWords(false)}
      />
      <OptionSheet
        visible={pickingEngine}
        title="Engine"
        options={ENGINES}
        selected={engine}
        onSelect={setEngine}
        onClose={() => setPickingEngine(false)}
      />
      <OptionSheet
        visible={pickingSource}
        title="Words"
        options={sources.map((s) => ({ value: sourceKey(s.source), label: `${s.name} · ${s.wordCount}` }))}
        selected={sourceKey(source)}
        onSelect={(key) => {
          const found = sources.find((s) => sourceKey(s.source) === key);
          if (found) setSource(found.source);
        }}
        onClose={() => setPickingSource(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  value: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  prompt: {
    gap: Spacing.sm,
  },
  say: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    lineHeight: 36,
  },
  sayEnglish: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    lineHeight: 28,
  },
  body: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  list: {
    gap: Spacing.sm,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  line: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    gap: 2,
  },
  lineText: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 25,
  },
});
