import { Check, ChevronRight, X } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useAnnounce } from '@/hooks/useAnnounce';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { rubyPlainText } from '@/utils/ruby';
import { noteGroups, type NoteAtom } from '@/utils/rubyNote';

/** The pieces the grammar drill's two questions and its options page share (docs/grammar-drill.md, UI). */

/** A run of a sentence (ruby bracket syntax or segments), or a control standing in it (a gap). */
export type LinePart = { text: string | readonly FuriganaSegment[]; color?: string } | { node: ReactNode };

/** A mark that may not start a line, so it stays with the gap or word before it. */
const CLOSING = /^[、。，．,.？！?!）」』】]/u;

const plain = (text: string | readonly FuriganaSegment[]) =>
  typeof text === 'string' ? noteGroups(text).map((g) => g.atoms.map((a) => a.text).join('') + (g.space ? ' ' : '')).join('') : rubyPlainText([...text]);

/**
 * One line of a question: Japanese with furigana and its gaps in a single wrapping row, so a gap sits in the sentence
 * wherever the line breaks (`RubyNote` per run would break before and after every gap). VoiceOver reads each run
 * once, or the whole line as `label` when it has no controls.
 */
export function JapaneseLine({ parts, label }: { parts: LinePart[]; label?: string }) {
  const { colors } = useTheme();
  const boxes: ReactNode[][] = [];
  const unit = (atom: NoteAtom, color: string, key: string, spoken: string | null) => (
    <View
      key={key}
      style={[styles.unit, atom.space && styles.space]}
      accessible={label === undefined && spoken !== null}
      accessibilityLabel={spoken ?? undefined}
      accessibilityElementsHidden={spoken === null}
      importantForAccessibility={spoken === null ? 'no-hide-descendants' : 'auto'}
    >
      {atom.reading !== undefined ? <Text style={[styles.reading, { color: colors.textSecondary }]}>{atom.reading}</Text> : null}
      <Text style={[styles.base, { color }]}>{atom.text}</Text>
    </View>
  );
  parts.forEach((part, p) => {
    if ('node' in part) {
      boxes.push([<View key={`n${p}`}>{part.node}</View>]);
      return;
    }
    noteGroups(part.text).forEach((group, g) => {
      const units = group.atoms.map((atom, a) =>
        unit(atom, part.color ?? colors.text, `${p}.${g}.${a}`, g === 0 && a === 0 ? plain(part.text) : null),
      );
      if (boxes.length > 0 && CLOSING.test(group.atoms[0].text)) boxes[boxes.length - 1].push(...units);
      else boxes.push(units);
    });
  });
  return (
    <View style={styles.line} accessible={label !== undefined} accessibilityLabel={label}>
      {boxes.map((box, i) => (
        <View key={i} style={styles.box}>
          {box}
        </View>
      ))}
    </View>
  );
}

/** A second speaker's turn: indented behind a rule. */
export function Turn({ reply, children }: { reply: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  return reply ? <View style={[styles.reply, { borderLeftColor: colors.border }]}>{children}</View> : <>{children}</>;
}

/** An answer to choose: an outlined tile, as wide as its text and sharing the row. */
export function ChoiceTile({ children, label, hint, selected, number, onPress }: {
  children: ReactNode;
  label: string;
  hint?: string;
  selected?: boolean;
  /** The gap a used tile sits in. */
  number?: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, {
        opacity: pressed ? PRESSED_OPACITY : 1,
        borderColor: selected ? colors.indigo : colors.textSecondary,
        backgroundColor: selected ? colors.indigoSoft : colors.surface,
      }]}
    >
      {number !== undefined && <Text style={[styles.number, { color: colors.textSecondary }]}>{number}</Text>}
      {children}
    </Pressable>
  );
}

/** How the checked answer went, with the sentence read aloud at the right. */
export function Verdict({ correct, text, speech, audio }: {
  correct: boolean;
  text: string;
  speech: string;
  /** Another speaker button, where the Japanese isn't read as one string (number listening). */
  audio?: ReactNode;
}) {
  const { colors } = useTheme();
  const color = correct ? colors.sageText : colors.vermilionText;
  const Icon = correct ? Check : X;
  useAnnounce(text);
  return (
    <View style={styles.verdict}>
      <View style={styles.verdictText} accessible accessibilityLiveRegion="polite" accessibilityLabel={text}>
        <Icon color={color} size={IconSize.md} />
        <Text style={[styles.verdictLabel, { color }]}>{text}</Text>
      </View>
      {audio ?? <AudioButton text={speech} label="Read the Japanese aloud" size={IconSize.md} box={44} />}
    </View>
  );
}

/** A missed gap: what was chosen, an arrow, the answer. */
export function Correction({ gap, label, from, to }: { gap?: number; label: string; from: ReactNode; to: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.correction} accessible accessibilityLabel={label}>
      {gap !== undefined && <Text style={[styles.meta, { color: colors.textSecondary }]}>Gap {gap}</Text>}
      {from}
      <Text style={[styles.arrow, { color: colors.textSecondary }]}>→</Text>
      {to}
    </View>
  );
}

/** A text link on its own line. */
export function TextLink({ label, onPress, hint, accessibilityLabel }: {
  label: string; onPress: () => void; hint?: string; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.linkLabel, { color: colors.indigoText }]}>{label}</Text>
      <ChevronRight color={colors.indigoText} size={IconSize.sm} />
    </Pressable>
  );
}

/** The top of a full-screen page that isn't a question: close at the left, the name centred, as `PracticeHeader`. */
export function ModalHeader({ title, onClose }: { title?: string; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={({ pressed }) => [styles.side, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <X color={colors.text} size={IconSize.lg} />
      </Pressable>
      <Text style={[styles.headerTitle, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.side} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', rowGap: Spacing.sm },
  box: { flexDirection: 'row', alignItems: 'flex-end', maxWidth: '100%' },
  unit: { alignItems: 'center' },
  // Between the words of an English cue inside a Japanese line.
  space: { marginRight: Spacing.sm },
  reading: { fontFamily: Fonts.ui, fontSize: Type.xs, lineHeight: 15 },
  base: { fontFamily: Fonts.kanji, fontSize: Type.xl, lineHeight: 34 },
  reply: { borderLeftWidth: 2, paddingLeft: Spacing.md },
  choice: {
    minHeight: 56, minWidth: 76, flexGrow: 1, maxWidth: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.ms, paddingVertical: Spacing.sm,
  },
  number: { ...TextStyles.meta, fontVariant: ['tabular-nums'] },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  verdictText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  verdictLabel: { ...TextStyles.sectionTitle, flexShrink: 1 },
  correction: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: Spacing.sm },
  meta: { ...TextStyles.meta, alignSelf: 'center', fontVariant: ['tabular-nums'] },
  arrow: { ...TextStyles.body },
  link: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  linkLabel: { ...TextStyles.rowDetail, fontWeight: '600', flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md },
  side: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: Fonts.latin, fontSize: Type.button, lineHeight: 22, fontWeight: '600' },
});
