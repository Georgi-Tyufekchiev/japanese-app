# Number listening

Hear a number, a price, a time, a date or a counted thing, and type what you heard. Both apps, opened from Counters &
numbers. It replaces the old Numbers quiz (removed November 2026): this one tests the ear only, never reading digits.
The learner's choice of 7 December 2026: listening only, both apps, nothing logged, whole dates, and times on their
own.

## 1. What it is

- **Where**: **Listen** on Counters & numbers, a card at the top of the page on the phone (`app/(tabs)/lessons/numbers.tsx`; reader:
  `reader/src/study/grammar/NumbersTables.tsx`). Not a Practice format and not in the Practice sheet.
- **Nothing is saved**: no `practice_log`, no FSRS, no streak, no journey, nothing in `user.db`, nothing in backups or
  sync. A round lives only on the screen.
- **A round** is 10 items of one kind (or Mix). Each item is spoken once when it appears; Play again and Slower (`NUMBER_SLOWER`, 0.5)
  replay it. The learner types the numbers and picks the parts that are not numbers, then Check shows the written form
  and its reading, with the wrong parts in Vermilion. The summary lists the misses (a tap says them); Again starts a
  new round with a new seed.
- **Readings** come only from `utils/numbers.ts` (the page's own tables, which are backed by the learner's lesson
  notes). Nothing is typed in by hand and no AI text is involved. The voice speaks the **kana reading**, never the
  written form, so it can't choose its own reading (ついたち, はつか, よじ, さんぼん).
- **Said part by part**: Japanese voices ignore spaces, so a whole `spoken` sent at once ran together (the hour took
  half the minutes). `spokenChunks` splits it at its spaces and after おく and まん (never leaving えん alone), and
  `speakJapaneseParts` (`utils/speech.ts`, `reader/src/speech.ts`) says each chunk as its own utterance, 300 ms apart,
  or 700 ms apart and at half speed on Slower. Leaving the screen stops the parts still waiting.

## 2. Kinds

| Kind | Spoken (example) | Written | The learner answers |
|---|---|---|---|
| Numbers (by size) | さんびゃくろくじゅうご | 365 | the number |
| Prices | せんよんひゃくはちじゅうえん | 1,480円 | the number, before 円 |
| Time | ごご よじ はん | 午後4時半 | 午前 / 午後, the hour, the minutes (半 is 30; blank or 0 when only the hour) |
| Dates | にせんにじゅうろくねん じゅうにがつ なのか げつようび | 2026年12月7日（月） | year, month, day, and the weekday (7 choices) |
| Counters | さんぼん | 3本 | the number and the counter (4 choices) |
| How long | にしゅうかん | 2週間 | the number and the unit (時間 日 週間 か月 年) |
| Mix | any of the above | | each item picks a kind |

Numbers has three sizes: **to 999** (1 to 3 digits), **to 99,999** (4 to 5 digits) and **10万 and up** (6 to 9
digits). Mix uses to 99,999.

## 3. Randomness

- **One generator**: `createRandom(seed)` from `utils/daily/seed.ts` (mulberry32; `next`, `int`, `pick`, `shuffle`),
  the one the grammar drill and the practice session already use. It is shared code, gives the same stream on the
  phone, the PC and in tests, and is fast enough to draw thousands of items in a test.
- **The seed** is the only impure part, made at the UI edge as the grammar drill does
  (`Math.floor(Math.random() * 0x7fffffff)` per round). `utils/numberListening.ts` never calls `Math.random`: the
  same seed and options always give the same round, which the tests pin.
- **Half the items are tricky**: a round alternates "tricky" and "plain" targets (then shuffles the order), and each
  item is redrawn until it matches its target (at most 50 draws; after that whatever came last is kept). Tricky means a
  sound change or a word of its own is in the reading (3.2). Uniform numbers would rarely hit さんびゃく or はっせん,
  and those are the point.
- **No repeats in a round**: an item whose written form is already in the round is redrawn (same 50-draw limit).

### 3.1 How each kind is drawn

- **Numbers**: the digit count is uniform over the size's range; the first digit is 1-9, each later digit is 0 with
  probability 0.4, else 1-9. For 10万 and up, the last four digits are all 0 with probability 0.5 (round 万, as in
  news and prices).
- **Prices**: one of three bands, uniformly. Coins: 1-999, rounded to 10 with probability 0.5. Shop: 100-9,999, the
  hundreds 1-99 then an ending from 00, 00, 50, 80, 98 or 0-99 (uniform). Big: 10,000-999,999, thousands 10-999 plus
  hundreds (100-900) with probability 0.3. Then, with probability 0.15, a last digit 0 becomes 4 (よえん).
- **Time**: 午前 or 午後 (always said), the hour 1-11 after 午前 and 1-12 after 午後 (午後12時 is noon). Minutes: none with probability 0.25 (only the hour), 半 with 0.2,
  else a multiple of 5 (5-55) with 0.5 or any of 1-59. The reading is `ごぜん|ごご` + `hourReading` + `minuteReading`
  or はん; 7分 is ななふん or しちふん (the page's table gives both), chosen at random.
- **Dates**: a real date. Year uniform 1990-2035, month 1-12, day 1 to the month's length (leap years counted). The
  weekday is that date's, worked out with `Date.UTC` (no time zone). Reading: `yearReadings` (the second, when there is one, with probability 0.3) + `MONTHS` + `dayReading`
  + the weekday's reading.
- **Counters**: a counter from `COUNTERS`, uniformly. n is 20 or 100 with probability 0.15 each (when the counter
  has them; never for つ), else 1-10. A cell with a second reading speaks it with probability 0.3. The 4 choices are
  the right counter and 3 others, shuffled, **never one that reads the same at that n** (いっかい is both 1回 and 1階;
  a test checks every counter at every n).
- **How long**: the same from `DURATIONS`; all five units are the choices.

### 3.2 Tricky

- Numbers: `numberReading(n)` differs from the plain reading (each digit + its unit, no sound changes): さんびゃく,
  ろっぴゃく, はっぴゃく, さんぜん, はっせん, いっせんまん.
- Prices: the number is tricky, or the price ends in 4 (よえん).
- Time: the hour is 4, 7 or 9, or the minutes end in ぷん.
- Dates: the day is 1-10, 14, 20 or 24, or the month is 4, 7 or 9, or the year ends in 4, 7 or 9.
- Counters and How long: the cell is `special` in `counterTable` (amber on the page), or the counter is つ.

## 4. Code

### 4.1 Shared (`utils/`, no React)

- `utils/numbers.ts` gains `yearReadings(y)` (the usual reading first, then the other: numberReading + ねん, with a
  last 4 read よ and a last 7 read しち or なな, as the 年 row of the How long table: 2024年 にせんにじゅうよねん) and
  `timeReading(half, h, m | 'half' | null)`.
- `utils/numberListening.ts` holds:
  - `NumberListeningKind = 'numbers' | 'prices' | 'time' | 'dates' | 'counters' | 'durations'`, `NumberSize =
    'small' | 'medium' | 'large'`, `NUMBER_LISTENING_KINDS` (key, label) and `NUMBER_SIZES` (key, label) for the chips.
  - `NumberItem`: `id`, `kind`, `spoken` (kana, parts split by a space), `written`, `tricky`, `expected` (a tagged
    union: `number` {value}, `time` {half, hour, minute}, `date` {year, month, day, weekday}, `counted` {value,
    symbol}) and `choices` (counter or unit symbols, for counters and How long).
  - `answerFields(item)`: what the screen asks for, in order: digit fields (`key`, `maxDigits`, `suffix` such as 年
    or 円, `optional`) and choice groups (`key`, options). Both apps draw the answer from it, so they ask the same.
  - `NumberAnswer`: `Record<string, string>` (field or group key to what was typed or picked).
  - `checkNumberAnswer(item, answer)`: `{ correct, parts: Record<key, boolean> }`. Digits compared as numbers
    (leading zeros and commas ignored); an optional minutes field left blank counts as 0.
  - `buildNumberRound({ kind: NumberListeningKind | 'mix', size, seed, count = 10 })`: `NumberItem[]`.
- Tests: `utils/__tests__/numberListening.test.ts` (and `numbers.test.ts` for the two new readings): the same seed
  gives the same round; every item's `spoken` matches what `utils/numbers.ts` gives for its `expected` (spaces
  removed); counts, ranges and real dates over 5,000 draws per kind; tricky items between 40% and 60% of each kind;
  no repeated written form in a round; no counter choice that reads the same; `checkNumberAnswer` on right, wrong,
  blank-minute, comma and leading-zero answers.

### 4.2 Phone

- `app/number-listening.tsx`, a `fullScreenModal` (registered in `app/_layout.tsx` like `grammar-drill`), opened
  with `?kind=` preset from the chip chosen on the page (a counter means Counters, a length of time How long, a topic
  its kind, In a sentence Mix).
- First the picker: the kinds as tiles, each with a written example (365, 午後4時半, 3本), three a row on an iPad and
  two on an iPhone; the size chips under Numbers; one filled button **Start · 10**. Then the
  items (the `PracticeHeader` with n / N and ✕), then `DrillSummary` (accent Indigo).
- The answer uses an **on-screen keypad** (`components/NumberPad.tsx`: 0-9 and ⌫, 44 pt keys, tabular digits), not
  the system keyboard: the number pad has no Done key, covers the screen and can't move between fields. A tap on a
  field focuses it; a field moves on by itself when it is full (year 4 digits; month, day and hour when the next
  digit can't fit, as 2 or 13; never from the last field).
- Indigo for audio and the active field, Sage for right, Vermilion only for the wrong parts. No praise text.
  `useReducedMotion` is honoured by whatever moves.

### 4.3 Onigi Reader

- `reader/src/study/grammar/NumberListening.tsx`, opened by **Listen** at the top of Counters & numbers; it takes the
  place of the tables until it is closed (✕ or Esc).
- The same picker, item and summary, laid out for the PC (`docs/ui-standard-pc.md`): typed answers in
  `<input inputmode="numeric">`, choices as buttons. Keys: Enter checks and then moves on, R plays again, S plays
  slower (not while typing in a field: there only Enter and Tab).
- Speech through `reader/src/speech.ts`.
