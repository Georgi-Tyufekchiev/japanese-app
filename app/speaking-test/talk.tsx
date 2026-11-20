import { ChevronRight, LifeBuoy, Mic, Send, Share2, Sparkles, Turtle } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { OptionSheet } from '@/components/OptionSheet';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { LineNotes } from '@/components/speakingTest/LineNotes';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarSettings } from '@/services/db/grammar';
import {
  getDialogueLineWords,
  getDialogueSources,
  getDialogueSourceWords,
  type DialogueLineWords,
  type DialogueSource,
  type DialogueSourceOption,
} from '@/services/db/speakingTest';
import { generateText, recognizeSpeech, requestMicrophone, requestSpeechRecognition } from '@/services/nativeInput';
import { deleteFiles, shareResultsText } from '@/services/speakingTest';
import {
  grammarUpTo,
  patternName,
  pickDialogueWords,
  talkHelpPrompt,
  talkPrompt,
  talkReply,
  type DialogueSourceWord,
  type TalkTurn,
} from '@/utils/dialoguePrompt';
import { getPattern } from '@/utils/grammarPatterns';
import { speakJapanese } from '@/utils/speech';

/**
 * The speaking test's conversation (docs/speaking.md 4.3, tried early): Apple's on-device model talks around the
 * learner's words, the learner answers by voice or by typing, and sees what was heard before sending it. Temporary,
 * like the rest of the test; nothing is kept once the screen closes.
 */

const LISTEN_SECONDS = 10;

/** How much slower the turtle button plays a line. */
const SLOWER = 0.7;

interface Line extends TalkTurn {
  /** Furigana, words used, words not yet met and grammar (the learner's lines too, once sent). */
  words?: DialogueLineWords;
  /** How long the model took, for the partner's lines. */
  ms?: number;
}

const sourceKey = (source: DialogueSource) => (source.kind === 'mine' ? 'mine' : `list:${source.id}`);
const stampNow = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

export default function TalkTestScreen() {
  const { colors } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const files = useRef<string[]>([]);
  const [sources, setSources] = useState<DialogueSourceOption[]>([]);
  const [source, setSource] = useState<DialogueSource>({ kind: 'mine' });
  const [picking, setPicking] = useState(false);
  const [lesson, setLesson] = useState<number | null>(null);
  const [words, setWords] = useState<DialogueSourceWord[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<'model' | 'listen' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ended, setEnded] = useState<DialogueLineWords[] | null>(null);
  // A pattern to aim at (or none), and the help line the model suggested for the learner.
  const [targetId, setTargetId] = useState<string>('none');
  const [pickingTarget, setPickingTarget] = useState(false);
  const [help, setHelp] = useState<{ text: string; words: DialogueLineWords | undefined } | null>(null);
  const target = targetId === 'none' ? null : (getPattern(targetId) ?? null);

  useEffect(() => {
    getDialogueSources()
      .then((found) => {
        setSources(found);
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

  const partnerTurn = async (turns: readonly Line[], using: readonly DialogueSourceWord[]) => {
    setBusy('model');
    setNote(null);
    try {
      const { instructions, prompt } = talkPrompt(
        using.map((w) => w.form),
        grammarUpTo(lesson),
        turns.map(({ by, text }) => ({ by, text })),
        target,
      );
      const answer = await generateText(instructions, prompt);
      if (!answer.ok) {
        setNote(answer.message);
        return;
      }
      setHelp(null);
      const text = talkReply(answer.text);
      if (!text) {
        setNote(`No Japanese in the answer: ${answer.text}`);
        return;
      }
      const [lineWords] = await getDialogueLineWords([text], using);
      setLines([...turns, { by: 'partner', text, words: lineWords, ms: answer.ms }]);
      void speakJapanese(text);
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const start = async () => {
    const using = pickDialogueWords(await getDialogueSourceWords(source).catch(() => []));
    setWords(using);
    setLines([]);
    setEnded(null);
    setDraft('');
    setHelp(null);
    await partnerTurn([], using);
  };

  const listen = async () => {
    if (!(await requestMicrophone()) || !(await requestSpeechRecognition())) {
      Alert.alert('Microphone and speech recognition', 'Allow both in iOS Settings → KanjiApp.');
      return;
    }
    setBusy('listen');
    const heard = await recognizeSpeech(LISTEN_SECONDS, 'transcriber');
    setBusy(null);
    if (!heard.ok) {
      setNote(heard.message);
      return;
    }
    if (!heard.transcript.trim()) {
      setNote('Nothing heard.');
      return;
    }
    setNote(null);
    setDraft((before) => (before.trim() ? `${before.trim()} ${heard.transcript}` : heard.transcript));
  };

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    setHelp(null);
    const [lineWords] = await getDialogueLineWords([text], words).catch(() => []);
    const turns: Line[] = [...lines, { by: 'learner', text, words: lineWords }];
    setLines(turns);
    await partnerTurn(turns, words);
  };

  // A line the learner could say back; they say it themselves (Speak), it is never sent for them.
  const askHelp = async () => {
    setBusy('model');
    setNote(null);
    try {
      const { instructions, prompt } = talkHelpPrompt(
        words.map((w) => w.form),
        grammarUpTo(lesson),
        lines.map(({ by, text }) => ({ by, text })),
        target,
      );
      const answer = await generateText(instructions, prompt);
      const text = answer.ok ? talkReply(answer.text) : null;
      if (!text) {
        setNote(answer.ok ? `No Japanese in the answer: ${answer.text}` : answer.message);
        return;
      }
      const [lineWords] = await getDialogueLineWords([text], words).catch(() => []);
      setHelp({ text, words: lineWords });
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const end = async () => {
    const said = await getDialogueLineWords(lines.map((l) => l.text), words).catch(() => []);
    setEnded(said);
  };

  const share = async () => {
    const times = lines.flatMap((l) => (l.ms !== undefined ? [l.ms] : []));
    const text = [
      `KanjiApp talk test · ${new Date().toISOString().slice(0, 10)}`,
      `Words: ${sources.find((s) => sourceKey(s.source) === sourceKey(source))?.name ?? 'My words'} · ${words.map((w) => w.form).join('、')}`,
      `Lesson: ${lesson ?? 'none'}${target ? ` · target ${patternName(target)}` : ''}`,
      times.length > 0 ? `Model: ${times.map((ms) => (ms / 1000).toFixed(1)).join(' / ')} s` : '',
      '',
      ...lines.map((l) => {
        const unmet = l.words && l.words.unmet.length > 0 ? `  [new: ${l.words.unmet.join(' · ')}]` : '';
        const grammar = l.words && l.words.patterns.length > 0 ? `  [grammar: ${l.words.patterns.map((g) => g.name).join(' · ')}]` : '';
        const extra = unmet + grammar;
        return `${l.by === 'partner' ? 'Partner' : 'Me'}: ${l.text}${extra}`;
      }),
    ].join('\n');
    try {
      files.current.push(await shareResultsText(`${text}\n`, stampNow(), 'talk-test'));
    } catch (error) {
      Alert.alert('Couldn’t share', error instanceof Error ? error.message : String(error));
    }
  };

  const noteStyle = [styles.note, { color: colors.textSecondary }];
  const sourceName = sources.find((s) => sourceKey(s.source) === sourceKey(source))?.name ?? 'My words';
  const started = lines.length > 0;
  const used = ended ? [...new Set(ended.flatMap((w) => w.used))] : [];
  const targetCount = (by: Line['by']) =>
    target ? lines.filter((l) => l.by === by && l.words?.patterns.some((g) => g.id === target.id)).length : 0;
  const targetOptions = [
    { value: 'none', label: 'None' },
    ...grammarUpTo(lesson).map((g) => ({ value: g.id, label: `${patternName(g)} · ${g.meaning}` })),
  ];
  const learnerUsed = ended ? [...new Set(ended.flatMap((w, i) => (lines[i]?.by === 'learner' ? w.used : [])))] : [];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior="padding" keyboardVerticalOffset={100}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        <SettingRow name="Words" onPress={() => setPicking(true)} disabled={busy !== null}>
          <Text style={[styles.value, { color: colors.indigoText }]}>{sourceName}</Text>
          <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
        </SettingRow>
        <SettingRow name="Aim at" onPress={() => setPickingTarget(true)} disabled={busy !== null}>
          <Text style={[styles.value, { color: colors.indigoText }]}>{target ? patternName(target) : 'None'}</Text>
          <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
        </SettingRow>

        <View style={styles.script}>
          {lines.map((line, i) => (
            <View key={i} style={styles.line}>
              <Text style={[styles.speaker, { color: line.by === 'partner' ? colors.indigoText : colors.text }]}>
                {line.by === 'partner' ? 'Partner' : 'You'}
              </Text>
              <View style={styles.lineRow}>
                <View style={styles.lineBody}>
                  {line.by === 'partner' && line.words && line.words.furigana.length > 0 ? (
                    <RubyText segments={line.words.furigana} fontSize={Type.lg} />
                  ) : (
                    <Text style={[styles.lineText, { color: colors.text }]}>{line.text}</Text>
                  )}
                  {line.words ? (
                    <LineNotes words={line.words} lesson={lesson} targetId={target?.id ?? null} hideUsed={line.by === 'learner'} />
                  ) : null}
                  {line.ms !== undefined ? <Text style={[noteStyle, styles.tabular]}>{(line.ms / 1000).toFixed(1)} s</Text> : null}
                </View>
                {line.by === 'partner' ? (
                  <>
                    <SlowerButton text={line.text} />
                    <AudioButton text={line.text} box={44} label="Hear this line" />
                  </>
                ) : null}
              </View>
            </View>
          ))}
          {help ? (
            <View style={[styles.help, { borderColor: colors.amber }]}>
              <Text style={[styles.speaker, { color: colors.amberText }]}>You could say</Text>
              <View style={styles.lineRow}>
                <View style={styles.lineBody}>
                  {help.words && help.words.furigana.length > 0 ? (
                    <RubyText segments={help.words.furigana} fontSize={Type.lg} />
                  ) : (
                    <Text style={[styles.lineText, { color: colors.text }]}>{help.text}</Text>
                  )}
                </View>
                <SlowerButton text={help.text} />
                <AudioButton text={help.text} box={44} label="Hear the suggestion" />
              </View>
            </View>
          ) : null}
          {busy === 'model' ? <Text style={noteStyle}>Thinking…</Text> : null}
          {note ? (
            <Text style={noteStyle} accessibilityLiveRegion="polite">
              {note}
            </Text>
          ) : null}
        </View>

        {ended ? (
          <Section title="This conversation">
            <Text style={[styles.body, { color: colors.text }]}>
              {used.length > 0 ? `Words used: ${used.join(' · ')}` : 'None of the words came up.'}
            </Text>
            <Text style={noteStyle}>{learnerUsed.length > 0 ? `You said ${learnerUsed.join(' · ')}` : 'You used none of them.'}</Text>
            {target ? (
              <Text style={noteStyle}>
                {patternName(target)}: partner {targetCount('partner')} · you {targetCount('learner')}
              </Text>
            ) : null}
            <View style={styles.buttons}>
              <FilledButton label="Share" icon={Share2} variant="outline" size="small" onPress={() => void share()} />
              <FilledButton label="Talk again" variant="outline" size="small" onPress={() => void start()} />
            </View>
          </Section>
        ) : !started ? (
          <FilledButton
            label={busy === 'model' ? 'Starting…' : 'Start talking'}
            icon={Sparkles}
            disabled={busy !== null}
            onPress={() => void start()}
          />
        ) : (
          <View style={styles.composer}>
            <View style={[styles.inputBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Speak or type"
                placeholderTextColor={colors.textSecondary}
                multiline
                style={[styles.input, { color: colors.text }]}
                accessibilityLabel="Your answer"
              />
            </View>
            <View style={styles.buttons}>
              <FilledButton
                label={busy === 'listen' ? 'Listening…' : 'Speak'}
                icon={Mic}
                disabled={busy !== null}
                onPress={() => void listen()}
              />
              <FilledButton label="Send" icon={Send} variant="outline" disabled={busy !== null || !draft.trim()} onPress={() => void send()} />
              <FilledButton label="Help" icon={LifeBuoy} variant="outline" disabled={busy !== null} onPress={() => void askHelp()} />
              {lines[lines.length - 1]?.by === 'learner' && busy === null ? (
                <FilledButton label="Ask again" variant="outline" onPress={() => void partnerTurn(lines, words)} />
              ) : null}
              <FilledButton label="End" variant="outline" disabled={busy !== null} onPress={() => void end()} />
            </View>
          </View>
        )}
      </ScrollView>

      <OptionSheet
        visible={picking}
        title="Words"
        options={sources.map((s) => ({ value: sourceKey(s.source), label: `${s.name} · ${s.wordCount}` }))}
        selected={sourceKey(source)}
        onSelect={(key) => {
          const found = sources.find((s) => sourceKey(s.source) === key);
          if (found) setSource(found.source);
        }}
        onClose={() => setPicking(false)}
      />
      <OptionSheet
        visible={pickingTarget}
        title="Aim at"
        options={targetOptions}
        selected={targetId}
        onSelect={setTargetId}
        onClose={() => setPickingTarget(false)}
      />
    </KeyboardAvoidingView>
  );
}

/** Plays a line more slowly, for when the normal speed is too fast to follow. */
function SlowerButton({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => void speakJapanese(text, { slower: SLOWER })}
      accessibilityRole="button"
      accessibilityLabel="Hear it slower"
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Turtle color={colors.indigo} size={IconSize.lg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  script: {
    gap: Spacing.lg,
  },
  line: {
    gap: Spacing.xs,
  },
  speaker: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  lineBody: {
    flex: 1,
    gap: 2,
  },
  lineText: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 25,
  },
  help: {
    gap: Spacing.xs,
    borderLeftWidth: 2,
    paddingLeft: Spacing.sm,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composer: {
    gap: Spacing.sm,
  },
  inputBox: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  input: {
    minHeight: 56,
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
    textAlignVertical: 'top',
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
});
