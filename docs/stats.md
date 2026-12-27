# Stats on the phone (2.25.0)

One page, "is this working", in the side panel (Study, after Review): the iPad's column and the iPhone's drawer. It is not
in the iPhone's bottom bar (rules.md 8). Code: `app/(tabs)/stats.tsx`, pieces in `components/stats/`, figures loaded by
`hooks/useStatsPage.ts` (focus and `store/dataRevision.ts`, an error state with Retry as on Today) from
`services/db/statsPage.ts`, shaped by the pure `utils/statsPage.ts` and `utils/statsAnswers.ts`. Tests:
`utils/__tests__/statsPage.test.ts`, `statsAnswers.test.ts`, `components/__tests__/navPanel.test.ts`.

The look follows `ui-standard-phone.md`: reading page, `Spacing.xl` between sections, a title with its `?` beside it (how a
number is worked out is behind the `?`, never on the page). Chart ink: indigo for a quantity (calendar squares, the
forecast's writing, flashcards a lighter indigo), mint for what is remembered (the rate bars), the amber streak and the
amber word "slips". Nothing praises or scolds, and vermilion is not used. Before there is any review and nothing is
scheduled, the page is one line, "No reviews yet", and **Go to Today**.

## The sections

| Section | Answers | Data | Minimum |
|---|---|---|---|
| **Keeping up** | the days studied as a large count, "of the last 14 days studied", and "5 day streak" past one day, then 16 weeks × 7 days as squares | `getStudyDayCounts` (reviews and practice answers per local day), `getStudyDays` + `computeStreak`, `keepingUpAnswer` | none; "No reviews yet" before the first |
| **In your songs** | how much of the kanji, words or grammar in the learner's songs they know, a tick at where the next five would bring it, and those five: met most, not known yet | `services/db/songCounts.ts`, `utils/songCounts.ts`, loaded on its own (`hooks/useSongCounts.ts`) | a song in the library; without one the section isn't there |
| **Next 14 days** | "8–31 reviews a day · about 6 min"; a tap on a bar swaps the line for "Thu 12 · 18 reviews · about 4 min" | `getCardForecast`, `getWritingForecast` (tomorrow on), `getReviewTime` medians through `forecastMinutes`, `keepingUpAnswer.ahead` | minutes need 20 timed reviews of a kind (`REVIEW_TIME_MIN`); "N waiting" above the bars for what is overdue or due today (`countDueNow`); "Nothing scheduled yet" when empty |
| **Is it sticking?** | per kind: the share remembered, a tick at the share the schedule expected, "As planned" / "Below plan" / "Above plan" | `getCalibration(kind, 90)` through `calibrationVerdict` (5 points) | 100 reviews of a kind (`MEASURED_RETENTION_MIN`); the rest: "Shown from 100 reviews" |
| **In practice** | the share right per kind of question (Readings, Listening, Fill the gap, Compounds, Grammar, Songs), "slips" as below, and the grammar missed most ("3 of 7 right") | `getPracticeCounts` (`practice_log`, 90 days) through `practiceView` | a kind 20 answers; a pattern 4 answers and 2 misses |
| **Where it slips** | per kind (a control of the kinds that have 100 reviews): rate bars by memory age and by JLPT level, stroke count (kanji) or part of speech (words); groups 8 points under the rest are marked "slips" | `getLearningProfile(kind, 90)` through `slipsView` | kind 100 reviews, group 20 (`GROUP_MIN`, memory age too); a grouping needs two groups |

- **Calendar**: weeks run Monday to Sunday, this week last; days after today are blank, not empty. A square's shade is
  its rank among the learner's own non-zero days in the grid, in quarters (ties at their middle, so a steady learner sits
  in the middle shade and a light day still shows). Months are named over the week that holds the 1st. Sized from the
  measured width, at most 20 pt a square. One VoiceOver label for the grid.
- **In your songs** (25 Dec 2026, the learner: "most encountered kanji, most encountered grammar, stuff that is meaningful"): a bare top list is は and する, so each item comes
  with whether it is known. The unit is a distinct line: a chorus counts once in a song, an item once in a line. It is what the library holds, not what
  was played. Known: a word by `knowledgeSql`; a kanji whose card is held three weeks, or written up to Confident; grammar by `grammarMet`. Doubtful words are
  left out, and grammar counts only where `clearFinds` is sure, so patterns without such a rule never show. Songs are read one after another with room for a
  touch in between, and each song's counts stay in memory until its stored lines change.
- **Most met** (`app/most-met.tsx`, behind See all): the whole ranking, at most 300, with a check on what is known and a **Hide known** switch.
- **Forecast**: writing sits under flashcards; the legend names both (colour is never the only signal). Each bar is a
  button with its day's line as label; tapping it again puts the range back. Already scheduled only: reviews that come
  due again and new items are left out (said behind the `?`). Bars grow in by `scaleY`, at once with Reduce Motion.
  The bars are 20-odd points wide, under the 44 pt target (a 14-bar chart on a phone cannot do better); each is a
  separate VoiceOver element.
- **Sticking** is the PC's "Is it sticking?" for every kind at once, word cards first (`STICKING_ORDER`).
- **Slips** leaves out what the PC also shows: the outline's effect (writing) and the card-style grouping.

## Shared with Onigi Reader

`utils/statsAnswers.ts` holds the answer logic both Stats pages use: `keepingUpAnswer` (+ `KEEPING_UP_*`),
`stickingAnswer` (+ `STICKING_ORDER`), `percentOf`, `minutesPhrase`, `KINDS` / `KIND_NAMES` and `forecastMinutes`.
`reader/src/stats/answers.ts` and `insights.ts` re-export them, so the PC's imports and tests are unchanged
(pc-reader.md 4.10). `knowAnswer` (watch coverage) stays in the reader.

## PC only

What to learn next (the share of the learner's videos and songs known, the words to learn), the known-words history,
minutes watched and the calibration chart with its log loss and RMSE need the overlay's data or the PC file; the phone has
no equivalent and the page does not say so.
