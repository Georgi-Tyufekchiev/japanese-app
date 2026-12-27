import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { TextLink } from '@/components/drills/drillPieces';
import { FilledButton } from '@/components/FilledButton';
import { GuideBar } from '@/components/guide/GuideBar';
import { GuidePage } from '@/components/guide/GuidePage';
import { useGuideStep } from '@/components/guide/thread';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { SentencePieces } from '@/components/SentencePieces';
import { LoadingView } from '@/components/StateView';
import { Spacing, TextStyles, Type } from '@/constants/theme';
import { useArrivalGuard } from '@/hooks/useArrivalGuard';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getGuidePrompts, updateGuide, type GuidePrompt } from '@/services/db/guide';
import { localDateString } from '@/services/srs/dates';
import { remember } from '@/utils/guide';
import { stripRuby, toRubyText } from '@/utils/ruby';
import { getPattern } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import { speakAutomatically } from '@/utils/speech';

const japaneseOf = (p: GuidePrompt) => (p.kind === 'cue' ? p.japanese : stripRuby(p.answer));
/** The answer with its readings, for the end's list. */
const rubyOf = (p: GuidePrompt) =>
  p.kind === 'cue' ? toRubyText(p.pieces.flatMap((piece) => (piece.kind === 'word' ? piece.furigana : [{ text: piece.text }]))) : p.answer;

/**
 * Say it: read or hear a prompt, say the sentence aloud, reveal one and say how it went. Ungraded: nothing goes to the
 * practice log; "Not yet" only brings the pattern back tomorrow.
 */
export function SayStep() {
  const { colors } = useTheme();
  const router = useRouter();
  const routes = useStackRoutes();
  const guide = useGuideStep('say');
  const { day, next } = guide;
  const [prompts, setPrompts] = useState<GuidePrompt[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const prompt = prompts?.[index];
  const justArrived = useArrivalGuard(prompt ?? null);
  const loaded = day !== undefined;

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    (day ? getGuidePrompts(day) : Promise.resolve([]))
      // Nothing to say, or it can't be read: the step is passed over.
      .catch(() => [])
      .then((list) => {
        if (!active) return;
        if (list.length === 0) void next();
        else setPrompts(list);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the prompts are read once, as the day was on arrival
  }, [loaded]);

  const answer = async (said: boolean) => {
    if (!prompt || saving || justArrived()) return;
    setSaving(true);
    void Haptics.selectionAsync();
    try {
      await updateGuide((s) =>
        s.day
          ? {
              ...s,
              shown: remember(s.shown, [prompt.key]),
              notYet: said ? s.notYet : { ...s.notYet, [prompt.patternId]: localDateString(new Date()) },
              day: { ...s.day, sayKeys: [...s.day.sayKeys, prompt.key], said: said ? [...s.day.said, rubyOf(prompt)] : s.day.said },
            }
          : s,
      );
      if (prompts && index + 1 < prompts.length) {
        setIndex(index + 1);
        setRevealed(false);
      } else await next();
    } catch (e) {
      Alert.alert('Could not save this answer', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (!prompt) return <LoadingView />;

  const japanese = japaneseOf(prompt);
  const pattern = getPattern(prompt.patternId);
  const heading = pattern ? patternHeading(pattern) : null;
  const reveal = () => {
    void Haptics.selectionAsync();
    setRevealed(true);
    speakAutomatically(japanese);
  };

  return (
    <GuidePage
      title={`Say it · ${index + 1} / ${prompts?.length ?? 0}`}
      onClose={() => router.back()}
      bar={<GuideBar step="say" position={guide.position} total={guide.total} titled onSkip={() => void next()} />}
      footer={
        revealed ? (
          <View style={styles.grades}>
            <FilledButton label="Not yet" tone="miss" disabled={saving} onPress={() => void answer(false)} style={styles.grade} />
            <FilledButton label="Said it" tone="pass" disabled={saving} onPress={() => void answer(true)} style={styles.grade} />
          </View>
        ) : (
          <FilledButton label="Reveal" onPress={reveal} />
        )
      }
    >
      {/* Which pattern to use: a cue alone could be said many ways. */}
      {heading ? (
        <View>
          {heading.japanese ? <RubyText text={heading.japanese} fontSize={Type.lg} /> : null}
          <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>{heading.english}</Text>
        </View>
      ) : null}
      {prompt.kind === 'change' ? (
        <View style={styles.block}>
          <View style={styles.row}>
            <RubyText text={prompt.source} fontSize={Type.xl} style={styles.grow} />
            <AudioButton text={stripRuby(prompt.source)} label="Listen to the starting sentence" box={44} />
          </View>
          <Text style={[styles.task, { color: colors.text }]}>{prompt.task}</Text>
        </View>
      ) : (
        <Text style={[styles.task, { color: colors.text }]}>{prompt.kind === 'say' ? prompt.task : `Say “${prompt.english}”`}</Text>
      )}
      {revealed ? (
        <View style={styles.block}>
          {prompt.kind === 'cue' ? (
            <SentencePieces pieces={prompt.pieces} highlight={prompt.highlight} fontSize={Type.xl} />
          ) : (
            <RubyText text={prompt.answer} fontSize={Type.xl} />
          )}
          <View style={styles.row}>
            <TextLink label="Break it down" onPress={() => router.push(routes.breakdown(japanese))} />
            <AudioButton text={japanese} label="Listen to the answer" box={44} />
          </View>
          {prompt.kind !== 'cue' ? <RubyNote text={prompt.why} style={{ ...TextStyles.body, color: colors.textSecondary }} /> : null}
        </View>
      ) : null}
    </GuidePage>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
  // What to say is the page's subject.
  task: { ...TextStyles.sectionTitle, fontSize: Type.lg, lineHeight: 26 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  grow: { flex: 1 },
  grades: { flexDirection: 'row', gap: Spacing.sm },
  grade: { flex: 1 },
});
