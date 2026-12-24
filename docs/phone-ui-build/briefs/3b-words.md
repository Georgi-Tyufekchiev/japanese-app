# 3B. Words, word page, breakdown, saved lines (plan section 4.3)
Own: app/(tabs)/words/{index,my-words,breakdown,saved-lines,[id]}.tsx, words/saved-line/[key].tsx, components/{WordPage,WordListRow,WordHeadword,WordRelations,WordBadges,WordSwiper,WordSelectionBar,ConjugationTable (read only, 1C owns),PitchAccent,KnownToggle,SavedLineRow,SentenceCard,SentencePieces,RubyWord,NoteCard,PhotoTextButton}.tsx.
Targets: preview.png Words; prototype cases 'word', 'breakdown'.
index: SearchField, header right = labelled breakdown action (scan icon, a11y "Sentence breakdown"; make it recognisable: icon + text when room). "Library": My words 531, Lists, Saved lines 4 (icons star/list/bookmark, neutral). Then "From lesson 11": 3-5 not-yet-known words of the learner's lesson from existing data (getLessonPage without lines, loaded after, never blocking), omitted when there is none. Kind / Word level filters live
with the results as today. Query and scroll survive drill-down. Results: headword 22 Mincho, reading 14 under it, meaning wraps under/right without truncating the primary meaning.
WordListRow is used in many places (lessons, lists): keep props; new look = flat row, hairline, Japanese first, meaning second line at narrow or large text; known = small mint check + label.
WordPage (772 lines: split by section into components/word/*): headword jpLead with ruby, reading, AudioButton, pitch; first sense in `title`-ish body; "Add to My words" and "Known" clearly separate, labelled. Then stable headings: More meanings, Forms, Pair (transitive), Related, Kanji, From videos/Lines, Examples. Expanding never jumps the scroll. Swiper kept.
breakdown (841 lines: split): the sentence with ruby + audio first, translation on its own line with its source mark (✦ rule), tappable words (bilingual rows with role), then grammar, then structure. Input, paste, photo, recent sentences, reading correction, unknown words, save, source links all kept.
saved-lines / saved-line: BilingualRow list with source line; the page as the breakdown with its source block. my-words: filters, selection, bulk, review scope visible; one primary.
Focused: 'word|breakdown|sentence|savedLines|RubyWord|pitch|conjugation' (check the names) and guards.

NOTE: builder 3A has already restyled NoteCard.tsx and WordRelations.tsx (flat, no boxes). Use them as they are; check them on the word page.

Findings to fix (from the audits of 1A and 3A):
- WordListRow's flat rows are inset 4 pt from the page's 16 pt edge: headword, section titles and tabs must share one left edge.
- WordListRow's fixed headword column truncates long headwords (いってらっしゃい, 行ってきます show "…"). The standard forbids truncating Japanese. Put Japanese on its own line with the reading (ruby) over it and
  the English beneath on the same edge, as 3A did for "In words" on the 国 page (components/kanji/KanjiWords.tsx is the look to match), keeping part of speech / level as one quiet meta line. All callers (lesson Words, My words, lists, search) get it.
- Word page: the three bordered, differently coloured pills (Add to list, My words, Learning · I know it) become one quiet action row in the standard's look; states stay clear without colour alone. The previous/next "3 of 50" strip stays but quieter.
- SearchField: at 320 wide the placeholder/clear button can spill out. You may edit components/SearchField.tsx for exactly this: `minWidth: 0` on the input.
