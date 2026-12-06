import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, ChevronRight, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { InfoButton } from '@/components/InfoButton';
import { PhotoTextButton } from '@/components/PhotoTextButton';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { withNa } from '@/components/RubyWord';
import { Section } from '@/components/Section';
import { KnownToggle } from '@/components/KnownToggle';
import { WordBadges } from '@/components/WordBadges';
import { WordHeadword } from '@/components/WordHeadword';
import { PitchAccent } from '@/components/PitchAccent';
import { SentenceCard } from '@/components/SentenceCard';
import { pieceAccent, pieceFurigana, SentencePieces } from '@/components/SentencePieces';
import {
  Fonts,
  IconSize,
  leitnerColor,
  PRESSED_OPACITY,
  Radius,
  Spacing,
  Type,
  type ThemeColors,
} from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import {
  addToBreakdownHistory,
  breakDownText,
  deleteFromBreakdownHistory,
  getBreakdownHistory,
  getWordKnowledge,
  type BreakdownKanji,
  type HistoryEntry,
  type SentenceBreakdown,
} from '@/services/db';
import { leitnerName, type WordKnowledge } from '@/types/kanji';
import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { displayForm, wordBadges } from '@/utils/grammarNotes';
import { findPattern, GRAMMAR_PATTERNS, type GrammarPattern } from '@/utils/grammarPatterns';
import { posLabels } from '@/utils/partOfSpeech';
import { referenceLinksByPiece, type ReferenceLink } from '@/utils/referencePages';
import { stripRuby } from '@/utils/ruby';
import type { Piece, WordMatch } from '@/utils/sentence';
import { sentenceCards } from '@/utils/sentenceCard';

/** The grammar patterns found in a sentence, by the start of each piece they appear in. */
function patternsByPiece(pieces: readonly Piece[]): Map<number, GrammarPattern[]> {
  const byStart = new Map<number, GrammarPattern[]>();
  for (const pattern of GRAMMAR_PATTERNS) {
    for (const index of findPattern(pattern, pieces)) {
      const start = pieces[index].start;
      byStart.set(start, [...(byStart.get(start) ?? []), pattern]);
    }
  }
  return byStart;
}

/**
 * The text shade of a piece's accent, for small text (a kind label): the accents are under 4.5:1 as small text in light
 * mode. Any other colour (plain text, secondary text) is already a text colour.
 */
function textShade(accent: string, colors: ThemeColors): string {
  if (accent === colors.indigo) return colors.indigoText;
  if (accent === colors.sage) return colors.sageText;
  if (accent === colors.amber) return colors.amberText;
  if (accent === colors.vermilion) return colors.vermilionText;
  return accent;
}

/** "noun", "u-verb", ... for the piece's dictionary word. */
function kindLabel(match: WordMatch): string {
  const group = wordGroup(match.word.conjugation);
  if (group) return WORD_GROUP_LABELS[group];
  return posLabels(match.word.senses[0]?.pos ?? []).slice(0, 2).join(' · ');
}

/**
 * Sentence breakdown: paste or scan (iOS Live Text) a sentence and get it back split into words with
 * furigana, each with its dictionary form, meaning, how it is conjugated and your progress on its kanji;
 * particles and other grammar are explained. Recent sentences are kept.
 */
export default function BreakdownScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  // Opened from a grammar example: break that sentence down straight away.
  const { text: initialText } = useLocalSearchParams<{ text?: string }>();
  const { colors } = useTheme();
  const [sheetPattern, setSheetPattern] = useState<string | null>(null);
  const [input, setInput] = useState(initialText ?? '');
  const [result, setResult] = useState<SentenceBreakdown | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [furigana, setFurigana] = useState(true);
  // Per piece (by its position in the sentence), the match the learner picked among the alternatives.
  const [picked, setPicked] = useState<Record<number, WordMatch>>({});
  // Known-word tracking for the words of the sentence, by word id.
  const [knowledge, setKnowledge] = useState<Map<number, WordKnowledge>>(new Map());
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cardY = useRef<Record<number, number>>({});
  const listY = useRef(0);

  const loadHistory = useCallback(() => {
    getBreakdownHistory()
      .then(setHistory)
      .catch(() => undefined);
  }, []);

  const run = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setBusy(true);
      try {
        const breakdown = await breakDownText(clean);
        setResult(breakdown);
        setPicked({});
        cardY.current = {};
        await addToBreakdownHistory(clean);
        loadHistory();
      } catch (e) {
        Alert.alert('Could not break down the sentence', e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [loadHistory],
  );

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (initialText) void Promise.resolve(initialText).then(run);
  }, [initialText, run]);

  const matchOf = (piece: Piece): WordMatch | null =>
    piece.kind === 'word' ? (picked[piece.start] ?? piece.match) : null;

  const jumpTo = (piece: Piece) => {
    void Haptics.selectionAsync();
    const y = cardY.current[piece.start];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: listY.current + y - Spacing.sm, animated: true });
  };

  const removeFromHistory = (entry: HistoryEntry) => {
    deleteFromBreakdownHistory(entry.id)
      .then(loadHistory)
      .catch(() => undefined);
  };

  // Grammar pieces take whatever colour SentencePieces underlines them with; the legend and the grammar card follow it.
  const grammarAccent = pieceAccent({ kind: 'grammar' } as Piece, null, colors);
  const legendStyle = (accent: string, text: string) => ({
    color: text,
    textDecorationLine: 'underline' as const,
    textDecorationColor: accent,
  });
  const pieces = result?.pieces.filter((p) => p.kind !== 'punctuation') ?? [];
  const wordIds = pieces.flatMap((p) => (p.kind === 'word' ? [(picked[p.start] ?? p.match).word.id] : []));
  const wordKey = wordIds.join(',');
  useEffect(() => {
    let active = true;
    getWordKnowledge(wordKey ? wordKey.split(',').map(Number) : [])
      .then((found) => {
        if (active) setKnowledge(found);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [wordKey]);
  const knownCount = wordIds.filter((id) => knowledge.get(id) === 'known').length;
  const patterns = result ? patternsByPiece(result.pieces) : new Map<number, GrammarPattern[]>();
  const references = result ? referenceLinksByPiece(result) : new Map<number, ReferenceLink>();
  // A pattern opens as a refresher first; its full page is one more tap.
  const openPattern = (pattern: GrammarPattern) => setSheetPattern(pattern.id);
  // The sentence card follows the words the learner picked among the alternatives.
  const cards = result
    ? sentenceCards(
        result.pieces.map((p) => (p.kind === 'word' && picked[p.start] ? { ...p, match: picked[p.start] } : p)),
      )
    : [];

  return (
    <ScrollView
      ref={scrollRef}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <View style={[styles.inputBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Paste a sentence"
          placeholderTextColor={colors.textSecondary}
          multiline
          style={[styles.input, { color: colors.text }]}
          accessibilityLabel="Japanese sentence"
        />
        {input ? (
          <Pressable
            onPress={() => {
              setInput('');
              setResult(null);
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Clear"
            style={styles.clear}
          >
            <X color={colors.textSecondary} size={IconSize.md} />
          </Pressable>
        ) : null}
      </View>
      <FilledButton
        label={busy ? 'Breaking down…' : 'Break down'}
        onPress={() => void run(input)}
        disabled={busy || !input.trim()}
      />
      {/* Lines of a page belong together: Japanese doesn't put a space where a line wraps. */}
      <PhotoTextButton onText={(lines) => setInput(lines.join(''))} />
      <View style={styles.help}>
        <InfoButton
          title="Sentence breakdown"
          text={[
            'Each word gets furigana, its dictionary form, its meaning and how it was conjugated (食べられなかった = 食べる → can → not → past). Grammar is explained too.',
            'From a page: tap the cursor again and choose Scan Text, or copy it with Live Text in the Camera app.',
          ]}
        />
      </View>

      {busy ? <ActivityIndicator color={colors.indigo} /> : null}

      {result && !busy ? (
        <>
          <Card
            title="Sentence"
            action={
              <View style={styles.furiganaToggle}>
                <Text style={[styles.toggleLabel, { color: colors.textSecondary }]}>Furigana</Text>
                <Switch value={furigana} onValueChange={setFurigana} accessibilityLabel="Show furigana" />
              </View>
            }
          >
            <SentencePieces pieces={result.pieces} furigana={furigana} picked={picked} onPressPiece={jumpTo} />
            {wordIds.length > 0 ? (
              <Text style={[styles.legend, { color: knownCount === wordIds.length ? colors.sageText : colors.textSecondary }]}>
                {knownCount === wordIds.length
                  ? `You know every word here (${knownCount})`
                  : `${knownCount} of ${wordIds.length} words known · ${wordIds.length - knownCount} to learn`}
              </Text>
            ) : null}
            <View style={styles.sentenceActions}>
              <AudioButton text={result.text} size={IconSize.md} label="Read aloud" box={44} />
              <Text style={[styles.legend, { color: colors.textSecondary }]}>
                Underline:{' '}
                <Text style={legendStyle(colors.indigo, colors.indigoText)}>verb</Text> ·{' '}
                <Text style={legendStyle(colors.sage, colors.sageText)}>い-adj</Text> ·{' '}
                <Text style={legendStyle(colors.amber, colors.amberText)}>な-adj</Text> ·{' '}
                <Text style={legendStyle(grammarAccent, textShade(grammarAccent, colors))}>grammar</Text>
              </Text>
            </View>
          </Card>

          {cards.length > 0 ? (
            <Section title="Sentence card">
              <SentenceCard cards={cards} onPressPiece={jumpTo} />
            </Section>
          ) : null}

          <View style={styles.list} onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
            {pieces.map((piece) => (
              <View key={piece.start} onLayout={(e) => (cardY.current[piece.start] = e.nativeEvent.layout.y)}>
                {piece.kind === 'word' ? (
                  <WordCard
                    piece={piece}
                    match={matchOf(piece)!}
                    key={`${matchOf(piece)!.word.id}:${knowledge.get(matchOf(piece)!.word.id) ?? ''}`}
                    known={knowledge.get(matchOf(piece)!.word.id) === 'known'}
                    onKnownChange={(next) =>
                      setKnowledge((m) => new Map(m).set(matchOf(piece)!.word.id, next))
                    }
                    kanji={result.kanji}
                    furigana={furigana}
                    onPick={(match) => setPicked((p) => ({ ...p, [piece.start]: match }))}
                    onOpenWord={(id) => router.push(routes.word(id))}
                    onOpenKanji={(literal) => router.push({ pathname: '/kanji/[literal]', params: { literal } }, { withAnchor: true })}
                    patterns={patterns.get(piece.start) ?? []}
                    onOpenPattern={openPattern}
                    reference={references.get(piece.start)}
                  />
                ) : piece.kind === 'grammar' ? (
                  <GrammarCard
                    piece={piece}
                    patterns={patterns.get(piece.start) ?? []}
                    onOpenPattern={openPattern}
                    reference={references.get(piece.start)}
                  />
                ) : piece.kind === 'unknown' ? (
                  <UnknownCard
                    piece={piece}
                    kanji={result.kanji}
                    onOpenKanji={(literal) => router.push({ pathname: '/kanji/[literal]', params: { literal } }, { withAnchor: true })}
                  />
                ) : null}
              </View>
            ))}
          </View>
        </>
      ) : null}

      {!result && !busy && history.length > 0 ? (
        <Section title="Recent sentences">
          {history.map((entry, index) => (
            <View
              key={entry.id}
              style={[styles.historyRow, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
            >
              <Pressable
                onPress={() => {
                  setInput(entry.text);
                  void run(entry.text);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.historyText, { opacity: pressed ? 0.5 : 1 }]}
              >
                <Text style={[styles.historySentence, { color: colors.text }]} numberOfLines={2}>
                  {entry.text}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => removeFromHistory(entry)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${entry.text} from recent sentences`}
              >
                <X color={colors.textSecondary} size={IconSize.sm} />
              </Pressable>
            </View>
          ))}
        </Section>
      ) : null}

      <GrammarSheet patternId={sheetPattern} onClose={() => setSheetPattern(null)} />
    </ScrollView>
  );
}

interface WordCardProps {
  piece: Extract<Piece, { kind: 'word' }>;
  match: WordMatch;
  /** Known-word tracking: a ✓ toggle on the card. */
  known: boolean;
  onKnownChange: (knowledge: WordKnowledge) => void;
  kanji: Record<string, BreakdownKanji>;
  furigana: boolean;
  onPick: (match: WordMatch) => void;
  onOpenWord: (id: number) => void;
  onOpenKanji: (literal: string) => void;
  patterns: GrammarPattern[];
  onOpenPattern: (pattern: GrammarPattern) => void;
  reference?: ReferenceLink;
}

interface PatternLinksProps {
  patterns: GrammarPattern[];
  onOpenPattern: (pattern: GrammarPattern) => void;
}

/** Links to the grammar patterns a piece is part of. */
function PatternLinks({ patterns, onOpenPattern }: PatternLinksProps) {
  const { colors } = useTheme();
  if (patterns.length === 0) return null;
  return (
    <View style={styles.patterns}>
      {patterns.map((pattern) => (
        <Pressable
          key={pattern.id}
          onPress={() => onOpenPattern(pattern)}
          accessibilityRole="button"
          accessibilityLabel={`Grammar: ${stripRuby(pattern.title)}`}
          style={({ pressed }) => [styles.patternChip, { backgroundColor: colors.amberSoft, opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.patternLabel, { color: colors.amberText }]}>文法 {stripRuby(pattern.title)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A question word or a sentence starter: a quiet link to the reference page that has it. */
function ReferenceRow({ reference }: { reference?: ReferenceLink }) {
  const router = useRouter();
  const { colors } = useTheme();
  if (!reference) return null;
  const { page } = reference;
  return (
    <Pressable
      // The reference pages are in the Lessons tab, on top of its hub (as GrammarSheet's "Also in" link).
      onPress={() => router.push(page.route, { withAnchor: true })}
      accessibilityRole="button"
      accessibilityLabel={`${page.title}: ${reference.head}`}
      hitSlop={8}
      style={({ pressed }) => [styles.referenceRow, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.referenceLabel, { color: colors.indigoText }]}>{page.title}</Text>
      <ChevronRight color={colors.indigoText} size={IconSize.sm} />
    </Pressable>
  );
}

function WordCard({
  piece,
  match,
  known,
  onKnownChange,
  kanji,
  furigana,
  onPick,
  onOpenWord,
  onOpenKanji,
  patterns,
  onOpenPattern,
  reference,
}: WordCardProps) {
  const { colors, isDark } = useTheme();
  const { word, steps } = match;
  const accent = pieceAccent(piece, match, colors);
  const base = displayForm(word);
  const literals = [...new Set(Array.from(piece.text))].filter((ch) => kanji[ch]);
  const others = [piece.match, ...piece.alternatives].filter((m) => m.word.id !== word.id);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderLeftColor: accent }]}>
      <View style={styles.cardHeader}>
      <Pressable
        onPress={() => onOpenWord(word.id)}
        accessibilityRole="button"
        accessibilityLabel={`${piece.text}: ${base}, ${word.reading}, ${word.meaning}. Open the word`}
        style={({ pressed }) => [styles.cardHeaderMain, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <RubyText segments={pieceFurigana(piece, match)} fontSize={Type.xl} hideReadings={!furigana} />
        {base !== piece.text ? (
          <>
            <Text style={[styles.arrow, { color: colors.textSecondary }]}>←</Text>
            <View>
              <WordHeadword word={word} fontSize={Type.lg} style={styles.base} />
              {base !== word.reading ? (
                <Text style={[styles.baseReading, { color: colors.textSecondary }]}>{word.reading}</Text>
              ) : null}
            </View>
          </>
        ) : null}
      </Pressable>
      <KnownToggle wordId={word.id} knowledge={known ? 'known' : 'learning'} labelled onChange={onKnownChange} />
      <ArrowRight color={colors.indigo} size={IconSize.md} />
      </View>

      <Text style={[styles.meaning, { color: colors.text }]}>{word.meaning}</Text>
      <Text style={[styles.kind, { color: textShade(accent, colors) }]}>{kindLabel(match)}</Text>
      <WordBadges badges={wordBadges(word)} />
      <PitchAccent reading={word.reading} accents={word.pitch} fontSize={Type.sm} showName={false} />

      {steps.length > 0 ? (
        <View style={styles.steps} accessible accessibilityLabel={`Conjugation: ${base}, then ${steps.join(', then ')}`}>
          <Text style={[styles.step, styles.stepBase, { color: colors.text, borderColor: colors.border }]}>{base}</Text>
          {steps.map((step, index) => (
            <View key={index} style={styles.stepRow}>
              <Text style={[styles.stepArrow, { color: colors.textSecondary }]}>→</Text>
              <Text style={[styles.step, { color: colors.indigoText, backgroundColor: colors.indigoSoft, borderColor: colors.indigoSoft }]}>
                {step}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {literals.length > 0 ? (
        <View style={styles.kanjiRow}>
          {literals.map((literal) => {
            const k = kanji[literal];
            return (
              <Pressable
                key={literal}
                onPress={() => onOpenKanji(literal)}
                accessibilityRole="button"
                accessibilityLabel={`${literal}, ${k.meaning}, ${k.box ? leitnerName(k.box) : 'not started'}`}
                style={({ pressed }) => [styles.kanjiChip, { borderColor: colors.border, opacity: pressed ? 0.5 : 1 }]}
              >
                <View style={[styles.dot, { backgroundColor: leitnerColor(k.box, isDark) }]} />
                <Text style={[styles.kanjiLiteral, { color: colors.text }]}>{literal}</Text>
                <Text style={[styles.kanjiMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                  {k.meaning}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <PatternLinks patterns={patterns} onOpenPattern={onOpenPattern} />
      <ReferenceRow reference={reference} />

      {others.length > 0 ? (
        <View style={styles.others}>
          <Text style={[styles.othersLabel, { color: colors.textSecondary }]}>Could also be</Text>
          {others.slice(0, 4).map((other) => (
            <Pressable
              key={other.word.id}
              onPress={() => onPick(other)}
              accessibilityRole="button"
              accessibilityLabel={`Use ${other.word.word}, ${other.word.reading}, ${other.word.meaning}`}
              style={({ pressed }) => [styles.otherChip, { borderColor: colors.border, opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[styles.otherWord, { color: colors.text }]}>
                {withNa(displayForm(other.word), other.word.conjugation)}{' '}
                <Text style={{ color: colors.textSecondary }}>{other.word.reading}</Text>
              </Text>
              <Text style={[styles.otherMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                {other.word.meaning}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

interface GrammarCardProps {
  piece: Extract<Piece, { kind: 'grammar' }>;
  patterns: GrammarPattern[];
  onOpenPattern: (pattern: GrammarPattern) => void;
  reference?: ReferenceLink;
}

function GrammarCard({ piece, patterns, onOpenPattern, reference }: GrammarCardProps) {
  const { colors } = useTheme();
  const { grammar } = piece;
  // The same colour SentencePieces underlines this piece with.
  const accent = pieceAccent(piece, null, colors);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderLeftColor: accent }]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.grammarText, { color: colors.text }]}>{grammar.text}</Text>
        {grammar.reading ? (
          <Text style={[styles.baseReading, { color: colors.textSecondary }]}>read {grammar.reading}</Text>
        ) : null}
        <View style={styles.spacer} />
        <Text style={[styles.kind, { color: textShade(accent, colors) }]}>{grammar.kind}</Text>
      </View>
      <RubyNote text={grammar.meaning} style={[styles.meaning, { color: colors.text }]} />
      <RubyNote text={grammar.note} style={[styles.note, { color: colors.textSecondary }]} />
      <PatternLinks patterns={patterns} onOpenPattern={onOpenPattern} />
      <ReferenceRow reference={reference} />
    </View>
  );
}

interface UnknownCardProps {
  piece: Extract<Piece, { kind: 'unknown' }>;
  kanji: Record<string, BreakdownKanji>;
  onOpenKanji: (literal: string) => void;
}

function UnknownCard({ piece, kanji, onOpenKanji }: UnknownCardProps) {
  const { colors } = useTheme();
  const guessed = piece.furigana.filter((s) => s.reading);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderLeftColor: colors.textSecondary }]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.grammarText, { color: colors.text }]}>{piece.text}</Text>
        <View style={styles.spacer} />
        <Text style={[styles.kind, { color: colors.textSecondary }]}>{piece.sound ? 'sound' : 'not in the dictionary'}</Text>
      </View>
      {guessed.length > 0 ? (
        <Text style={[styles.note, { color: colors.textSecondary }]}>Furigana is a guess</Text>
      ) : null}
      {guessed.length > 0 ? (
        <View style={styles.kanjiRow}>
          {guessed.map((s, index) => (
            <Pressable
              key={`${s.text}${index}`}
              onPress={() => onOpenKanji(s.text)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.kanjiChip, { borderColor: colors.border, opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[styles.kanjiLiteral, { color: colors.text }]}>{s.text}</Text>
              <Text style={[styles.kanjiMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                {s.reading}? · {kanji[s.text]?.meaning ?? ''}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 72,
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
    textAlignVertical: 'top',
  },
  clear: {
    paddingTop: Spacing.xs,
    paddingLeft: Spacing.sm,
  },
  furiganaToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  toggleLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  sentenceActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  legend: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  list: {
    gap: Spacing.sm,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
    padding: Spacing.md,
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  cardHeaderMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  spacer: {
    flex: 1,
  },
  arrow: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    paddingBottom: Spacing.xs,
  },
  base: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  baseReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  kind: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  steps: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  step: {
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  stepBase: {
    fontSize: Type.sm,
  },
  stepArrow: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  kanjiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  kanjiChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 170,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  kanjiLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
  },
  kanjiMeaning: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  others: {
    gap: Spacing.xs,
  },
  patterns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  patternChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  referenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
  },
  referenceLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  patternLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  othersLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  otherChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  otherWord: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  otherMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  grammarText: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  historyText: {
    flex: 1,
  },
  historySentence: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  help: {
    alignItems: 'flex-end',
  },
});
