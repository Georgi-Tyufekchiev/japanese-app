import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { LineClip } from '@/components/songs/LineClip';
import { GrammarSheet } from '@/components/GrammarSheet';
import { PitchAccent } from '@/components/PitchAccent';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { SentencePieces } from '@/components/SentencePieces';
import { SlippingStrip } from '@/components/review/SlippingStrip';
import { WordBadges } from '@/components/WordBadges';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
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

type Loaded =
  | { kind: 'kanji'; refId: number; kanji: KanjiDetails; sentences: CustomSentence[] }
  | { kind: 'word'; refId: number; word: WordDetails };

/** What the learner should recall, under the front. */
export function frontQuestion(card: Flashcard, style: CardStyle): string {
  if (style === 'listen') return 'Listen, then recall what it means.';
  if (style === 'produce') return 'How do you say this in Japanese?';
  if (style === 'context') return 'Recall the reading and meaning of the marked word, as used in this line.';
  return `Recall the ${card.kind === 'kanji' ? 'readings and meaning' : 'reading and meaning'}, then show the answer.`;
}

/**
 * Card front. Read: the kanji or word, with optional hints (ふりがな reveals the reading, 🔊 says it; or the
 * reading from the start with "Reading on card fronts"). Listen: only the sound. Produce: only the meaning.
 * Context: the line the learner saved the word from, the word marked (read, when the line is gone).
 * Hints don't change how the card is rated: rate how well you knew it.
 */
export function FlashcardFront({ card, style = 'read' }: { card: Flashcard; style?: CardStyle }) {
  const { colors } = useTheme();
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
  const showReading = (revealed || alwaysReading) && style === 'read';
  // large text: the な rides on the 60 pt headword
  const naStyle = { color: colors.amber };
  const noStyle = { color: colors.textSecondary };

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
        if (active && example?.saved) {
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
    card.kind === 'kanji' ? 'Kanji' : 'Word',
    style === 'listen' ? 'by ear' : style === 'produce' ? 'in Japanese' : context ? 'in context' : null,
    // A kanji card's kanji has been written already: only the card is new.
    card.isNew ? (card.kind === 'kanji' ? 'First card' : 'New') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  if (context) {
    return (
      <View style={styles.front}>
        <Text style={[styles.tag, { color: colors.textSecondary }]}>{tag}</Text>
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

  return (
    <View style={styles.front}>
      <Text style={[styles.tag, { color: card.isNew ? colors.indigoText : colors.textSecondary }]}>{tag}</Text>
      {style === 'listen' && spoken ? (
        <View style={styles.listen}>
          <AudioButton text={spoken} size={56} label="Hear the word again" />
        </View>
      ) : style === 'produce' ? (
        <Text style={[styles.produce, { color: colors.text }]}>{card.meaning ?? card.label}</Text>
      ) : card.kind === 'word' && showReading && (polite?.furigana ?? card.furigana).length > 0 ? (
        <RubyWord
          segments={polite?.furigana ?? card.furigana}
          conjugation={polite ? null : card.conjugation}
          fontSize={48}
        />
      ) : (
        <Text
          style={[card.kind === 'kanji' ? styles.frontKanji : styles.frontWord, { color: colors.text }]}
          adjustsFontSizeToFit
          numberOfLines={1}
          maxFontSizeMultiplier={MaxScale.display}
        >
          {polite?.written ?? card.label}
          {card.conjugation === 'adj-na' && !polite ? <Text style={naStyle}>な</Text> : null}
          {card.conjugation === 'adj-no' && !polite ? <Text style={noStyle}>の</Text> : null}
        </Text>
      )}
      {card.kind === 'kanji' && showReading && kanjiReading ? (
        <Text style={[styles.frontReading, { color: colors.indigoText }]}>{kanjiReading}</Text>
      ) : null}
      {style === 'read' ? (
        <View style={styles.hints}>
          {/* A word in kana is its own reading. */}
          {!alwaysReading && card.label !== card.reading ? (
            <Pressable
              onPress={() => setRevealed((on) => !on)}
              accessibilityRole="button"
              accessibilityState={{ selected: revealed }}
              accessibilityLabel={revealed ? 'Hide the reading' : 'Show the reading'}
              hitSlop={8}
              style={[
                styles.hintChip,
                { borderColor: colors.indigo, backgroundColor: revealed ? colors.indigoSoft : 'transparent' },
              ]}
            >
              <Text style={[styles.hintLabel, { color: colors.indigoText }]}>ふりがな</Text>
            </Pressable>
          ) : null}
          {spoken ? <AudioButton text={spoken} size={IconSize.lg} label="Hear it" /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Card back: readings, meanings, vocabulary and sentences, loaded for the card. `style`: the front's, which already plays a context card's line. */
export function FlashcardBack({ card, style = 'read' }: { card: Flashcard; style?: CardStyle }) {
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
  // A card that keeps slipping gets its note (to edit) and what it may be mixed up with first.
  const lapses = card.memory?.lapses ?? 0;
  const slipping = lapses >= SLIP_LAPSES;
  const noteSaved = (note: string | null) =>
    setLoaded((l) =>
      !l ? l : l.kind === 'kanji' ? { ...l, kanji: { ...l.kanji, note } } : { ...l, word: { ...l.word, note } },
    );
  return (
    <>
      {slipping ? (
        <SlippingStrip
          lapses={lapses}
          subject={current.kind === 'kanji' ? { kind: 'kanji', kanji: current.kanji } : { kind: 'word', word: current.word }}
          onNoteSaved={noteSaved}
        />
      ) : null}
      {current.kind === 'kanji' ? (
        <KanjiBack kanji={current.kanji} sentences={current.sentences} hideNote={slipping} />
      ) : (
        <WordBack word={current.word} polite={politeVerbs ? politeVerb(current.word) : null} playable={style !== 'context'} />
      )}
    </>
  );
}

function KanjiBack({ kanji, sentences, hideNote = false }: { kanji: KanjiDetails; sentences: CustomSentence[]; hideNote?: boolean }) {
  const { colors } = useTheme();
  const words = cardWords(kanji.words, kanji.literal, WORDS_ON_KANJI_CARD);
  return (
    <View style={styles.back}>
      <Text style={[styles.meaning, { color: colors.text }]}>{kanji.meanings.slice(0, 4).join(', ')}</Text>
      {kanji.note && !hideNote ? <Text style={[styles.note, { color: colors.indigoText }]}>{kanji.note}</Text> : null}
      <ReadingLine label={READING_TYPE_LABELS.on} readings={kanji.onyomi} />
      <ReadingLine label={READING_TYPE_LABELS.kun} readings={kanji.kunyomi} />
      {words.length > 0 ? (
        <Section title="Words">
          {words.map((word) => (
            <View key={word.id} style={styles.wordRow}>
              <RubyWord segments={word.furigana} conjugation={word.conjugation} fontSize={Type.xl} highlight={kanji.literal} />
              <Text style={[styles.wordMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
                {word.meaning}
              </Text>
              <AudioButton text={word.reading} size={IconSize.md} />
            </View>
          ))}
        </Section>
      ) : null}
      {sentences.length > 0 ? (
        <Section title="My sentences">
          {sentences.slice(0, 2).map((sentence) => {
            const segments = parseRubyText(sentence.text);
            return (
              <View key={sentence.id} style={styles.sentence}>
                <View style={styles.sentenceText}>
                  <RubyText segments={segments} fontSize={Type.lg} highlight={kanji.literal} />
                  {sentence.translation ? (
                    <Text style={[styles.translation, { color: colors.textSecondary }]}>{sentence.translation}</Text>
                  ) : null}
                </View>
                <AudioButton text={rubySpokenText(segments)} size={IconSize.md} label="Read sentence aloud" />
              </View>
            );
          })}
        </Section>
      ) : null}
    </View>
  );
}

/** `polite`: a verb's ます form, shown as the headword until the learner has met the dictionary form. */
function WordBack({ word, polite, playable }: { word: WordDetails; polite: PoliteVerb | null; playable: boolean }) {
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
  return (
    <View style={styles.back}>
      <View style={styles.wordHeader}>
        <RubyWord segments={(polite ?? word).furigana} conjugation={polite ? null : word.conjugation} fontSize={Type.xxl} />
        <AudioButton text={(polite ?? word).reading} size={IconSize.lg} />
      </View>
      {/* The dictionary form's pitch (Kanjium), as on the word page. */}
      <PitchAccent reading={word.reading} accents={word.pitch} fontSize={Type.md} />
      {wordType(word.senses, word.conjugation) ? (
        <Text style={[styles.wordType, { color: colors.textSecondary }]}>{wordType(word.senses, word.conjugation)}</Text>
      ) : null}
      <View style={styles.badges}>
        <WordBadges badges={wordBadges(word)} />
      </View>
      <View style={styles.senses}>
        {word.senses.slice(0, SENSES_ON_WORD_CARD).map((sense, index) => (
          <Text key={index} style={[styles.sense, { color: colors.text }]}>
            <Text style={{ color: colors.textSecondary }}>{index + 1}. </Text>
            {sense.glosses.join('; ')}
          </Text>
        ))}
      </View>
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
          <View style={styles.kanjiChips}>
            {word.kanji.map((k) => (
              <View key={k.id} style={[styles.kanjiChip, { borderColor: colors.border }]}>
                <Text style={[styles.kanjiChipLiteral, { color: colors.text }]}>{k.literal}</Text>
                <Text style={[styles.kanjiChipMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                  {k.meanings[0] ?? ''}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      ) : null}
      {sentence ? (
        <Section title={example?.saved ? 'From your videos' : 'Example'}>
          <View style={styles.sentence}>
            <View style={styles.sentenceText}>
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
            <AudioButton text={sentence.japanese} size={IconSize.md} label="Read sentence aloud" />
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
      <AudioButton text={readings[0]} size={IconSize.md} />
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  front: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  tag: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  frontKanji: {
    fontFamily: Fonts.kanji,
    fontSize: 120,
    lineHeight: 150,
  },
  frontWord: {
    fontFamily: Fonts.kanji,
    fontSize: 60,
    lineHeight: 80,
  },
  frontReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  listen: {
    paddingVertical: Spacing.lg,
  },
  contextLine: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 35,
    textAlign: 'center',
  },
  contextTarget: {
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  contextSource: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  produce: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    lineHeight: 30,
    fontWeight: '600',
    textAlign: 'center',
  },
  hints: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  hintChip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  hintLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  back: {
    gap: Spacing.md,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '500',
    textAlign: 'center',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  readingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  wordType: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  readingLabel: {
    fontFamily: Fonts.kanji,
    fontSize: Type.sm,
    minWidth: 18,
  },
  readings: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionTitle: {
    ...SECTION_TITLE_STYLE,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
  },
  wordMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    paddingBottom: Spacing.xs,
  },
  sentence: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sentenceText: {
    flex: 1,
    gap: 2,
  },
  translation: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  badges: {
    alignItems: 'center',
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  senses: {
    gap: Spacing.xs,
  },
  sense: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 22,
  },
  grammar: {
    minHeight: 44,
    justifyContent: 'center',
  },
  kanjiChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kanjiChip: {
    width: 76,
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kanjiChipLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
  },
  kanjiChipMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    paddingHorizontal: Spacing.xs,
  },
  exampleJapanese: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlign: 'center',
  },
});
