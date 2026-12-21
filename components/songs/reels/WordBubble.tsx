import { Check, ChevronDown, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import type { SongPiece, WordKnowledge } from '@/utils/reelsFeed';
import { placeBubble, type Rect, type Size } from '@/utils/reelsView';
import type { WordEnding } from '@/utils/songEndings';

import { RAIL_ZONE, R, Scrim } from './palette';
import { Pips } from './Pips';

interface WordBubbleProps {
  piece: SongPiece;
  /** The word's form and what follows it; null: sung as the dictionary has it, with nothing after. */
  ending: WordEnding | null;
  knowledge: WordKnowledge;
  /** How often the saved word has been met again, 0..3. */
  pips: number;
  /** The three pips just filled: they pulse. */
  pulse?: boolean;
  reduceMotion?: boolean;
  /** The word's place on the screen (window coordinates). */
  anchor: Rect;
  screen: Size;
  topInset: number;
  bottomInset: number;
  onSave: () => void;
  /** Where Save puts the word; null for the song's list (the default, not spelled out). */
  saveName: string | null;
  onChooseList: () => void;
  onHear: () => void;
  onKnow: () => void;
}

/**
 * The bubble over a tapped word: the word with furigana, its gloss, Save (or "Saved" with its three pips), Hear it and
 * "I know this". Placed above the word (below when there is no room), clear of the rail.
 */
export function WordBubble({ piece, ending, saveName, onChooseList, knowledge, pips, pulse, reduceMotion, anchor, screen, topInset, bottomInset, onSave, onHear, onKnow }: WordBubbleProps) {
  const [size, setSize] = useState<Size | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };
  const spot = size ? placeBubble(anchor, size, screen, { railZone: RAIL_ZONE, topInset, bottomInset }) : null;
  const parts = piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }];
  const anyReading = parts.some((p) => p.reading);
  const saved = knowledge === 'learning';
  const known = knowledge === 'known';
  const newEnding = !!ending && ending.newPatterns.length > 0;

  return (
    <View
      onLayout={onLayout}
      style={[styles.bubble, { maxWidth: screen.width - RAIL_ZONE - 10 }, spot ? { left: spot.left, top: spot.top } : styles.measuring]}
    >
      <View style={styles.word} accessible accessibilityLabel={`${piece.surface}${piece.reading ? `, ${piece.reading}` : ''}`}>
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
      {piece.gloss ? (
        <Text style={styles.gloss} maxFontSizeMultiplier={1.3}>
          {piece.gloss}
        </Text>
      ) : null}
      {ending ? <Ending ending={ending} /> : null}
      {saved ? <Pips count={pips} pulse={pulse} reduceMotion={reduceMotion} /> : null}
      <View style={styles.actions}>
        {known ? (
          <View style={[styles.button, styles.disabled]} accessibilityRole="text">
            <Text style={styles.disabledLabel}>{newEnding ? 'Word known · new ending' : 'Known'}</Text>
          </View>
        ) : saved ? (
          <View style={[styles.button, styles.savedButton]} accessible accessibilityLabel="Saved" accessibilityRole="text">
            <Check size={IconSize.sm} color={R.sageText} strokeWidth={2} />
            <Text style={styles.savedLabel}>Saved</Text>
          </View>
        ) : (
          <View style={styles.saveGroup}>
            <SquishPressable onPress={onSave} accessibilityRole="button" style={[styles.button, styles.saveButton]}>
              <Text style={styles.saveLabel}>Save</Text>
            </SquishPressable>
            <Pressable
              onPress={onChooseList}
              accessibilityRole="button"
              accessibilityLabel={`Choose where to save, now ${saveName ?? 'the song’s list'}`}
              style={({ pressed }) => [styles.choose, pressed && styles.pressed]}
            >
              <ChevronDown size={IconSize.md} color={R.text} strokeWidth={2} />
            </Pressable>
          </View>
        )}
        <SquishPressable onPress={onHear} accessibilityRole="button" style={[styles.button, styles.hearButton]}>
          <Play size={IconSize.sm} color={R.indigoText} fill={R.indigoText} />
          <Text style={styles.hearLabel}>Hear it</Text>
        </SquishPressable>
        {known ? null : (
          <Pressable onPress={onKnow} accessibilityRole="button" style={({ pressed }) => [styles.know, pressed && styles.pressed]}>
            <Text style={styles.knowLabel}>I know this</Text>
          </Pressable>
        )}
      </View>
      {!known && !saved && saveName ? (
        <Text style={styles.saveTo} numberOfLines={1} maxFontSizeMultiplier={1.3}>
          to {saveName}
        </Text>
      ) : null}
    </View>
  );
}

/** "笑う · て-form" with furigana, then each ending on its own line with its short meaning (amber: not met yet). */
function Ending({ ending }: { ending: WordEnding }) {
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
          <Text key={n} style={styles.endingPart} maxFontSizeMultiplier={1.3} accessibilityLabel={`${part.text}${part.meaning ? `, ${part.meaning}` : ''}${part.isNew ? ', new' : ''}`}>
            <Text style={part.isNew ? styles.endingNew : styles.endingText}>{part.text}</Text>
            {part.meaning ? `  ${part.meaning}` : ''}
            {part.isNew ? <Text style={styles.endingNew}> · new</Text> : null}
          </Text>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ending: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Scrim.hairline,
    gap: Spacing.xs,
  },
  baseRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  baseForm: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  endingPart: {
    textAlign: 'center',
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
  saveGroup: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  choose: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Scrim.hairline,
  },
  saveTo: {
    marginTop: Spacing.xs,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  bubble: {
    position: 'absolute',
    minWidth: 200,
    paddingHorizontal: Spacing.md - 2,
    paddingTop: Spacing.sm + 2,
    paddingBottom: Spacing.md - 2,
    alignItems: 'center',
    backgroundColor: Scrim.bubble,
    borderColor: Scrim.hairline,
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
  measuring: {
    left: 0,
    top: 0,
    opacity: 0,
  },
  word: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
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
    marginTop: 2,
    textAlign: 'center',
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.text,
  },
  actions: {
    alignSelf: 'stretch',
    marginTop: Spacing.sm + 2,
    gap: Spacing.sm,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
  },
  saveButton: {
    backgroundColor: R.sageFill,
  },
  saveLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.onSolid,
  },
  savedButton: {
    borderWidth: 2,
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
    borderWidth: 2,
    borderColor: R.indigoText,
  },
  hearLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.indigoText,
  },
  know: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  knowLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
