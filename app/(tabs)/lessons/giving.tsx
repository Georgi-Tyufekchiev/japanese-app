import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';

import { AudioButton } from '@/components/AudioButton';
import { forPattern } from '@/components/referenceLoaders';
import { ReferencePage } from '@/components/reference/ReferencePage';
import { ReferenceItem } from '@/components/ReferenceItem';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { DIRECTION_NOTE, DIRECTION_SIDES, DIRECTIONS, FAVOUR_VERBS, GIVER_VIEWS, GIVING_VERBS, POLITE_VERBS, type GivingVerb } from '@/utils/giving';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

/** Read a ruby-syntax sentence as kana, for speech. */
const spoken = (ja: string) => rubyPlainText(parseRubyText(ja));

/** The width of the verb column of the diagram. */
const VERB_WIDTH = 84;
const ARROW_WIDTH = 40;

/** A plain arrow between the two sides: which way the thing goes. */
function Arrow({ toMe, color }: { toMe: boolean; color: string }) {
  const tip = toMe ? 4 : ARROW_WIDTH - 4;
  const back = toMe ? 10 : ARROW_WIDTH - 10;
  return (
    <Svg width={ARROW_WIDTH} height={16} viewBox={`0 0 ${ARROW_WIDTH} 16`}>
      <Line x1={4} y1={8} x2={ARROW_WIDTH - 4} y2={8} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Polyline points={`${back},3 ${tip},8 ${back},13`} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * Giving & receiving: who gives to whom (a diagram), the verbs, their polite forms and the favour forms, and one event
 * said from each side, as reminders (like Making questions). Tap a verb for its note, an example and real sentences.
 */
export default function GivingScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push(routes.pattern(id));
  const openSentence = (text: string) => router.push(routes.breakdown(text));

  const verbs = (list: readonly GivingVerb[]) =>
    list.map((verb, index) => (
      <ReferenceItem
        key={verb.head}
        first={index === 0}
        head={verb.head}
        reading={verb.reading}
        meaning={verb.meaning}
        note={verb.note}
        example={verb.example}
        patternId={verb.patternId}
        onPattern={openPattern}
        load={verb.search ? forPattern(verb.patternId, verb.search) : undefined}
        open={open === verb.head}
        onToggle={() => toggle(verb.head)}
        onSentence={openSentence}
      />
    ));

  const who = (
    <View>
      <View style={[styles.diagramRow, styles.sides]}>
        <View style={styles.verbCell} />
        <Text style={[styles.side, { color: colors.indigoText }]}>{DIRECTION_SIDES.mine}</Text>
        <View style={styles.arrowCell} />
        <Text style={[styles.side, { color: colors.textSecondary }]}>{DIRECTION_SIDES.other}</Text>
      </View>
      {DIRECTIONS.map((row) => (
        <Pressable
          key={row.verb}
          onPress={() => {
            void Haptics.selectionAsync();
            void speakJapanese(row.verb);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${row.verb}, ${row.meaning}: ${row.toMe ? `${stripRuby(row.other)} to ${stripRuby(row.mine)}` : `${stripRuby(row.mine)} to ${stripRuby(row.other)}`}`}
          style={({ pressed }) => [styles.diagramRow, styles.line, { borderTopColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <View style={styles.verbCell}>
            <Text style={[styles.verb, { color: colors.text }]}>{row.verb}</Text>
            <Text style={[styles.verbEn, { color: colors.textSecondary }]}>{row.meaning}</Text>
          </View>
          <View style={styles.person}>
            <RubyText text={row.mine} fontSize={Type.lg} color={colors.indigoText} />
          </View>
          <View style={styles.arrowCell}>
            <Arrow toMe={row.toMe} color={colors.indigo} />
          </View>
          <View style={styles.person}>
            <RubyText text={row.other} fontSize={Type.lg} />
          </View>
        </Pressable>
      ))}
      <RubyNote text={DIRECTION_NOTE} style={[styles.how, styles.note, { color: colors.textSecondary }]} />
    </View>
  );

  const views = (
    <View>
      {GIVER_VIEWS.map((view, index) => (
        <View key={view.ja} style={[styles.pair, index > 0 && [styles.line, { borderTopColor: colors.border }]]}>
          <RubyText text={view.flow} fontSize={Type.md} color={colors.indigoText} />
          <View style={styles.sentenceRow}>
            <RubyText text={view.ja} fontSize={Type.lg} style={styles.sentence} />
            <AudioButton text={spoken(view.ja)} size={IconSize.md} label="Read the sentence aloud" box={44} />
          </View>
          <Text style={[styles.english, { color: colors.text }]}>{view.en}</Text>
          <RubyNote text={view.how} style={[styles.how, { color: colors.textSecondary }]} />
        </View>
      ))}
    </View>
  );

  return (
    <ReferencePage
      parts={[
        { title: 'Who gives to whom', content: who },
        { title: 'あげる・くれる・もらう', content: <View>{verbs(GIVING_VERBS)}</View> },
        { title: 'Politely', content: <View>{verbs(POLITE_VERBS)}</View> },
        { title: 'Doing a favour', content: <View>{verbs(FAVOUR_VERBS)}</View> },
        { title: 'Who’s the giver?', content: views },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  diagramRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 56,
    paddingVertical: Spacing.xs,
  },
  sides: {
    minHeight: 0,
  },
  line: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  verbCell: {
    width: VERB_WIDTH,
  },
  verb: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 27,
  },
  verbEn: {
    ...TextStyles.meta,
  },
  side: {
    ...TextStyles.meta,
    flex: 1,
    fontWeight: '600',
    textAlign: 'center',
  },
  person: {
    flex: 1,
    alignItems: 'center',
  },
  arrowCell: {
    width: ARROW_WIDTH,
    alignItems: 'center',
  },
  note: {
    paddingTop: Spacing.sm,
  },
  pair: {
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
  },
  sentenceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  sentence: {
    flex: 1,
  },
  english: {
    ...TextStyles.body,
  },
  how: {
    ...TextStyles.rowDetail,
  },
});
