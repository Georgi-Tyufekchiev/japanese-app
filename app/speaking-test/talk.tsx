import { ChevronRight, LifeBuoy, Send, Share2, Sparkles, Turtle } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { OptionSheet } from '@/components/OptionSheet';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { LineNotes } from '@/components/speakingTest/LineNotes';
import { VoiceButton } from '@/components/VoiceButton';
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
import {
  converse,
  endConversation,
  generateFields,
  startConversation,
  type ModelAnswer,
} from '@/services/nativeInput';
import { shareResultsText } from '@/services/speakingTest';
import { canStopListening, deleteRecordings, deviceEngine, prepareRecognition, recognizeSpeech, requestVoice, stopListening } from '@/services/voice';
import {
  grammarAfter,
  grammarUpTo,
  HELP_OPTIONS,
  helpFields,
  helpLine,
  partnerLine,
  patternName,
  pickDialogueWords,
  pickTalkTopic,
  TALK_OPTIONS,
  TALK_TOPICS,
  talkFields,
  talkHelpPrompt,
  talkInstructions,
  talkOpening,
  talkResumePrompt,
  talkRetryPrompt,
  talkTurnPrompt,
  type DialogueSourceWord,
  type TalkLanguage,
  type TalkTopic,
  type TalkTurn,
} from '@/utils/dialoguePrompt';
import { getPattern } from '@/utils/grammarPatterns';
import { speakJapanese } from '@/utils/speech';
import { attemptsNote, modelErrorMessage, problemLabel, replyProblems, TALK_RETRIES, type ReplyProblem } from '@/utils/talkChecks';

/**
 * The speaking test's conversation (docs/speaking.md 4.3, tried early): Apple's on-device model talks around the
 * learner's words in one session that keeps the conversation, the code checks each of its turns (and asks again when
 * one fails), and the learner answers by voice or by typing, seeing what was heard before sending it. Temporary,
 * like the rest of the test; nothing is kept once the screen closes.
 */

const LISTEN_SECONDS = 10;

/** How much slower the turtle button plays a line. */
const SLOWER = 0.7;

interface Attempt {
  text: string;
  problems: ReplyProblem[];
}

interface Line extends TalkTurn {
  /** Furigana, words used, words not yet met and grammar (the learner's lines too, once sent). */
  words?: DialogueLineWords;
  /** How long the model took, retries included, for the partner's lines. */
  ms?: number;
  /** The partner's question on its own (the rest is its reaction), for the repeat check. */
  question?: string;
  /** The partner's attempts the code's checks turned down before this one, each with what was wrong. */
  rejected?: Attempt[];
  /** What is still wrong with this attempt (no retry passed, so the last one is kept). */
  problems?: ReplyProblem[];
  /** A new session started for this line: the old one's context window was full. */
  resumed?: true;
}

/** The open conversation's native session and what it was started with. */
interface Session {
  id: string;
  instructions: string;
  language: TalkLanguage;
  topic: TalkTopic;
}

const LANGUAGES: readonly { value: TalkLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ja', label: 'Japanese' },
];

const topicLabel = (topic: TalkTopic) => `${topic.ja} · ${topic.en}`;
/** A topic at random, for Topic: Any. */
const randomTopic = () => pickTalkTopic(Math.random() * TALK_TOPICS.length);
const sourceKey = (source: DialogueSource) => (source.kind === 'mine' ? 'mine' : `list:${source.id}`);
const stampNow = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

export default function TalkTestScreen() {
  const { colors } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const files = useRef<string[]>([]);
  const session = useRef<Session | null>(null);
  const [sources, setSources] = useState<DialogueSourceOption[]>([]);
  const [source, setSource] = useState<DialogueSource>({ kind: 'mine' });
  const [picking, setPicking] = useState(false);
  const [lesson, setLesson] = useState<number | null>(null);
  const [words, setWords] = useState<DialogueSourceWord[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<'model' | 'listen' | null>(null);
  // The same automatic choice as the test screen's: SFSpeechRecognizer where it has on-device Japanese.
  const [engine] = useState(deviceEngine);
  // The microphone or recognition was refused: the VoiceButton says so and offers Settings.
  const [blocked, setBlocked] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [ended, setEnded] = useState<DialogueLineWords[] | null>(null);
  // A pattern to aim at (or none), and the help line the model suggested for the learner.
  const [targetId, setTargetId] = useState<string>('none');
  const [pickingTarget, setPickingTarget] = useState(false);
  const [help, setHelp] = useState<{ text: string; words: DialogueLineWords | undefined } | null>(null);
  const target = targetId === 'none' ? null : (getPattern(targetId) ?? null);
  // Test switches: the language of the model's instructions, and the topic ('any': one at random each start).
  const [language, setLanguage] = useState<TalkLanguage>('en');
  const [pickingLanguage, setPickingLanguage] = useState(false);
  const [topicKey, setTopicKey] = useState<string>('any');
  const [pickingTopic, setPickingTopic] = useState(false);
  // The ended conversation's setup, for the shared transcript (its session is gone, the rows may have changed).
  const [endedSetup, setEndedSetup] = useState<Pick<Session, 'language' | 'topic'> | null>(null);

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
    return () => {
      deleteRecordings(made);
      if (session.current) endConversation(session.current.id);
      session.current = null;
    };
  }, []);

  // The engine's slow setup now, so the first Speak starts at once.
  useEffect(() => {
    void prepareRecognition(engine);
  }, [engine]);

  const closeSession = () => {
    if (session.current) endConversation(session.current.id);
    session.current = null;
  };

  // One answer in the conversation's session; when its window is full, a new session goes on from the latest turns.
  const ask = async (prompt: string, history: readonly TalkTurn[]): Promise<{ answer: ModelAnswer; resumed: boolean }> => {
    const current = session.current;
    if (!current) return { answer: { ok: false, error: 'noSession', message: 'No conversation.' }, resumed: false };
    const fields = talkFields(current.language);
    const answer = await converse(current.id, prompt, fields, TALK_OPTIONS);
    if (answer.ok || answer.error !== 'contextWindow') return { answer, resumed: false };
    endConversation(current.id);
    session.current = null;
    const fresh = await startConversation(current.instructions);
    if (!fresh.ok) return { answer: fresh, resumed: false };
    session.current = { ...current, id: fresh.id };
    const again = await converse(fresh.id, talkResumePrompt(history, prompt, current.language), fields, TALK_OPTIONS);
    return { answer: again, resumed: true };
  };

  // The partner's next turn, checked by the code (Latin letters, repeats, echoes, grammar past the lesson) and asked
  // for again at most TALK_RETRIES times; the last attempt is kept when none passes.
  const partnerTurn = async (turns: readonly Line[], using: readonly DialogueSourceWord[]) => {
    const current = session.current;
    if (!current) {
      setNote('The conversation ended.');
      return;
    }
    setBusy('model');
    setNote(null);
    try {
      const last = turns[turns.length - 1];
      const learner = last?.by === 'learner' ? last.text : null;
      const partner = turns.filter((t) => t.by === 'partner').map((t) => ({ text: t.text, question: t.question ?? '' }));
      const history = turns.map(({ by, text }) => ({ by, text }));
      const attempts: (Attempt & { question: string; words?: DialogueLineWords })[] = [];
      let ms = 0;
      let resumed = false;
      for (let tries = 0; tries <= TALK_RETRIES; tries += 1) {
        const before = attempts[attempts.length - 1];
        const prompt = before
          ? talkRetryPrompt(before.problems, current.language)
          : learner === null
            ? talkOpening(current.topic, current.language)
            : talkTurnPrompt(learner, current.language);
        const asked = await ask(prompt, history);
        resumed ||= asked.resumed;
        const answer = asked.answer;
        if (!answer.ok) {
          if (attempts.length > 0) break;
          setNote(modelErrorMessage(answer));
          return;
        }
        ms += answer.ms;
        const reply = partnerLine(answer.fields);
        const [lineWords] = reply.text ? await getDialogueLineWords([reply.text], using) : [];
        const problems = replyProblems(reply, { partner, learner, patterns: lineWords?.patterns ?? [], lesson });
        attempts.push({ ...reply, words: lineWords, problems });
        if (problems.length === 0) break;
      }
      // The last attempt with any Japanese is kept; the others were turned down.
      const keptAt = attempts.map((a) => a.text !== '').lastIndexOf(true);
      if (keptAt < 0) {
        setNote('No Japanese in the answer.');
        return;
      }
      const kept = attempts[keptAt];
      setHelp(null);
      setLines([
        ...turns,
        {
          by: 'partner',
          text: kept.text,
          question: kept.question,
          words: kept.words,
          ms,
          rejected: attempts.filter((_, i) => i !== keptAt).map(({ text, problems }) => ({ text, problems })),
          problems: kept.problems,
          ...(resumed ? { resumed: true as const } : {}),
        },
      ]);
      void speakJapanese(kept.text);
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  // A new conversation: a topic, the instructions for the whole of it, and one native session that keeps its turns.
  const start = async () => {
    closeSession();
    setBusy('model');
    setNote(null);
    const using = pickDialogueWords(await getDialogueSourceWords(source).catch(() => []));
    const topic = topicKey === 'any' ? randomTopic() : (TALK_TOPICS[Number(topicKey)] ?? TALK_TOPICS[0]);
    setWords(using);
    setLines([]);
    setEnded(null);
    setDraft('');
    setHelp(null);
    const instructions = talkInstructions({
      words: using.map((w) => w.form),
      patterns: grammarUpTo(lesson),
      avoid: grammarAfter(lesson),
      topic,
      target,
      language,
    });
    const opened = await startConversation(instructions);
    setBusy(null);
    if (!opened.ok) {
      setNote(modelErrorMessage(opened));
      return;
    }
    session.current = { id: opened.id, instructions, language, topic };
    await partnerTurn([], using);
  };

  const listen = async () => {
    if (!(await requestVoice({ recognize: true }))) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    setBusy('listen');
    const heard = await recognizeSpeech(LISTEN_SECONDS, engine);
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
      const helpLanguage = session.current?.language ?? language;
      const { instructions, prompt } = talkHelpPrompt(
        words.map((w) => w.form),
        grammarUpTo(lesson),
        lines.map(({ by, text }) => ({ by, text })),
        target,
        helpLanguage,
      );
      const answer = await generateFields(instructions, prompt, helpFields(helpLanguage), HELP_OPTIONS);
      const text = answer.ok ? helpLine(answer.fields) : null;
      if (!text) {
        setNote(answer.ok ? 'No Japanese in the answer.' : modelErrorMessage(answer));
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
    const current = session.current;
    closeSession();
    setEndedSetup(current ? { language: current.language, topic: current.topic } : null);
    const said = await getDialogueLineWords(lines.map((l) => l.text), words).catch(() => []);
    setEnded(said);
  };

  const share = async () => {
    const times = lines.flatMap((l) => (l.ms !== undefined ? [l.ms] : []));
    const text = [
      `KanjiApp talk test · ${new Date().toISOString().slice(0, 10)}`,
      `Words: ${sources.find((s) => sourceKey(s.source) === sourceKey(source))?.name ?? 'My words'} · ${words.map((w) => w.form).join('、')}`,
      `Lesson: ${lesson ?? 'none'}${target ? ` · target ${patternName(target)}` : ''}`,
      endedSetup ? `Instructions: ${endedSetup.language === 'ja' ? 'Japanese' : 'English'} · topic ${topicLabel(endedSetup.topic)}` : '',
      times.length > 0 ? `Model: ${times.map((ms) => (ms / 1000).toFixed(1)).join(' / ')} s` : '',
      '',
      ...lines.map((l) => {
        const unmet = l.words && l.words.unmet.length > 0 ? `  [new: ${l.words.unmet.join(' · ')}]` : '';
        const grammar = l.words && l.words.patterns.length > 0 ? `  [grammar: ${l.words.patterns.map((g) => g.name).join(' · ')}]` : '';
        const tries = attemptsNote((l.rejected ?? []).map((a) => a.problems), l.problems ?? []);
        const extra = unmet + grammar + (tries ? `  [${tries}]` : '') + (l.resumed ? '  [new session]' : '');
        const turnedDown = (l.rejected ?? []).map((a) => `  ✗ ${a.text || '(empty)'}  (${a.problems.map(problemLabel).join(', ')})`);
        return [`${l.by === 'partner' ? 'Partner' : 'Me'}: ${l.text}${extra}`, ...turnedDown].join('\n');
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
  // The setup is the conversation's: it changes only between conversations.
  const locked = busy !== null || (started && !ended);
  const used = ended ? [...new Set(ended.flatMap((w) => w.used))] : [];
  const targetCount = (by: Line['by']) =>
    target ? lines.filter((l) => l.by === by && l.words?.patterns.some((g) => g.id === target.id)).length : 0;
  const targetOptions = [
    { value: 'none', label: 'None' },
    ...grammarUpTo(lesson).map((g) => ({ value: g.id, label: `${patternName(g)} · ${g.meaning}` })),
  ];
  const topicOptions = [{ value: 'any', label: 'Any' }, ...TALK_TOPICS.map((t, i) => ({ value: String(i), label: topicLabel(t) }))];
  const topicName = topicKey === 'any' ? 'Any' : (TALK_TOPICS[Number(topicKey)]?.ja ?? 'Any');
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
        <View>
          <SettingRow name="Words" onPress={() => setPicking(true)} disabled={locked}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{sourceName}</Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
          <SettingRow name="Topic" onPress={() => setPickingTopic(true)} disabled={locked}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{topicName}</Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
          <SettingRow name="Aim at" onPress={() => setPickingTarget(true)} disabled={locked}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{target ? patternName(target) : 'None'}</Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
          <SettingRow name="Instructions" onPress={() => setPickingLanguage(true)} disabled={locked}>
            <Text style={[styles.value, { color: colors.indigoText }]}>{language === 'ja' ? 'Japanese' : 'English'}</Text>
            <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
          </SettingRow>
        </View>

        <View style={styles.script}>
          {lines.map((line, i) => {
            const tries = line.by === 'partner' ? attemptsNote((line.rejected ?? []).map((a) => a.problems), line.problems ?? []) : null;
            const info = [
              line.ms !== undefined ? `${(line.ms / 1000).toFixed(1)} s` : null,
              tries,
              line.resumed ? 'new session' : null,
            ].filter((part): part is string => part !== null);
            return (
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
                    {info.length > 0 ? <Text style={[noteStyle, styles.tabular]}>{info.join(' · ')}</Text> : null}
                  </View>
                  {line.by === 'partner' ? (
                    <>
                      <SlowerButton text={line.text} />
                      <AudioButton text={line.text} box={44} label="Hear this line" />
                    </>
                  ) : null}
                </View>
              </View>
            );
          })}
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
            <VoiceButton
              state={blocked ? 'blocked' : busy === 'listen' ? 'listening' : 'ready'}
              disabled={busy !== null && busy !== 'listen'}
              onStart={() => void listen()}
              onStop={canStopListening() ? () => void stopListening() : undefined}
            />
            <View style={styles.buttons}>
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
        visible={pickingTopic}
        title="Topic"
        options={topicOptions}
        selected={topicKey}
        onSelect={setTopicKey}
        onClose={() => setPickingTopic(false)}
      />
      <OptionSheet
        visible={pickingTarget}
        title="Aim at"
        options={targetOptions}
        selected={targetId}
        onSelect={setTargetId}
        onClose={() => setPickingTarget(false)}
      />
      <OptionSheet
        visible={pickingLanguage}
        title="Instructions"
        options={LANGUAGES}
        selected={language}
        onSelect={setLanguage}
        onClose={() => setPickingLanguage(false)}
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
