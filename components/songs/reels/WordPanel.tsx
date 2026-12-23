import { Check, ChevronDown, ChevronRight, Copy, Play, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import type { SongPiece, WordKnowledge, WordOption } from '@/utils/reelsFeed';
import type { GrammarPoint } from '@/utils/reelsGrammar';
import type { WordEnding } from '@/utils/songEndings';

import { R, Scrim } from './palette';
import { Pips } from './Pips';

const ENTER_MS = 220; // with the line moving up (ReelCard)

interface WordPanelProps {
  /** The word as the line sings it, or, when the line leaves it open and one is chosen, as that one. */
  piece: SongPiece;
  /** The word chosen among the piece's options; undefined: none yet. */
  chosen: number | undefined;
  onChoose: (wordId: number) => void;
  knowledgeOf: (wordId: number) => WordKnowledge;
  /** The word's form and what follows it; null: sung as the dictionary has it, with nothing after. */
  ending: WordEnding | null;
  /** The pattern of a particle or an ending: its page opens from here. */
  grammar: GrammarPoint | null;
  onGrammar: (id: string) => void;
  knowledge: WordKnowledge;
  /** How often the saved word has been met again, 0..3. */
  pips: number;
  /** Its last question was answered right at the first try. */
  recognised: boolean;
  /** The three pips just filled: they pulse. */
  pulse?: boolean;
  reduceMotion: boolean;
  bottomInset: number;
  /** Its height, so the card can move the line up out of its way. */
  onHeight: (height: number) => void;
  onSave: () => void;
  /** Where Save puts the word; null for the song's list (the default, not spelled out). */
  saveName: string | null;
  onChooseList: () => void;
  onHear: () => void;
  onCopy: () => void;
  onKnow: () => void;
  onClose: () => void;
}

/**
 * The word the learner tapped, in a panel along the bottom (as the comments of a reel): the word with furigana and Hear
 * it, its gloss and ending, then Save (or "Saved" with its pips) beside "I know this". The line stays in sight above it,
 * and another word of the line can be tapped while it is open. A particle or an ending has its meaning and its grammar instead
 * of Save; a sung sound the dictionary does not have says so.
 */
export function WordPanel({ piece, chosen, onChoose, knowledgeOf, ending, grammar, onGrammar, saveName, onChooseList, knowledge, pips, recognised, pulse, reduceMotion, bottomInset, onHeight, onSave, onHear, onCopy, onKnow, onClose }: WordPanelProps) {
  const [slide] = useState(() => new Animated.Value(reduceMotion ? 0 : 1));
  useEffect(() => {
    const animation = Animated.timing(slide, { toValue: 0, duration: reduceMotion ? 0 : ENTER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, slide]);
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [0, 280] });
  const onLayout = (event: LayoutChangeEvent) => onHeight(Math.round(event.nativeEvent.layout.height));
  const parts = piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }];
  const anyReading = parts.some((p) => p.reading);
  // Which word it is, asked where the meaning stands; nothing is saved before it is said.
  const options = piece.options;
  const unsaid = !!options && chosen === undefined;
  const saved = !unsaid && knowledge === 'learning';
  const known = !unsaid && knowledge === 'known';
  const isWord = piece.kind === 'word' && piece.wordId != null;
  const newEnding = !!ending && ending.newPatterns.length > 0;

  return (
    <Animated.View onLayout={onLayout} style={[styles.panel, { paddingBottom: bottomInset + Spacing.md, transform: [{ translateY }] }]}>
      <View style={styles.head}>
        <View style={styles.word} accessible accessibilityRole="header" accessibilityLabel={`${piece.surface}${piece.reading ? `, ${piece.reading}` : ''}`}>
          {parts.map((part, n) => (
            <View key={n} style={styles.unit}>
              {anyReading ? (
                <Text style={styles.reading} maxFontSizeMultiplier={1.2}>
                  {part.reading ?? ' '}
                </Text>
              ) : null}
              <Text style={styles.base} maxFontSizeMultiplier={1.2}>
                {part.text}
              </Text>
            </View>
          ))}
        </View>
        <Pressable onPress={onCopy} accessibilityRole="button" accessibilityLabel="Copy word" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <Copy size={IconSize.md} color={R.textSecondary} />
        </Pressable>
        <SquishPressable onPress={onHear} accessibilityRole="button" style={[styles.button, styles.hearButton]}>
          <Play size={IconSize.sm} color={R.indigoText} fill={R.indigoText} />
          <Text style={styles.hearLabel} maxFontSizeMultiplier={1.2}>
            Hear it
          </Text>
        </SquishPressable>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close word" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <X size={IconSize.md} color={R.textSecondary} />
        </Pressable>
      </View>
      {options ? (
        <Options options={options} chosen={chosen} knowledgeOf={knowledgeOf} onChoose={onChoose} />
      ) : piece.gloss ? (
        <Text style={styles.gloss} numberOfLines={3} maxFontSizeMultiplier={1.3}>
          {piece.gloss}
        </Text>
      ) : isWord || piece.uncertain ? null : (
        <Text style={[styles.gloss, styles.missing]} maxFontSizeMultiplier={1.3}>
          Not in the dictionary
        </Text>
      )}
      {ending ? <Ending ending={ending} onGrammar={onGrammar} /> : null}
      {grammar ? (
        <Pressable onPress={() => onGrammar(grammar.id)} accessibilityRole="button" accessibilityLabel={`Grammar: ${grammar.title}`} style={({ pressed }) => [styles.grammarRow, pressed && styles.pressed]}>
          <Text style={[styles.grammarLabel, grammar.isNew && styles.endingNew]} maxFontSizeMultiplier={1.2}>
            Grammar: {grammar.title}
          </Text>
          <ChevronRight size={IconSize.sm} color={grammar.isNew ? R.amberText : R.indigoText} />
        </Pressable>
      ) : null}
      {isWord && saved ? <Pips count={pips} recognised={recognised} pulse={pulse} reduceMotion={reduceMotion} /> : null}
      {isWord ? <View style={styles.actions}>
        {unsaid ? (
          <>
            <Unsaid label="Save" />
            <Unsaid label="I know this" />
          </>
        ) : known ? (
          <View style={[styles.button, styles.half, styles.disabled]} accessibilityRole="text">
            <Text style={styles.disabledLabel}>{newEnding ? 'Word known · new ending' : 'Known'}</Text>
          </View>
        ) : saved ? (
          <View style={[styles.button, styles.half, styles.savedButton]} accessible accessibilityLabel="Saved" accessibilityRole="text">
            <Check size={IconSize.sm} color={R.sageText} strokeWidth={2} />
            <Text style={styles.savedLabel}>Saved</Text>
          </View>
        ) : (
          <View style={[styles.half, styles.save]}>
            <Pressable onPress={onSave} accessibilityRole="button" style={({ pressed }) => [styles.saveButton, pressed && styles.pressed]}>
              <Text style={styles.saveLabel} maxFontSizeMultiplier={1.2}>
                Save
              </Text>
              {saveName ? (
                <Text style={styles.saveTo} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  to {saveName}
                </Text>
              ) : null}
            </Pressable>
            <Pressable
              onPress={onChooseList}
              accessibilityRole="button"
              accessibilityLabel={`Choose where to save, now ${saveName ?? 'the song’s list'}`}
              style={({ pressed }) => [styles.choose, pressed && styles.pressed]}
            >
              <ChevronDown size={IconSize.md} color={R.onSolid} strokeWidth={2} />
            </Pressable>
          </View>
        )}
        {known || unsaid ? null : (
          <SquishPressable onPress={onKnow} accessibilityRole="button" style={[styles.button, styles.half, styles.knowButton]}>
            <Text style={styles.knowLabel} maxFontSizeMultiplier={1.2}>
              I know this
            </Text>
          </SquishPressable>
        )}
      </View> : null}
    </Animated.View>
  );
}

/** A button that waits for the word to be chosen. */
function Unsaid({ label }: { label: string }) {
  return (
    <Pressable disabled accessibilityRole="button" accessibilityState={{ disabled: true }} style={[styles.button, styles.half, styles.disabled]}>
      <Text style={styles.disabledLabel} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The words the line may mean, the likeliest first: the dictionary form and its meaning. A choice, not a test. */
function Options({ options, chosen, knowledgeOf, onChoose }: { options: readonly WordOption[]; chosen: number | undefined; knowledgeOf: (wordId: number) => WordKnowledge; onChoose: (wordId: number) => void }) {
  return (
    <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Which word is it?">
      <Text style={styles.which} maxFontSizeMultiplier={1.2}>
        Which word?
      </Text>
      {options.map((option) => {
        const on = option.wordId === chosen;
        const knowledge = knowledgeOf(option.wordId);
        const reading = option.base.some((p) => p.reading);
        return (
          <Pressable
            key={option.wordId}
            onPress={() => onChoose(option.wordId)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && styles.pressed]}
          >
            <View style={[styles.radio, on && styles.radioOn]} />
            <View style={styles.optionWord}>
              {option.base.map((part, n) => (
                <View key={n} style={styles.unit}>
                  {reading ? (
                    <Text style={styles.reading} maxFontSizeMultiplier={1.2}>
                      {part.reading ?? ' '}
                    </Text>
                  ) : null}
                  <Text style={styles.baseForm} maxFontSizeMultiplier={1.3}>
                    {part.text}
                  </Text>
                </View>
              ))}
            </View>
            <Text style={styles.optionGloss} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {option.gloss}
            </Text>
            {knowledge === 'new' ? null : (
              <Text style={knowledge === 'learning' ? styles.savedLabel : styles.disabledLabel} maxFontSizeMultiplier={1.2}>
                {knowledge === 'learning' ? 'Saved' : 'Known'}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** "笑う · て-form" with furigana, then each ending on its own line with its short meaning (amber: not met yet); a tap opens its grammar. */
function Ending({ ending, onGrammar }: { ending: WordEnding; onGrammar: (id: string) => void }) {
  const { base, parts } = ending;
  const reading = base ? base.parts.map((p) => p.reading ?? p.text).join('') : '';
  const spelled = base ? base.parts.map((p) => p.text).join('') : '';
  return (
    <View style={styles.ending}>
      {base ? (
        <View style={styles.baseRow} accessible accessibilityLabel={`${reading}, ${base.form}`}>
          {base.parts.map((part, n) => (
            <View key={n} style={styles.unit}>
              {reading !== spelled ? (
                <Text style={styles.reading} maxFontSizeMultiplier={1.2}>
                  {part.reading ?? ' '}
                </Text>
              ) : null}
              <Text style={styles.baseForm} maxFontSizeMultiplier={1.3}>
                {part.text}
              </Text>
            </View>
          ))}
          <Text style={styles.baseForm} maxFontSizeMultiplier={1.3}>{` · ${base.form}`}</Text>
        </View>
      ) : null}
      {parts.map((part, n) =>
        // A conjugated ending with no meaning to give is already named by the form above.
        part.meaning === null && base ? null : (
          <Text
            key={n}
            onPress={part.patternId ? () => onGrammar(part.patternId as string) : undefined}
            accessibilityRole={part.patternId ? 'button' : 'text'}
            style={styles.endingPart}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel={`${part.text}${part.meaning ? `, ${part.meaning}` : ''}${part.isNew ? ', new' : ''}`}
          >
            <Text style={part.isNew ? styles.endingNew : styles.endingText}>{part.text}</Text>
            {part.meaning ? `  ${part.meaning}` : ''}
            {part.isNew ? <Text style={styles.endingNew}> · new</Text> : null}
            {part.patternId ? <Text style={styles.endingText}> ›</Text> : null}
          </Text>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ending: {
    alignItems: 'flex-start',
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Scrim.hairline,
    gap: Spacing.xs,
  },
  baseRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  baseForm: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  endingPart: {
    paddingVertical: Spacing.xs,
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
  endingText: {
    fontFamily: Fonts.uiBold,
    color: R.indigoText,
  },
  endingNew: {
    fontFamily: Fonts.uiBold,
    color: R.amberText,
  },
  options: {
    marginTop: Spacing.sm,
    gap: Spacing.xs,
  },
  which: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.sm,
    borderWidth: 1.5,
    borderColor: R.border,
    borderRadius: Radius.sm,
  },
  optionOn: {
    borderColor: R.indigoText,
  },
  radio: {
    width: Spacing.md,
    height: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: R.textSecondary,
  },
  radioOn: {
    borderColor: R.indigoText,
    backgroundColor: R.indigoText,
  },
  optionWord: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  optionGloss: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    backgroundColor: R.surface,
    borderTopWidth: 1,
    borderTopColor: Scrim.hairline,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  word: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: 16,
    color: R.text,
  },
  base: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    lineHeight: 36,
    color: R.text,
  },
  gloss: {
    marginTop: Spacing.xs,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
  },
  missing: {
    color: R.textSecondary,
  },
  grammarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    marginTop: Spacing.xs,
  },
  grammarLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.indigoText,
  },
  actions: {
    flexDirection: 'row',
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  half: {
    flex: 1,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
  },
  /** One pill: Save, and where to. */
  save: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderRadius: Radius.pill,
    backgroundColor: R.sageFill,
  },
  saveButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    // the words sit in the middle of the whole pill, not of what the arrow leaves
    paddingLeft: 48,
  },
  saveTo: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: 16,
    color: R.onSolid,
  },
  choose: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: Scrim.hairline,
  },
  saveLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.onSolid,
  },
  savedButton: {
    borderWidth: 1.5,
    borderColor: R.sageText,
  },
  savedLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.sageText,
  },
  disabled: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  disabledLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.textSecondary,
  },
  hearButton: {
    borderWidth: 1.5,
    borderColor: R.indigoText,
  },
  hearLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.indigoText,
  },
  knowButton: {
    borderWidth: 1.5,
    borderColor: R.border,
  },
  knowLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
