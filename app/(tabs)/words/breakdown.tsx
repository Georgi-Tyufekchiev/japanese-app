import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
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
import { GrammarRow } from '@/components/breakdown/GrammarRow';
import { RecentSentences } from '@/components/breakdown/RecentSentences';
import { UnknownRow } from '@/components/breakdown/UnknownRow';
import { WordRow } from '@/components/breakdown/WordRow';
import { FilledButton } from '@/components/FilledButton';
import { GrammarSheet } from '@/components/GrammarSheet';
import { InfoButton } from '@/components/InfoButton';
import { PhotoTextButton } from '@/components/PhotoTextButton';
import { Section } from '@/components/Section';
import { SentenceCard } from '@/components/SentenceCard';
import { pieceAccent, SentencePieces } from '@/components/SentencePieces';
import {
  Fonts,
  IconSize,
  PRESSED_OPACITY,
  Radius,
  ReadingColumn,
  Spacing,
  SWITCH_ON,
  TextStyles,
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
  type HistoryEntry,
  type SentenceBreakdown,
} from '@/services/db';
import { recordBreakdown } from '@/services/learningActivity';
import type { WordKnowledge } from '@/types/kanji';
import { findPattern, GRAMMAR_PATTERNS, type GrammarPattern } from '@/utils/grammarPatterns';
import { referenceLinksByPiece, type ReferenceLink } from '@/utils/referencePages';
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

/**
 * Sentence breakdown: paste or scan (iOS Live Text) a sentence and get it back with furigana and sound, then its words
 * (dictionary form, meaning, conjugation, your progress on its kanji), its particles and other grammar, and how it is
 * built. Recent sentences are kept. The rows are in components/breakdown/.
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
  // Where a piece's row is, to jump to it: the row within its section, and the section.
  const rowY = useRef<Record<number, number>>({});
  const sectionY = useRef({ words: 0, grammar: 0 });
  const [focused, setFocused] = useState(false);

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
        rowY.current = {};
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
    const y = rowY.current[piece.start];
    const section = sectionY.current[piece.kind === 'grammar' ? 'grammar' : 'words'];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: section + y, animated: true });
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
  const measured = useRef<SentenceBreakdown | null>(null);
  const wordKey = wordIds.join(',');
  useEffect(() => {
    let active = true;
    const ids = wordKey ? wordKey.split(',').map(Number) : [];
    getWordKnowledge(ids)
      .then((found) => {
        if (!active) return;
        setKnowledge(found);
        if (result && measured.current !== result) {
          measured.current = result;
          recordBreakdown(ids.length, ids.filter((id) => found.get(id) === 'known').length);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [wordKey, result]);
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

  const words = pieces.filter((p) => p.kind !== 'grammar');
  const grammar = pieces.filter((p) => p.kind === 'grammar');
  // What each word does in the sentence, as the sentence card says it.
  const roles = new Map(cards.flatMap((card) => card.phrases.flatMap((p) => (p.head ? [[p.head.start, p.label] as const] : []))));
  const openKanji = (literal: string) => router.push(routes.kanji.page(literal));
  // Rows sit in their section below its title, so a row's place is its own plus the list's plus the section's.
  const track = (start: number, y: number) => (rowY.current[start] = y);

  const row = (piece: Piece) => {
    const match = matchOf(piece);
    const shared = { patterns: patterns.get(piece.start) ?? [], onOpenPattern: openPattern, reference: references.get(piece.start) };
    if (piece.kind === 'word' && match) {
      return (
        <WordRow
          piece={piece}
          match={match}
          key={`${match.word.id}:${knowledge.get(match.word.id) ?? ''}`}
          role={roles.get(piece.start)}
          known={knowledge.get(match.word.id) === 'known'}
          onKnownChange={(next) => setKnowledge((m) => new Map(m).set(match.word.id, next))}
          kanji={result!.kanji}
          furigana={furigana}
          onPick={(picking) => setPicked((p) => ({ ...p, [piece.start]: picking }))}
          onOpenWord={(id) => router.push(routes.word(id))}
          onOpenKanji={openKanji}
          {...shared}
        />
      );
    }
    if (piece.kind === 'grammar') return <GrammarRow piece={piece} {...shared} />;
    return piece.kind === 'unknown' ? <UnknownRow piece={piece} kanji={result!.kanji} onOpenKanji={openKanji} /> : null;
  };

  const section = (title: string, list: Piece[], key: 'words' | 'grammar') =>
    list.length > 0 ? (
      <View onLayout={(e) => (sectionY.current[key] = e.nativeEvent.layout.y)}>
        <Section title={title}>
          <View>
            {list.map((piece) => (
              <View key={piece.start} onLayout={(e) => track(piece.start, e.nativeEvent.layout.y)}>
                {row(piece)}
              </View>
            ))}
          </View>
        </Section>
      </View>
    ) : null;

  // The button is for a sentence not broken down yet.
  const current = result !== null && input.trim() === result.text.trim();

  return (
    <ScrollView
      ref={scrollRef}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <View style={styles.entry}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.text }]}>Japanese</Text>
          <InfoButton
            title="Sentence breakdown"
            text={[
              'Each word gets furigana, its dictionary form, its meaning and how it was conjugated (食べられなかった = 食べる → can → not → past). Grammar is explained too.',
              'From a page: tap the cursor again and choose Scan Text, or copy it with Live Text in the Camera app.',
            ]}
          />
        </View>
        <View
          style={[
            styles.inputBox,
            { backgroundColor: colors.surface, borderColor: colors.textSecondary },
            focused && [styles.inputFocused, { borderColor: colors.indigo }],
          ]}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Paste a sentence"
            autoCorrect={false}
            autoCapitalize="none"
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
              accessibilityRole="button"
              accessibilityLabel="Clear"
              style={({ pressed }) => [styles.clear, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <X color={colors.textSecondary} size={IconSize.md} />
            </Pressable>
          ) : null}
        </View>
        {current && !busy ? null : (
          <FilledButton
            label={busy ? 'Breaking down…' : 'Break down'}
            onPress={() => void run(input)}
            disabled={busy || !input.trim()}
          />
        )}
        {/* Lines of a page belong together: Japanese doesn't put a space where a line wraps. */}
        <PhotoTextButton onText={(lines) => setInput(lines.join(''))} />
      </View>

      {busy ? <ActivityIndicator color={colors.indigo} /> : null}

      {result && !busy ? (
        <>
          <View style={styles.sentence}>
            <View style={styles.sentenceRow}>
              <View style={styles.flex}>
                <SentencePieces pieces={result.pieces} furigana={furigana} picked={picked} onPressPiece={jumpTo} />
              </View>
              <AudioButton text={result.text} size={IconSize.lg} label="Read aloud" box={44} />
            </View>
            <View style={styles.sentenceRow}>
              <Text style={[styles.meta, styles.flex, { color: knownCount === wordIds.length && wordIds.length > 0 ? colors.sageText : colors.textSecondary }]}>
                {wordIds.length === 0
                  ? ''
                  : knownCount === wordIds.length
                    ? `You know every word here (${knownCount})`
                    : `${knownCount} of ${wordIds.length} words known · ${wordIds.length - knownCount} to learn`}
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>Furigana</Text>
              <Switch value={furigana} onValueChange={setFurigana} trackColor={{ true: SWITCH_ON }} accessibilityLabel="Show furigana" />
            </View>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              Underline: <Text style={legendStyle(colors.indigo, colors.indigoText)}>verb</Text> ·{' '}
              <Text style={legendStyle(colors.sage, colors.sageText)}>い-adj</Text> ·{' '}
              <Text style={legendStyle(colors.amber, colors.amberText)}>な-adj</Text> ·{' '}
              <Text style={legendStyle(grammarAccent, textShade(grammarAccent, colors))}>grammar</Text>
            </Text>
          </View>

          {section('Words', words, 'words')}
          {section('Grammar', grammar, 'grammar')}

          {cards.length > 0 ? (
            <Section title="How it is built">
              <SentenceCard cards={cards} onPressPiece={jumpTo} />
            </Section>
          ) : null}
        </>
      ) : null}

      {!result && !busy ? (
        <RecentSentences
          entries={history}
          onOpen={(entry) => {
            setInput(entry.text);
            void run(entry.text);
          }}
          onRemove={removeFromHistory}
        />
      ) : null}

      <GrammarSheet patternId={sheetPattern} onClose={() => setSheetPattern(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  entry: {
    gap: Spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  label: {
    ...TextStyles.sectionTitle,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingLeft: Spacing.ms,
  },
  // The extra point of outline comes out of the padding, so nothing moves on focus.
  inputFocused: {
    borderWidth: 2,
    paddingLeft: Spacing.ms - 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 72,
    paddingVertical: Spacing.ms,
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
    textAlignVertical: 'top',
  },
  clear: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentence: {
    gap: Spacing.sm,
  },
  sentenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  flex: {
    flex: 1,
  },
  meta: {
    ...TextStyles.meta,
  },
});
