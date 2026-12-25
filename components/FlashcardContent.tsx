import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { LineClip } from '@/components/songs/LineClip';
import { GrammarSheet } from '@/components/GrammarSheet';
import { PitchAccent } from '@/components/PitchAccent';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { Section } from '@/components/Section';
import { SentencePieces } from '@/components/SentencePieces';
import { SlippingStrip } from '@/components/review/SlippingStrip';
import { WordBadges } from '@/components/WordBadges';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getCardExample, getCustomSentences, getKanjiDetails, getWordDetails, type CardExample } from '@/services/db';
import { useDisplayStore } from '@/store/displayStore';
import { READING_TYPE_LABELS, type CustomSentence, type KanjiDetails, type WordDetails } from '@/types/kanji';
import { SLIP_LAPSES, type CardStyle, type Flashcard } from '@/types/review';
import { cardGrammar } from '@/utils/cardGrammar';
import { contextParts, type ContextPart } from '@/utils/contextCard';
import { AI_EXAMPLE_LABEL, isAiExample } from '@/utils/exampleRanking';
import { cardWords } from '@/utils/exampleWords';
import { wordType } from '@/utils/partOfSpeech';
import { isAiTranslation, savedLineClip, savedLineSource } from '@/utils/savedLines';
import { spokenReadings } from '@/utils/reviewPrompt';
import { parseRubyText, rubySpokenText, stripRuby } from '@/utils/ruby';
import { speakAutomatically, speakJapanese } from '@/utils/speech';
import { wordBadges } from '@/utils/grammarNotes';
import { politeVerb, type PoliteVerb } from '@/utils/wordReview';

const WORDS_ON_KANJI_CARD = 3;
const SENSES_ON_WORD_CARD = 3;
/** A word alone on the front, in points; a long one is set smaller so it stays on one line, down to `Type.xxl`. */
const FRONT_WORD = 56;
/** The kanji on the front; smaller on a short phone, so the answer starts above the rating buttons. */
const FRONT_KANJI = 120;
const FRONT_KANJI_SHORT = 88;
const SHORT_SCREEN = 700;

/** The size that keeps `characters` on one line of `room` points, between `Type.xxl` and `largest`. */
function fitSize(characters: number, room: number, largest: number): number {
  // A point under, since each character is laid out (and rounded) on its own.
  return Math.max(Type.xxl, Math.min(largest, Math.floor(room / characters) - 1));
}

type Loaded =
  | { kind: 'kanji'; refId: number; kanji: KanjiDetails; sentences: CustomSentence[] }
  | { kind: 'word'; refId: number; word: WordDetails };

/** What the learner should recall, under the front. */
export function frontQuestion(card: Flashcard, style: CardStyle): string {
  if (style === 'listen') return 'Listen, then recall the meaning.';
  if (style === 'produce') return 'How do you say this in Japanese?';
  if (style === 'context') return 'Recall the marked word’s reading and meaning.';
  return `Recall the ${card.kind === 'kanji' ? 'readings and meaning' : 'reading and meaning'}.`;
}

/**
 * Card front, on the flat page: a quiet line saying what the card is, then the kanji or word alone, with optional
 * hints (ふりがな reveals the reading, 🔊 says it; or the reading from the start with "Reading on card fronts").
 * Listen: only the sound. Produce: only the meaning. Context: the line the learner saved the word from, the word
 * marked (read, when the line is gone). Once `answered`, the word takes its furigana where it stands: every word
 * keeps the reading line free above it, so nothing moves. Hints don't change how the card is rated.
 */
export function FlashcardFront({
  card,
  style = 'read',
  answered = false,
  hideKind = false,
  note,
}: {
  card: Flashcard;
  style?: CardStyle;
  /** The back is showing: the headword gets its reading. */
  answered?: boolean;
  /** The screen's title already says Kanji or My words. */
  hideKind?: boolean;
  /** Said last on the line above ("Practice"). */
  note?: string | null;
}) {
  const { colors } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const kanjiSize = height < SHORT_SCREEN ? FRONT_KANJI_SHORT : FRONT_KANJI;
  const politeVerbs = useDisplayStore((s) => s.politeVerbs);
  const alwaysReading = useDisplayStore((s) => s.cardFrontReading);
  const [revealed, setRevealed] = useState(false);
  // A kanji's first on and kun reading, for its hint and audio.
  const [kanjiReading, setKanjiReading] = useState<string | null>(null);
  // A context card's saved line, split around the word, and where it is from (for the card it was loaded for).
  const [loadedContext, setContext] = useState<{ refId: number; parts: ContextPart[]; source: string; clip: ReturnType<typeof savedLineClip> } | null>(null);
  const context = style === 'context' && loadedContext?.refId === card.refId ? loadedContext : null;
  const polite =
    politeVerbs && card.kind === 'word' && card.reading
      ? politeVerb({ word: card.label, reading: card.reading, conjugation: card.conjugation, furigana: card.furigana })
      : null;
  const spoken = card.kind === 'word' ? (polite?.reading ?? card.reading ?? card.label) : kanjiReading;
  const showReading = (revealed || alwaysReading || answered) && style === 'read';

  // The word as drawn. Without its reading it is plain text, so neither the screen nor VoiceOver can give it away.
  const written = polite?.written ?? card.label;
  const reading = polite?.reading ?? card.reading;
  const furigana = polite?.furigana ?? card.furigana;
  const segments = !showReading
    ? [{ text: written }]
    : furigana.length > 0
      ? furigana
      : [{ text: written, reading: reading && reading !== written ? reading : undefined }];
  const conjugation = polite ? null : card.conjugation;
  const characters = written.length + (conjugation === 'adj-na' || conjugation === 'adj-no' ? 1 : 0);
  const room = (width - Spacing.md * 2) / Math.min(fontScale, MaxScale.display);
  const wordSize = fitSize(characters, room, FRONT_WORD);

  useEffect(() => {
    if (card.kind !== 'kanji') return;
    let active = true;
    getKanjiDetails(card.label)
      .then((kanji) => {
        if (active && kanji) setKanjiReading(spokenReadings(kanji));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [card.kind, card.label]);

  useEffect(() => {
    if (style !== 'context' || card.kind !== 'word') return;
    let active = true;
    getCardExample([], card.refId)
      .then((example) => {
        if (active && example?.saved && example.proven) {
          const parts = contextParts(example.saved.text, example.pieces, card.refId, [card.label, card.written ?? null, card.reading]);
          setContext({ refId: card.refId, parts, source: savedLineSource(example.saved), clip: savedLineClip(example.saved) });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [style, card.kind, card.refId, card.label, card.written, card.reading]);

  // A listening card says the word as soon as it appears.
  useEffect(() => {
    if (style === 'listen' && spoken) void speakJapanese(spoken);
  }, [style, spoken]);

  const tag = [
    hideKind ? null : card.kind === 'kanji' ? 'Kanji' : 'Word',
    style === 'listen' ? 'By ear' : style === 'produce' ? 'In Japanese' : context ? 'In context' : null,
    // A kanji card's kanji has been written already: only the card is new.
    card.isNew ? (card.kind === 'kanji' ? 'First card' : 'New') : null,
    note,
  ]
    .filter(Boolean)
    .join(' · ');
  const tagLine = tag ? <Text style={[styles.tag, { color: colors.textSecondary }]}>{tag}</Text> : null;

  if (context) {
    return (
      <View style={styles.front}>
        {tagLine}
        <Text style={[styles.contextLine, { color: colors.text }]}>
          {context.parts.map((part, i) => (
            <Text
              key={i}
              style={part.target ? [styles.contextTarget, { color: colors.indigoText }] : undefined}
            >
              {part.text}
            </Text>
          ))}
        </Text>
        <Text style={[styles.contextSource, { color: colors.textSecondary }]}>{context.source}</Text>
        {context.clip ? <LineClip {...context.clip} /> : null}
      </View>
    );
  }

  // A word in kana is its own reading, and an answered card shows it.
  const canReveal = !answered && !alwaysReading && card.label !== card.reading;

  return (
    <View style={styles.front}>
      {tagLine}
      {style === 'listen' && spoken ? (
        <View style={styles.listen}>
          <AudioButton text={spoken} size={56} label="Hear the word again" />
        </View>
      ) : style === 'produce' ? (
        <Text style={[styles.produce, { color: colors.text }]}>{card.meaning ?? card.label}</Text>
      ) : card.kind === 'word' ? (
        <RubyWord
          segments={segments}
          conjugation={conjugation}
          fontSize={wordSize}
          maxFontSizeMultiplier={MaxScale.display}
        />
      ) : (
        <Text
          style={[styles.frontKanji, { color: colors.text, fontSize: kanjiSize, lineHeight: kanjiSize * 1.25 }]}
          maxFontSizeMultiplier={MaxScale.display}
        >
          {card.label}
        </Text>
      )}
      {style === 'read' && (canReveal || spoken) ? (
        <View style={styles.hints}>
          {spoken ? <AudioButton text={spoken} size={IconSize.lg} label="Hear it" box={44} /> : null}
          {canReveal ? (
            <Pressable
              onPress={() => setRevealed((on) => !on)}
              accessibilityRole="button"
              accessibilityState={{ selected: revealed }}
              accessibilityLabel={revealed ? 'Hide the reading' : 'Show the reading'}
              style={({ pressed }) => [
                styles.hint,
                { backgroundColor: revealed ? colors.indigoSoft : 'transparent', opacity: pressed ? PRESSED_OPACITY : 1 },
              ]}
            >
              <Text style={[styles.hintLabel, { color: colors.indigoText }]}>ふりがな</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {/* Under the hints, so they stay under the finger; the back lists a kanji's readings in full. */}
      {card.kind === 'kanji' && showReading && kanjiReading && !answered ? (
        <Text style={[styles.frontReading, { color: colors.indigoText }]}>{kanjiReading.replace(/-/g, '〜').replace(/\./g, '・')}</Text>
      ) : null}
    </View>
  );
}

/**
 * Card back: reading, pitch and meaning, then the rest, loaded for the card. `style`: the front's, which already plays
 * a context card's line. `headed`: the front already shows the word with its reading and sound, so it isn't repeated.
 */
export function FlashcardBack({
  card,
  style = 'read',
  headed = false,
}: {
  card: Flashcard;
  style?: CardStyle;
  headed?: boolean;
}) {
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    (async (): Promise<Loaded | null> => {
      if (card.kind === 'kanji') {
        const kanji = await getKanjiDetails(card.label);
        return kanji ? { kind: 'kanji', refId: card.refId, kanji, sentences: await getCustomSentences(kanji.id) } : null;
      }
      const word = await getWordDetails(card.refId);
      return word ? { kind: 'word', refId: card.refId, word } : null;
    })()
      .then((result) => {
        if (!active) return;
        if (result) setLoaded(result);
        else setFailed(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [card.kind, card.refId, card.label]);

  const current = loaded?.kind === card.kind && loaded.refId === card.refId ? loaded : null;
  const politeVerbs = useDisplayStore((s) => s.politeVerbs);

  // Say the word, or the kanji's readings, once the back is shown.
  useEffect(() => {
    if (!current) return;
    if (current.kind === 'kanji') speakAutomatically(spokenReadings(current.kanji));
    else speakAutomatically(((politeVerbs && politeVerb(current.word)) || current.word).reading);
  }, [current, politeVerbs]);

  if (!current) {
    return failed ? (
      <Text style={[styles.body, { color: colors.vermilionText }]}>This card could not be loaded.</Text>
    ) : (
      <ActivityIndicator color={colors.indigo} />
    );
  }
  // A card that keeps slipping gets its note (to edit) and what it may be mixed up with, right after the answer.
  const lapses = card.memory?.lapses ?? 0;
  const slipping = lapses >= SLIP_LAPSES;
  const noteSaved = (note: string | null) =>
    setLoaded((l) =>
      !l ? l : l.kind === 'kanji' ? { ...l, kanji: { ...l.kanji, note } } : { ...l, word: { ...l.word, note } },
    );
  const strip = slipping ? (
    <SlippingStrip
      lapses={lapses}
      subject={current.kind === 'kanji' ? { kind: 'kanji', kanji: current.kanji } : { kind: 'word', word: current.word }}
      onNoteSaved={noteSaved}
    />
  ) : null;
  return current.kind === 'kanji' ? (
    <KanjiBack kanji={current.kanji} sentences={current.sentences} strip={strip} />
  ) : (
    <WordBack
      word={current.word}
      polite={politeVerbs ? politeVerb(current.word) : null}
      playable={style !== 'context'}
      headed={headed}
      strip={strip}
    />
  );
}

function KanjiBack({ kanji, sentences, strip }: { kanji: KanjiDetails; sentences: CustomSentence[]; strip: ReactNode }) {
  const { colors } = useTheme();
  const words = cardWords(kanji.words, kanji.literal, WORDS_ON_KANJI_CARD);
  const line = { borderBottomColor: colors.border };
  return (
    <View style={styles.back}>
      <View>
        <ReadingLine label={READING_TYPE_LABELS.on} readings={kanji.onyomi} />
        <ReadingLine label={READING_TYPE_LABELS.kun} readings={kanji.kunyomi} />
      </View>
      <Text style={[styles.meaning, { color: colors.text }]}>{kanji.meanings.slice(0, 4).join(', ')}</Text>
      {/* The strip holds the note of a card that keeps slipping. */}
      {strip ?? (kanji.note ? <Text style={[styles.note, { color: colors.textSecondary }]}>{kanji.note}</Text> : null)}
      {words.length > 0 ? (
        <Section title="Words">
          <View>
            {words.map((word) => (
              <View key={word.id} style={[styles.row, line]}>
                <View style={styles.rowText}>
                  <RubyWord segments={word.furigana} conjugation={word.conjugation} fontSize={Type.xl} highlight={kanji.literal} />
                  <Text style={[styles.translation, { color: colors.textSecondary }]}>{word.meaning}</Text>
                </View>
                <AudioButton text={word.reading} size={IconSize.md} box={44} />
              </View>
            ))}
          </View>
        </Section>
      ) : null}
      {sentences.length > 0 ? (
        <Section title="My sentences">
          <View>
            {sentences.slice(0, 2).map((sentence) => {
              const segments = parseRubyText(sentence.text);
              return (
                <View key={sentence.id} style={[styles.row, line]}>
                  <View style={styles.rowText}>
                    <RubyText segments={segments} fontSize={Type.lg} highlight={kanji.literal} />
                    {sentence.translation ? (
                      <Text style={[styles.translation, { color: colors.textSecondary }]}>{sentence.translation}</Text>
                    ) : null}
                  </View>
                  <AudioButton text={rubySpokenText(segments)} size={IconSize.md} label="Read sentence aloud" box={44} />
                </View>
              );
            })}
          </View>
        </Section>
      ) : null}
    </View>
  );
}

/** `polite`: a verb's ます form, shown as the headword until the learner has met the dictionary form. */
function WordBack({
  word,
  polite,
  playable,
  headed,
  strip,
}: {
  word: WordDetails;
  polite: PoliteVerb | null;
  playable: boolean;
  headed: boolean;
  strip: ReactNode;
}) {
  const { colors } = useTheme();
  // The example the learner can read best, with furigana; the plain first sentence until it is ready.
  const [example, setExample] = useState<CardExample | null>(null);
  useEffect(() => {
    let active = true;
    getCardExample(word.sentences, word.id)
      .then((found) => {
        if (active) setExample(found);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [word.sentences, word.id]);
  const sentence = example?.sentence ?? word.sentences[0];
  const clip = playable && example?.saved ? savedLineClip(example.saved) : null;
  // The one grammar line for the word (よく vs たくさん); a tap opens the refresher without leaving the review.
  const grammar = useMemo(() => cardGrammar(word), [word]);
  const [grammarOpen, setGrammarOpen] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const shown = polite ?? word;
  // Beside its speaker (44 and the gap), the word keeps to one line where it can.
  const characters = shown.furigana.reduce((n, s) => n + s.text.length, 0) + (word.conjugation === 'adj-na' && !polite ? 1 : 0);
  const wordSize = fitSize(characters, (width - Spacing.md * 2 - 44 - Spacing.ms) / Math.min(fontScale, MaxScale.display), TextStyles.jpLead.fontSize);
  const type = wordType(word.senses, word.conjugation);
  const senses = word.senses.slice(0, SENSES_ON_WORD_CARD);
  return (
    <View style={styles.back}>
      <View style={styles.answer}>
        {headed ? null : (
          <View style={styles.wordHeader}>
            <View style={styles.headword}>
              <RubyWord
                segments={shown.furigana}
                conjugation={polite ? null : word.conjugation}
                fontSize={wordSize}
                maxFontSizeMultiplier={MaxScale.display}
              />
            </View>
            <AudioButton text={shown.reading} size={IconSize.lg} box={44} />
          </View>
        )}
        {/* The dictionary form's pitch (Kanjium), as on the word page. */}
        <PitchAccent reading={word.reading} accents={word.pitch} fontSize={Type.md} />
      </View>
      <View style={styles.senses}>
        {senses.map((sense, index) => (
          <Text key={index} style={[index === 0 ? styles.meaning : styles.sense, { color: colors.text }]}>
            {senses.length > 1 ? <Text style={{ color: colors.textSecondary }}>{index + 1}. </Text> : null}
            {sense.glosses.join('; ')}
          </Text>
        ))}
        {type ? <Text style={[styles.wordType, { color: colors.textSecondary }]}>{type}</Text> : null}
        <WordBadges badges={wordBadges(word)} />
      </View>
      {strip}
      {grammar ? (
        <Section title="Grammar">
          <Pressable
            onPress={() => setGrammarOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Grammar: ${stripRuby(grammar.line)}`}
            accessibilityHint={`Opens ${stripRuby(grammar.pattern.title)}`}
            style={({ pressed }) => [styles.grammar, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <RubyNote text={grammar.line} style={[styles.sense, { color: colors.text }]} />
          </Pressable>
          <GrammarSheet patternId={grammarOpen ? grammar.pattern.id : null} onClose={() => setGrammarOpen(false)} links={false} />
        </Section>
      ) : null}
      {word.kanji.length > 0 ? (
        <Section title="Kanji">
          <View>
            {word.kanji.map((k) => (
              <View key={k.id} style={styles.kanjiRow} accessible>
                <Text style={[styles.kanjiLiteral, { color: colors.text }]}>{k.literal}</Text>
                <Text style={[styles.translation, styles.rowText, { color: colors.textSecondary }]}>{k.meanings[0] ?? ''}</Text>
              </View>
            ))}
          </View>
        </Section>
      ) : null}
      {sentence ? (
        <Section title={example?.saved ? 'From your videos' : 'Example'}>
          <View style={styles.sentence}>
            <View style={styles.rowText}>
              {example ? (
                <SentencePieces pieces={example.pieces} fontSize={Type.lg} />
              ) : (
                <Text style={[styles.exampleJapanese, { color: colors.text }]}>{sentence.japanese}</Text>
              )}
              {sentence.english ? (
                <Text
                  style={[styles.translation, { color: colors.textSecondary }]}
                  accessibilityLabel={
                    isAiTranslation(example?.saved?.translationBy)
                      ? `Translated by the AI on the PC, it may be wrong: ${sentence.english}`
                      : isAiExample(sentence.flags)
                        ? `${AI_EXAMPLE_LABEL}: ${sentence.english}`
                        : undefined
                  }
                >
                  {isAiTranslation(example?.saved?.translationBy) || isAiExample(sentence.flags) ? (
                    <Text style={{ color: colors.amberText }}>✦ </Text>
                  ) : null}
                  {sentence.english}
                </Text>
              ) : null}
              {example?.saved ? (
                <Text style={[styles.translation, { color: colors.textSecondary }]}>{savedLineSource(example.saved)}</Text>
              ) : null}
            </View>
            <AudioButton text={sentence.japanese} size={IconSize.md} label="Read sentence aloud" box={44} />
          </View>
          {clip ? <LineClip {...clip} /> : null}
        </Section>
      ) : null}
    </View>
  );
}

function ReadingLine({ label, readings }: { label: string; readings: string[] }) {
  const { colors } = useTheme();
  if (readings.length === 0) return null;
  return (
    <View style={styles.readingLine}>
      <Text style={[styles.readingLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.readings, { color: colors.text }]}>
        {readings.map((r) => r.replace(/-/g, '〜').replace('.', '・')).join('、')}
      </Text>
      <AudioButton text={readings[0]} size={IconSize.md} box={44} />
    </View>
  );
}

const styles = StyleSheet.create({
  front: {
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  tag: {
    ...TextStyles.meta,
  },
  frontKanji: {
    fontFamily: Fonts.kanji,
  },
  frontReading: {
    ...TextStyles.jpRow,
  },
  listen: {
    paddingVertical: Spacing.lg,
  },
  contextLine: {
    ...TextStyles.jpSentence,
  },
  contextTarget: {
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  contextSource: {
    ...TextStyles.meta,
    fontFamily: Fonts.ui,
  },
  produce: {
    ...TextStyles.title,
  },
  hints: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    // The speaker's glyph lines up with the headword's edge.
    marginLeft: -Spacing.ms + 2,
  },
  hint: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.ms,
    borderRadius: Radius.md,
  },
  hintLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  back: {
    gap: Spacing.lg,
  },
  answer: {
    gap: Spacing.sm,
  },
  meaning: {
    ...TextStyles.body,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  note: {
    ...TextStyles.body,
  },
  readingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
  },
  wordType: {
    ...TextStyles.rowDetail,
  },
  readingLabel: {
    fontFamily: Fonts.kanji,
    fontSize: Type.md,
    minWidth: 18,
  },
  readings: {
    ...TextStyles.jpRow,
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: Spacing.xs,
  },
  translation: {
    ...TextStyles.rowDetail,
  },
  sentence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.ms,
  },
  headword: {
    flex: 1,
  },
  senses: {
    gap: Spacing.xs,
  },
  sense: {
    ...TextStyles.body,
  },
  grammar: {
    minHeight: 44,
    justifyContent: 'center',
  },
  kanjiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
  },
  kanjiLiteral: {
    ...TextStyles.jpRow,
    minWidth: Spacing.xl,
  },
  exampleJapanese: {
    ...TextStyles.jpRow,
    fontSize: Type.lg,
  },
  body: {
    ...TextStyles.body,
  },
});
