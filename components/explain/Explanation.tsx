import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles, type ThemeColors } from '@/constants/theme';
import { MAX_QUESTION, type ExplainPair, type FollowKind, type FollowUp, type LineExplanation } from '@/utils/explain';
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

function Paragraphs({ body, colors }: { body: readonly string[]; colors: ThemeColors }) {
  return body.map((paragraph, n) => (
    <Text key={n} style={[styles.body, { color: colors.text }]} selectable>
      {paragraph}
    </Text>
  ));
}

/** A Japanese sentence or expression, with what it says under it. */
function Pairs({ pairs, colors }: { pairs: readonly ExplainPair[]; colors: ThemeColors }) {
  return pairs.map((pair, n) => (
    <View key={n} style={styles.pair}>
      <Text style={[styles.japanese, { color: colors.text }]} accessibilityLanguage="ja-JP" selectable>
        {pair.japanese}
      </Text>
      <Text style={[styles.says, { color: colors.textSecondary }]} selectable>
        {pair.says}
      </Text>
    </View>
  ));
}

/** An answer kept from before is one row; a tap opens it. */
function Answer({ answer, open, onToggle, colors }: { answer: FollowUp; open: boolean; onToggle: () => void; colors: ThemeColors }) {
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
          <Paragraphs body={answer.body} colors={colors} />
          <Pairs pairs={answer.lines} colors={colors} />
        </View>
      ) : null}
    </View>
  );
}

interface ExplanationProps {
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
  colors: ThemeColors;
}

/** The lesson about one line, what was asked about it since, and what can still be asked. Flat text, no boxes. */
export function Explanation({ explanation, followUps, particles, asking, busy, problem, onAsk, colors }: ExplanationProps) {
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
    <View style={styles.all}>
      {empty ? <Text style={[styles.says, { color: colors.textSecondary }]}>No explanation returned.</Text> : null}
      {body.length > 0 ? (
        <View style={styles.group}>
          <Paragraphs body={body} colors={colors} />
        </View>
      ) : null}
      {compare.length > 0 ? (
        <View style={styles.group}>
          <Heading text="Notice the difference" colors={colors} />
          <Pairs pairs={compare} colors={colors} />
        </View>
      ) : null}
      {remember ? (
        <View style={styles.group}>
          <Heading text="Remember" colors={colors} />
          <Paragraphs body={[remember]} colors={colors} />
        </View>
      ) : null}
      {followUps.map((f) => (
        <Answer key={idOf(f.kind, f.about)} answer={f} open={open.has(idOf(f.kind, f.about))} onToggle={() => toggle(idOf(f.kind, f.about))} colors={colors} />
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
            'Each request counts toward your limit.',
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
  group: {
    gap: Spacing.sm,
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
