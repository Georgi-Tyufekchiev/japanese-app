import { ChevronLeft, ChevronRight, Copy, Heart, type LucideIcon } from 'lucide-react-native';
import { useMemo, type ComponentProps, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TranslationReviewPanel } from '@/components/songs/TranslationReviewPanel';
import { questionedEnglish, teacherContext, type TranslationEntry } from '@/services/songReviews';
import { LineExplain } from '@/components/explain/LineExplain';
import { RubyNote } from '@/components/RubyNote';
import { Fonts, IconSize, Spacing, TextStyles, Type } from '@/constants/theme';
import { segmentsOf } from '@/services/explainText';
import { rubyLine } from '@/utils/explainText';
import { lineBreakdown } from '@/utils/lineBreakdown';
import type { SongPiece } from '@/utils/reelsFeed';

import { R } from './palette';
import { SHARED } from './shared';
import { Sheet } from './Sheet';

/** Where a line's translation came from: a link when the page is known. */
export interface TranslationCredit {
  label: string;
  url: string | null;
}

/** The line and its English stay above what scrolls, so large text must not let them fill the sheet. */
const FIXED_MAX_SCALE = 1.3;

interface BreakdownSheetProps {
  entry?: TranslationEntry;
  /** The card's line, as it is on the card. */
  pieces: readonly SongPiece[];
  text: string;
  translation: string | null;
  /** The English that may choose a particle's meaning: the song's stored translation, never the PC's. */
  glossFrom: string | null;
  /** The translation is a machine's (✦). */
  machine: boolean;
  credit: TranslationCredit | null;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
  /** The human English that may go to the AI with the line. */
  explainEnglish: string | null;
  /** The phrase the line is part of, where the sheet shows a single line of it (the gap game). */
  within?: ComponentProps<typeof LineExplain>['within'];
  /** "Artist · Song". */
  songName: string | null;
  /** Whether the line is liked; null while that is read. */
  liked: boolean | null;
  onLike: () => void;
  /** An explanation asked here has arrived. */
  onExplained: () => void;
  /** Going through several lines: "‹ 4 of 9 ›". Null ends the way. */
  nav?: { label: string; onPrev: (() => void) | null; onNext: (() => void) | null };
  /** The screen's toast, over the sheet. */
  overlay?: ReactNode;
}

function NavButton({ label, Icon, onPress }: { label: string; Icon: LucideIcon; onPress: (() => void) | null }) {
  return (
    <Pressable
      onPress={onPress ?? undefined}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      style={({ pressed }) => [styles.copy, !onPress ? styles.off : pressed && SHARED.pressed]}
    >
      <Icon size={IconSize.lg} color={R.indigoText} />
    </Pressable>
  );
}

/** The heart: the line is liked. Indigo, never vermilion, which is only a miss. */
function Like({ liked, onPress }: { liked: boolean | null; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={liked === null}
      accessibilityRole="button"
      accessibilityLabel={liked ? 'Liked, tap to take back' : 'Like line'}
      accessibilityState={{ disabled: liked === null, selected: !!liked }}
      style={({ pressed }) => [styles.like, liked === null ? styles.off : pressed && SHARED.pressed]}
    >
      <Heart size={IconSize.md} color={R.indigoText} fill={liked ? R.indigoText : 'none'} />
      <Text style={styles.likeLabel}>{liked ? 'Liked' : 'Like'}</Text>
    </Pressable>
  );
}

/**
 * How the line works, over the card or the paused game (docs/songs.md 11.10): the line and its English, what can be done
 * with it, then each phrase with its English and a label for each particle and ending. What a word means is a tap on the
 * line away, so it is not here.
 */
export function BreakdownSheet({ entry, pieces, text, translation, glossFrom, machine, credit, onGrammar, onCopy, onClose, bottomInset, reduceMotion, explainEnglish, within, songName, liked, onLike, onExplained, nav, overlay }: BreakdownSheetProps) {
  const blocks = useMemo(() => lineBreakdown(pieces, glossFrom), [pieces, glossFrom]);
  const url = credit?.url;
  const read = useMemo(() => rubyLine(text, segmentsOf(pieces)), [text, pieces]);
  return (
    <Sheet title="Breakdown" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion} scrolls overlay={overlay}>
      {nav ? (
        <View style={styles.nav}>
          <NavButton label="Previous line" Icon={ChevronLeft} onPress={nav.onPrev} />
          <Text style={styles.navLabel}>{nav.label}</Text>
          <NavButton label="Next line" Icon={ChevronRight} onPress={nav.onNext} />
        </View>
      ) : null}
      <View style={styles.top}>
        <RubyNote text={read} style={styles.line} readingColor={R.textSecondary} maxFontSizeMultiplier={FIXED_MAX_SCALE} />
        <Pressable onPress={() => onCopy(text)} accessibilityRole="button" accessibilityLabel="Copy the line" style={({ pressed }) => [styles.copy, pressed && SHARED.pressed]}>
          <Copy size={IconSize.md} color={R.textSecondary} />
        </Pressable>
      </View>
      {translation ? (
        <Text style={styles.translation} maxFontSizeMultiplier={FIXED_MAX_SCALE} selectable>
          {machine ? <Text style={styles.machine}>✦ </Text> : null}
          {translation}
        </Text>
      ) : null}
      {/* Each line from its own top, with nothing of the last one open. */}
      <ScrollView keyboardShouldPersistTaps="handled" key={`${songName}\n${text}`} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Spacing.md + bottomInset }}>
        {entry ? <TranslationReviewPanel dark key={entry.key} entry={entry} /> : null}
        <LineExplain
          displayedEnglish={translation}
          questioned={questionedEnglish(entry)}
          line={{ text, english: explainEnglish, ...teacherContext(entry) }}
          within={within}
          title={songName}
          blocks={blocks}
          colors={R}
          lead={<Like liked={liked} onPress={onLike} />}
          onGrammar={onGrammar}
          onCopy={onCopy}
          onNoKey={onClose}
          onExplained={onExplained}
        />
        {translation && credit ? (
          url ? (
            <Pressable
              onPress={() => void Linking.openURL(url).catch(() => undefined)}
              accessibilityRole="link"
              style={({ pressed }) => [styles.credit, pressed && SHARED.pressed]}
            >
              <Text style={styles.creditText}>{credit.label}</Text>
            </Pressable>
          ) : (
            <View style={styles.credit}>
              <Text style={styles.creditText}>{credit.label}</Text>
            </View>
          )
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  copy: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    flex: 1,
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 32,
    color: R.text,
  },
  translation: {
    ...TextStyles.body,
    color: R.textSecondary,
    marginBottom: Spacing.sm,
  },
  machine: {
    color: R.amberText,
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  navLabel: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
    color: R.textSecondary,
  },
  off: {
    opacity: 0.4,
  },
  like: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    minWidth: 44,
    paddingRight: Spacing.sm,
  },
  likeLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    color: R.indigoText,
  },
  credit: {
    minHeight: 44,
    marginTop: Spacing.sm,
    justifyContent: 'center',
  },
  creditText: {
    ...TextStyles.meta,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
});
