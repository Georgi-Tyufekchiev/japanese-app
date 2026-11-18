# FSRS: how the app schedules reviews, and optimizing it

Both writing reviews and flashcards are scheduled with **FSRS-6** (the algorithm Anki uses). FSRS keeps a
memory estimate for every kanji (writing) and every card (flashcards) and schedules the next review for
the day your chance of remembering it falls to your **desired retention** (90% by default, set separately
for writing and flashcards in Review settings).

It starts with **default parameters**, fitted on millions of Anki reviews. Once you have enough reviews of
your own, you can **optimize** the parameters to fit how *you* remember, the same thing Anki's "Optimize"
button does. This app can't run the optimizer on the iPhone (it is native Rust code, which the app
does not ship), so you run it on the PC from a backup and load the result in the app.

**English to Japanese cards (2.8.0).** A word you read well also gets a card asking the other way, with a memory of its
own and a lower target (80% by default), so a word you can read but not say comes back sooner. The optimizer fits
the flashcard parameters from the reading reviews only; production reviews are left out so they don't skew them. A
separate set for them is possible once there are about 1,000 (not built yet). Review settings shows how much you
really remembered of them over the last 90 days next to the target.

## What to do, and when

| When | What |
|---|---|
| Now | Nothing. Review normally; the defaults are good. |
| Review settings → FSRS parameters shows **"ready to optimize"** (about 1,000 reviews of a kind) | Optimize (steps below). |
| Then every 1–2 months, or after a big change in how you study | Optimize again; the row shows how many reviews are "new since". |

Writing and flashcards are optimized **separately**: recalling how to write a kanji is a much harder
skill than recognising it, so they get their own parameters. One can be ready long before the other; the
script only optimizes the kinds that have enough reviews.

## How to optimize (about 5 minutes)

1. **Export a backup on the iPhone:** Settings → **Export progress** → save it to iCloud Drive (or AirDrop /
   mail it to yourself).
2. **Get the file onto the PC**, e.g. into `C:\japanese-app\backups\` (iCloud for Windows, or download it
   from icloud.com).
3. **Run the optimizer** in the project folder:

   ```sh
   npm run fsrs:optimize -- backups/kanjiapp-backup-2027-01-15.json
   ```

   It prints the reviews it found per kind and writes **`fsrs-parameters.json`** next to the backup. It
   skips a kind with fewer than 400 reviews (the defaults are better until then; `--force` overrides).
   It takes a few seconds to a minute.
4. **Copy `fsrs-parameters.json` to the iPhone** (iCloud Drive or AirDrop).
5. **Load it in the app:** Review tab → gear (or Settings → Reviews) → **FSRS parameters** → **Load
   parameters file**. Every memory is recomputed from its review history with the new parameters; due
   dates stay as they were, so nothing jumps.

Run the optimizer on the PC in the same time zone as the phone: it counts whole local days between
reviews, as the app does.

## Undo, and judging the result

- **Back to the defaults:** tap the optimized row (e.g. "Writing reviews · Optimized …") → **Use
  defaults**. Memories are recomputed again.
- The parameters live in the app's settings, so they are included in backups and restored with them.
- If reviews then feel too frequent or too rare, change **Desired retention** rather than the parameters:
  that is the knob for workload (higher = more reviews, fewer forgotten).

## Why the app works the way it does

These choices keep the review history clean, so the optimizer learns the right thing:

- **Practice counts as reviews.** Practice rounds (Practice more, a list with nothing due) are real FSRS
  reviews, logged as practice: an early pass is credited only a little (FSRS knows reviewing early
  teaches less), a miss is a real lapse. They count for the streak but not as "done today" or as new kanji.
  A card already rated today is not offered for practice.
- **One rating a day per flashcard.** Only a card's first rating of the day moves its memory (`holdSameDay` in
  `services/srs/fsrs.ts`). A missed card comes back at the end of the session; those repeats are logged, but missing
  it three times in one sitting is one lapse, not three, and the pass that follows earns nothing (Again keeps it due
  today, any other rating gives the interval of the memory it has). The optimizer reads the log the same way: it
  keeps each flashcard's first review of a day (`scripts/fsrs/history.js`). Writing is not affected (a session never
  repeats a kanji). Each device replays every card under the rule once, at the first launch that has it
  (`services/db/memoryRule.ts`, `MEMORY_RULE`), and a restore replays too, so due dates and lapse counts move then.
- **Siblings are buried.** A kanji's flashcard waits until tomorrow if you reviewed its writing today (the
  writing prompt has just shown its meaning and readings, so recognising it now would be a free pass). A
  failed writing review brings its flashcard forward to tomorrow, not today, for the same reason.
- **Fuzz.** Intervals are spread by a few percent so kanji learned together don't stay due together; the
  spread is fixed per item, so the buttons show exactly what will happen.
- **Weakest first.** Due items are shown lowest predicted recall first, which matters after a break.
- **Hints and slips.** A writing pass after using the outline or stroke replay counts as Hard, and so does **Slip**:
  every stroke there, but one written backwards or out of order (logged as grade 2). A missing or extra stroke, or
  a wrong part, is a Fail. Grading honestly matters most here: the writing parameters are fitted from these grades.
- **Grade buttons.** One scale, how quickly the answer came: Forgot (Again: wrong, or nothing came), Slow (Hard:
  right, but you had to dig), Fine (Good: right, after a moment), Instant (Easy: right, no thinking). Practice and a
  card already rated today offer only Forgot / Fine, since only the day's first rating moves its memory.
- **Not reviews:** manual box changes on the kanji page and Compounds drill misses set a memory typical of
  the box; the other drills don't touch scheduling.

## Where things are

- Scheduler: `services/srs/fsrs.ts` (ts-fsrs, pinned) and `services/srs/writingSchedule.ts` (boxes).
- Parameters in the app: `services/db/fsrsParameters.ts` (`fsrs` key in the settings).
- Optimizer: `scripts/fsrs-optimize.js` with `scripts/fsrs/history.js` (backup → training data), using
  `@open-spaced-repetition/binding` (the official optimizer, a dev dependency; PC only).
