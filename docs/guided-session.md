# The guided session (one Start on Today)

The learner's decision: stop collecting, start using. One Start on Today runs one grammar pattern through a short session
made of the existing exercises, so nothing has to be found in a menu. It adds no exercise, no card, no schema and no FSRS
change.

## Length and steps

15 minutes unless another length was picked (remembered). A step with nothing in it is left out or passed over; every step
has Skip.

| Step | 5 min | 15 min | 30 min | What it is |
|---|---|---|---|---|
| Remember | 6 cards | 3 kanji, 10 cards | 6 kanji, 20 cards | The writing session, then cards, a kanji and a My words card in turn, kanji with writing also due today after the others: **due only**, no new ones, the queues' limits |
| Practise | 3 | 5 | 10 | Workbook and sentence-drill questions: 3 on the pattern (30 min: 4), the rest as below; unseen first; logged as the grammar drill does |
| Say it | none | 3 | 5 | "Change the sentence" items and things to say in Japanese (from an English sentence or instruction), the pattern's heading above each: read or hear, say it, Reveal, Not yet / Said it. Ungraded |
| For real | 1 line | 1 line | 1 line | From the learner's songs, else saved lines, else the corpus, with human English hidden until Show English |

The end names the pattern, what was said, when the pattern is due again and the minutes ("is due", not "comes back": a
5-minute or crowded session may have no room for it that day). One button is
offered there and on Today, today's whole study: "Study all · N" (its new items counted), or "Learn new · N" when no
review is due or waiting. "You said" lists only what was answered Said it.

## The pattern of the day

`choosePattern` (`utils/guide.ts`), up to the learner's lesson. New and old take turns:

- **New**: never practised; the current lesson's first, then earlier lessons', the latest first.
- **Old**: a miss not corrected or a "Not yet" from an earlier day (newest first), the longest overdue
  (`getGrammarRetention`), then the longest untouched.

After an old one (or none) comes a new one while there is one; after a new one comes an old one when one is missed or due.
A tie goes to one with "Change the sentence" items. Never yesterday's while there is another. Fixed for the day once
started.

## The other questions

`reviewOrder`: uncorrected misses, "Not yet" from an earlier day, the longest overdue, then those practised (longest ago
first), then earlier lessons' unpractised; the current lesson's unpractised last, so each still gets its own day. One
question each before a second. So yesterday's pattern comes back here. A "Not yet" is used up once its question is
answered or its pattern is the day's. With 5 minutes all 3 questions are the day's pattern. The sentence drill draws only
10 sentences, so a pattern without workbook questions can miss its turn.

## Cues and the line

For patterns of lessons 1-12 the prompts to say are picked by hand (`utils/sayCues.ts`): corpus sentences by id, and
workbook items whose instruction says what to say (the filled sentence is the answer). A sentence still has to have the
pattern and only words and grammar the learner has had: the lessons' words or the drill's own augmentation (the lesson's
JLPT level). A workbook item asked in today's Practise waits for another day unless nothing else is left. Too few: the
"Change the sentence" items, then another pattern. Later patterns use drill-pool sentences under the same word rule, 4-14
characters first, never over 25, never the plain examples. For real's corpus line takes the hand-picked sentences first,
then the pool's, and only then the plain examples, shortest first.

## State

The `guide` settings area: the day's session (date, length, pattern, steps done, what was answered), the length, the last
keys shown (bounded), "Not yet" patterns and the last pattern (with whether it was new or old). It is a synced settings area, not device state: only the
phone or iPad writes it, so the newer one wins; a backup or a new device brings the day and the sentences already shown;
an app or Onigi Reader that does not know the key carries it and ignores it. No backup version change.

## Where the code is

`utils/guide.ts` (pure plan), `utils/sayCues.ts` (the hand-picked cues), `services/db/guide.ts` (kept out of the services barrel, as the drill's pool is),
`components/guide/` (the thread, the bar "Step 2 of 4 · Practise", Say it, For real, the end), `app/guide.tsx`. Remember and
Practise are `app/session.tsx`, `app/flashcards.tsx` and `app/grammar-drill.tsx` with `guide=1`; without it they behave as
before. Each step replaces the last, so Close lands where Start was pressed. Tests: `utils/__tests__/guide.test.ts`, `utils/__tests__/sayCues.test.ts`,
`components/__tests__/guidedSession.test.tsx`, `services/db/__tests__/guide.integration.test.js`.
