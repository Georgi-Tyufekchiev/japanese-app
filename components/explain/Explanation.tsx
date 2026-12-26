import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { TryIt } from '@/components/explain/TryIt';
import type { LessonHelp } from '@/utils/explanationLesson';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { RubyNote } from '@/components/RubyNote';
import type { ExplainText } from '@/components/explain/useExplainText';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type, type ThemeColors } from '@/constants/theme';
import type { AroundLine } from '@/services/explainText';
import { MAX_QUESTION, type ExplainPair, type FollowKind, type FollowUp, type LineExplanation } from '@/utils/explain';
import { rubyLine } from '@/utils/explainText';
import { normaliseRepeat } from '@/utils/songLines';
import { MODELS } from '@/utils/explainModels';

export interface Asked {
  kind: FollowKind;
  about: string;
}

const HEADINGS: Record<FollowKind, (about: string) => string> = {
  simpler: () => 'More simply',
  example: () => 'Another example',
  similar: () => 'Similar grammar',
  particle: (about) => `Why ${about}?`,
  question: (about) => about,
};

/** The two with a button of their own; the rest is behind "Ask…". */
const BUTTONS = ['simpler', 'example'] as const;
/** The particles the menu names: with the rest of it, as much as an alert holds without scrolling. */
const MAX_PARTICLES = 4;
const idOf = (kind: FollowKind, about: string): string => `${kind} ${about}`;

function Heading({ text, colors }: { text: string; colors: ThemeColors }) {
  return (
    <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
      {text}
    </Text>
  );
}

/** How an answer's text is drawn: with furigana, and a long-press copies it without. */
interface Drawn {
  ruby: (text: string) => string;
  onCopy: (text: string) => void;
  colors: ThemeColors;
}

interface SaidProps extends Drawn {
  text: string;
  style: TextStyle;
  language?: string;
}

function Said({ text, style, language, ruby, onCopy, colors }: SaidProps) {
  return (
    <Pressable
      onLongPress={() => onCopy(text)}
      accessibilityRole="text"
      accessibilityLabel={text}
      accessibilityLanguage={language}
      accessibilityActions={[{ name: 'copy', label: 'Copy' }]}
      onAccessibilityAction={() => onCopy(text)}
      style={({ pressed }) => ({ opacity: pressed ? PRESSED_OPACITY : 1 })}
    >
      <RubyNote text={ruby(text)} style={style} readingColor={colors.textSecondary} />
    </Pressable>
  );
}

function Paragraphs({ body, ...drawn }: Drawn & { body: readonly string[] }) {
  return body.map((paragraph, n) => <Said key={n} {...drawn} text={paragraph} style={{ ...styles.body, color: drawn.colors.text }} />);
}

/** A Japanese sentence or expression, with what it says under it. */
function Pairs({ pairs, ...drawn }: Drawn & { pairs: readonly ExplainPair[] }) {
  return pairs.map((pair, n) => (
    <View key={n} style={styles.pair}>
      <Said {...drawn} text={pair.japanese} language="ja-JP" style={{ ...styles.japanese, color: drawn.colors.text }} />
      <Said {...drawn} text={pair.says} style={{ ...styles.says, color: drawn.colors.textSecondary }} />
    </View>
  ));
}

/** A line around the explained one, which the explanation speaks of and the learner does not see. */
function Around({ label, line, ...drawn }: Drawn & { label: string; line: AroundLine }) {
  const { colors } = drawn;
  return (
    <View style={styles.pair}>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{label}</Text>
      <Said {...drawn} ruby={() => rubyLine(line.text, line.segments)} text={line.text} language="ja-JP" style={{ ...styles.around, color: colors.text }} />
      {line.english ? <Said {...drawn} text={line.english} style={{ ...styles.says, color: colors.textSecondary }} /> : null}
    </View>
  );
}

/** An answer kept from before is one row; a tap opens it. */
function Answer({ answer, open, onToggle, ...drawn }: Drawn & { answer: FollowUp; open: boolean; onToggle: () => void }) {
  const { colors } = drawn;
  const heading = HEADINGS[answer.kind](answer.about);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <View>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={heading}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.toggle, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.heading, styles.grow, { color: colors.text }]}>{heading}</Text>
        <Chevron size={IconSize.sm} color={colors.textSecondary} />
      </Pressable>
      {open ? (
        <View style={styles.group}>
          <Paragraphs body={answer.body} {...drawn} />
          <Pairs pairs={answer.lines} {...drawn} />
        </View>
      ) : null}
    </View>
  );
}

interface ExplanationProps {
  help: LessonHelp;
  explanation: LineExplanation;
  followUps: readonly FollowUp[];
  /** The line's particles, each once. */
  particles: readonly string[];
  /** The follow-up that is out. */
  asking: Asked | null;
  /** Another request for this line is out. */
  busy: boolean;
  problem: string | null;
  onAsk: (kind: FollowKind, about?: string) => void;
  /** Furigana, and the lines around that are spoken of. */
  text: ExplainText;
  onCopy: (text: string) => void;
  colors: ThemeColors;
}

/** The lesson about one line, what was asked about it since, and what can still be asked. Flat text, no boxes. */
export function Explanation({ help, explanation, followUps, particles, asking, busy, problem, onAsk, text, onCopy, colors }: ExplanationProps) {
  const drawn: Drawn = { ruby: text.ruby, onCopy, colors };
  const { body, compare, remember, unsure } = explanation;
  const model = MODELS.find((m) => m.id === explanation.model)?.name ?? explanation.model;
  const empty = body.length === 0 && compare.length === 0 && !remember;
  const had = (kind: FollowKind, about = '') => followUps.some((f) => f.kind === kind && f.about === about);
  const off = busy || asking !== null;
  /** What was asked here stays open; the rest is folded, so a line asked about often is not a long page. */
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const ask = (kind: FollowKind, about = '') => {
    setOpen((was) => new Set(was).add(idOf(kind, about)));
    onAsk(kind, about);
  };

  // A saved follow-up may itself be the source of the recall exercise.
  const hideHints = () => {
    const target = normaliseRepeat(help.practice?.japanese ?? '');
    if (!target) return;
    setOpen((was) => {
      const next = new Set(was);
      for (const f of followUps) {
        const id = idOf(f.kind, f.about);
        if (!was.has(id)) continue;
        const parts = [...f.body, ...f.lines.flatMap((pair) => [pair.japanese, pair.says])];
        if (parts.some((part) => normaliseRepeat(part).includes(target))) next.delete(id);
      }
      return next;
    });
  };

  const question = () =>
    Alert.prompt('Ask about this line', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Ask',
        onPress: (typed?: string) => {
          const asked = Array.from(typed?.trim() ?? '')
            .slice(0, MAX_QUESTION)
            .join('');
          if (asked) ask('question', asked);
        },
      },
    ]);

  const menu = () =>
    Alert.alert('Ask about this line', undefined, [
      ...particles
        .filter((p) => !had('particle', p))
        .slice(0, MAX_PARTICLES)
        .map((p) => ({ text: HEADINGS.particle(p), onPress: () => ask('particle', p) })),
      ...(had('similar') ? [] : [{ text: 'Similar grammar', onPress: () => ask('similar') }]),
      { text: 'My own question', onPress: question },
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const button = (label: string, waiting: boolean, onPress: () => void) => (
    <FilledButton key={label} label={waiting ? 'Asking…' : label} variant="outline" size="small" disabled={off} onPress={onPress} />
  );
  const own = BUTTONS.find((kind) => kind === asking?.kind);

  return (
    <View style={[styles.all, !text.ready && styles.waiting]}>
      {text.before ? <Around label="Line before" line={text.before} {...drawn} /> : null}
      {text.after ? <Around label="Next line" line={text.after} {...drawn} /> : null}
      {help.usage ? (
        <Text style={[styles.heading, { color: explanation.usage === 'transcription' || explanation.usage === 'unusual' ? colors.amberText : colors.textSecondary }]}>
          {help.usage}
        </Text>
      ) : null}
      {empty ? <Text style={[styles.says, { color: colors.textSecondary }]}>No explanation returned.</Text> : null}
      {body.length > 0 ? (
        <View style={styles.group}>
          <Paragraphs body={body} {...drawn} />
        </View>
      ) : null}
      {explanation.natural && !unsure && explanation.usage !== 'transcription' ? (
        <View style={styles.group}>
          <Heading text="In conversation" colors={colors} />
          <Pairs pairs={[explanation.natural]} {...drawn} />
        </View>
      ) : null}
      {explanation.bridge && !unsure && explanation.usage !== 'transcription' ? (
        <View style={styles.group}>
          <Heading text="From your lessons" colors={colors} />
          <Paragraphs body={[explanation.bridge]} {...drawn} />
        </View>
      ) : null}
      {compare.length > 0 ? (
        <View style={styles.group}>
          <Heading text="Notice the difference" colors={colors} />
          <Pairs pairs={compare} {...drawn} />
        </View>
      ) : null}
      {remember ? (
        <View style={styles.group}>
          <Heading text="Remember" colors={colors} />
          <Paragraphs body={[remember]} {...drawn} />
        </View>
      ) : null}
      {help.practice ? (
        <TryIt
          key={explanation.key}
          example={help.practice}
          onStart={hideHints}
          onCopy={onCopy}
          colors={colors}
          fromLesson={!!help.lessonRuby}
          ruby={(value) => help.lessonRuby ?? text.ruby(value)}
        />
      ) : null}
      {followUps.map((f) => (
        <Answer key={idOf(f.kind, f.about)} answer={f} open={open.has(idOf(f.kind, f.about))} onToggle={() => toggle(idOf(f.kind, f.about))} {...drawn} />
      ))}
      {empty ? null : (
        <View style={styles.buttons}>
          {BUTTONS.map((kind) => (had(kind) ? null : button(HEADINGS[kind](''), own === kind, () => ask(kind))))}
          {button('Ask…', asking !== null && !own, menu)}
        </View>
      )}
      {problem ? (
        <Text style={[styles.says, { color: colors.text }]} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
      <View style={styles.mark}>
        <Text style={[styles.meta, { color: colors.textSecondary }]} accessibilityLabel={`${model}, it may be wrong${unsure ? ', not certain' : ''}`}>
          <Text style={{ color: colors.amberText }}>✦ </Text>
          {model}
          {unsure ? ' · not certain' : ''}
        </Text>
        <InfoButton
          title="Explanation"
          text={[
            'Asked only when you tap. The line, the lines around it, its English, its breakdown and your lesson are sent to the service you chose; a follow-up also sends the explanation and your question.',
            'Kept on this phone, to read offline, and in your backups. The AI may be wrong.',
            'Try it yourself uses a saved example or a lesson example. It costs nothing and does not affect reviews. Asking for another example sends a new request.',
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: {
    gap: Spacing.md,
  },
  waiting: {
    opacity: 0,
  },
  group: {
    gap: Spacing.sm,
  },
  around: {
    fontFamily: Fonts.kanji,
    fontSize: Type.md,
    lineHeight: 24,
  },
  heading: {
    ...TextStyles.sectionTitle,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  grow: {
    flex: 1,
  },
  body: {
    ...TextStyles.body,
  },
  pair: {
    gap: Spacing.xs,
  },
  japanese: {
    ...TextStyles.jpRow,
  },
  says: {
    ...TextStyles.rowDetail,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  mark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  meta: {
    ...TextStyles.meta,
    flexShrink: 1,
  },
});
