# Learning report

In Settings, tap **Export learning report** and choose **Save to Files**. It covers today
and the previous 13 local calendar days. There is no automatic upload. The share sheet
is the only way this feature sends the report elsewhere.

## Reading the numbers

- The practice and review logs can include earlier or synced activity. Each word or
  kanji gets an identifier that only links attempts inside this export. Grammar results
  use a public pattern ID where available. A pattern can cover several questions.
- First-attempt accuracy counts the first grade for each item in each activity on each
  local day. Same-day retries are separate rows. Extra practice flagged in the scheduled
  review log is excluded. Writing passes use the recorded grade and include the hint flag.
- Retention measures how often the next day's first answer for that item was correct,
  **when the next observed practice day was exactly 1, 3 or 7 days after a correct first
  answer on a day with no same-day retries**. Same-day retries are counted separately in
  the attempt rows and disqualify that day as a retention starting point. Check eligible
  counts. A missing rate means no qualifying observations.
  These are observational results and depend on what the scheduler showed you.
- Recovery requires a correct first answer on a later day after a miss. Misses without a
  later attempt in the window stay out of the denominator. A repeated miss means a prior
  missed first attempt on that item in this window.
- Local tracking begins with this build. It records selected screen visits, exercise
  opens, lesson changes, and known word occurrences in sentence breakdowns. Familiar
  vocabulary does not prove that the sentence was understood.
- The most recent 200 grammar, practice, writing and flashcard rounds and 1,000 answer
  timings are kept within the window. Timers exclude background time but include
  self-grading. Leaving a round before finishing counts as abandoning it. A round
  without an observed exit stays unfinished. Session counts and graded logs overlap.
  Do not add them together.

The file contains study dates and results. Review it before sharing. It excludes
lesson list names, song titles, lyrics, pasted text, API keys and device identifiers.
