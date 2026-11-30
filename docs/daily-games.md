# Daily games

Six small puzzles a day in Onigi Reader's Study (the **Daily** section, `docs/pc-reader.md` 4.9). KanjiApp has no
game screens. It only stores, backs up and syncs the results (7). A game on the phone, the crossword first, is an idea
in `docs/later.md` 4.

## 1. What it is

Puzzles in the spirit of the daily word games, made for Japanese from the dictionary the apps already have.
- Each takes 2–5 minutes.
- Each ends on the words it used, so a puzzle leads into the learner's flashcards.
- Solving one sends Tama to a teahouse on the road (6).

| Game | In one line |
|---|---|
| **仲間 Nakama** | 16 words, 4 hidden groups of 4 |
| **和同開珎 Wadō** | The kanji in the middle that makes a compound with all four around it |
| **巣 Hive** | 7 kanji: find the compounds that use the centre one |
| **珍答 Chintō** | 7 quick prompts; the rarer your correct answer, the more it scores |
| **クロスワード Crossword** | A kana crossword with kanji, meaning or sentence clues |
| **並べ替え Narabekae** | JLPT 文法 question 2: order the four chunks and find the ★ |

Dropped by the learner: an estimation game (Fermi-style) and a Wordle-style kanji guess.

## 2. Rules

- **The same puzzle for everyone at a level.** Each puzzle is generated from the date, the game and the level, seeded
  from the date alone, as the kanji of the day is (`dailyRotation`, `utils/today.ts`; the games hash the key, `utils/daily/seed.ts`). The personal part comes after the game (5), and nothing
  about the puzzle itself is stored.
- **Levels N5–N1, plus Auto.**
  - Auto is the lowest level where the learner knows (or is learning) under 70% of that level's core words
    (`knowledgeSql`).
  - Auto is fixed for the day at the first open (`chrome.storage.local` key `daily`; if it is lost, the same data
    gives the same Auto).
  - Each game's level can be changed, and results always store the numeric level.
- **Practice only.** No game writes an FSRS review or a `review_log` row, and none changes a box. A word enters the
  queue only when the learner saves it (5).
- **Kind.** No broken-streak messages, and no timer that can't be turned off. Days played show on a calendar.
- **Puzzles wait** (the learner's choice: "I won't be able to do it every day, so why waste it"). Each game at each
  level steps through the days one puzzle at a time (`puzzleDay`, `utils/daily/schedule.ts`).
  - A tile shows the latest puzzle played while it is unfinished or was finished today, and the day after it once it
    was finished on an earlier day. It never goes past today, and a level never played starts on today's.
  - Done means finished (won or lost), or a Hive at 一人前 that was never ended.
  - A tile behind today says "The puzzle of Mon 5 Nov · 3 more waiting", and a finished puzzle offers **Next puzzle →**.
  - The open game keeps its puzzle until the learner leaves it.
  - Everything that counts days (the calendar, "3 of 6", the teahouse) counts the day played (`playedOn`), so
    catching up never fills in past days.
- **Free, offline, deterministic.** The generators are code over `dict.db`, with no server and no model. Results are
  shared as text (an emoji grid copied to the clipboard).
- **Real data only.** Every word, reading and sentence comes from the dictionary and the Tanaka corpus. A small
  blocklist (`utils/daily/blocklist.ts`) drops words or groups that read badly.

### 2.1 Pools per level

- **Words**: common words whose estimated JLPT level (`words.jlpt`, from the hardest kanji) is the level or easier,
  ordered by `usage`, with **corpus usage of at least 3**.
  - The floor is needed because JMdict's "common" includes 公子, 中京, 一女 and 外電.
  - At least one word per group is at the level itself.
  - Kana-only words have no estimate, so they join by `core_rank` / `usage`: the 500 most used core words at N5,
    1,000 at N4, the whole core from N3.
  - Words usually written in kana (`uk`) can join the same way: きれい is 綺麗, and 綺 is on no JLPT list.
- **In kanji-based games** (Nakama, Wadō, Hive): no `uk` words, since they are shown in kana and so 先ず can't be in
  "with 先", and no expressions (`exp`: 事にする).
- **Kanji**: `kanji.jlpt` at the level or easier.
- **Sentences** (Narabekae, crossword clues): Tanaka sentences whose kanji are all within the level.

## 3. The games

Each game has a generator (date + level → puzzle), a checker (rejects a puzzle with no answer or more than one), a
play reducer (`<game>Play.ts`) and a screen. When the checker rejects a puzzle, the generator tries the next seed, so
every day has one. **Nothing repeats for weeks**: groups, centres and prompts come in a fixed shuffled order by day
(`rotation.ts`), so one only returns when its list is used up.

### 3.1 仲間 Nakama (groups)

- 16 word tiles; select four and Submit. Four mistakes are allowed.
- The groups are revealed in four colours from easiest to trickiest: sage, indigo, amber and a fourth from the theme.
  Never vermilion, which marks a miss.
- Tiles are words as the apps show them: kana for `uk` words, な after a な-adjective. Two tiles never look the same.
- **Group kinds** (`utils/daily/nakama.ts`):

  | Kind | Example | From | From level |
  |---|---|---|---|
  | Shared kanji | 会社 会議 会話 出会い ("with 会") | `word_kanji` | N5 |
  | A kanji's reading | 一生 誕生 生涯 生じる ("生 read しょう") | `word_kanji.kanji_reading` | N4 |
  | Same part | 海 池 洗う 泳ぐ ("氵 water") | KanjiVG's elements (`kanji.components`) | N4 |
  | Same sound | 関心 感心 歓心 寒心 ("かんしん") | `words.reading` | N3 |
  | Similar meaning | 早い 速い 素早い 迅速な | `word_relations` (synonyms) | N4 |
  | Looks like a る-verb, isn't | 帰る 切る 知る 入る | `words.conjugation` (v5r ending in -iru / -eru) | N4 |
  | な-adjectives ending in い | きれいな 嫌いな 丁寧な 失礼な | `words.conjugation` + reading | N4 |
  | Transitive (take を) | 開ける 閉める 始める 止める | JMdict's `vt` | N4 |

- **Each board** has a "with X" group (the easy way in) and three other kinds taken in turn. Of up to 600 candidate
  boards, the first the checker accepts with the most red herrings wins (a word with a reading group's kanji, read
  another way, in another group). About 70% of boards above N5 have one.
- **N5 is "with X" only.** Pulling in N4 words would break the level.
- **Kinds with few members**: single-group kinds with under 28 words come every third day; kinds with under 7 groups
  come once a week.
- **The checker tests what the learner sees**:
  - Every word fits exactly one of the four labels.
  - Transitive means any verb JMdict marks `vt`, and verbs marked both `vt` and `vi` (開く) stay out.
  - "Same part" uses the part as drawn (刂, 氵, 忄), not the Kangxi radical, and four different kanji.
  - A group's words have different spellings, and in "with 研" no two share a second kanji.
  - "Similar meaning" needs four mutual WordNet synonyms of one part of speech, without ある, いる, おる, する, なる,
    できる or やる. WordNet is experimental (docs/rules.md 4).
- After solving, each group shows its label with a short note (the る-verb trap links to the grammar note).

### 3.2 和同開珎 Wadō (the kanji in the middle)

The classic newspaper puzzle: four kanji around an empty square, and arrows saying whether the missing kanji comes
before or after each (□→学 means "□学", 大→□ means "大□"). One kanji makes all four compounds.

- **Three puzzles a day**, easy to hard (`utils/daily/wado.ts`):
  - Easy uses the centre's 6 most used compounds, middle 10, hard any.
  - Arrows go in both directions where the centre has them.
- **Hints**: one compound's reading, then the kanji's meaning. Both lower the score.
- **Answer**: type the kanji with the IME, or type a reading in romaji or kana and pick from the kanji with that
  reading. Only the centre is accepted.
- **Checker**: no other kanji makes all four compounds in the same directions. This is checked against every common
  two-kanji word of any level, so a real alternative is never marked wrong.
- **Centres per level**: N5 37 (12 days before one returns), N4 94, N3 205, N2 81, N1 93. A returning centre gets
  other partners when it has them.
- After: the four words with reading, meaning, known state and Save.

### 3.3 巣 Hive (compounds from seven kanji)

- **The puzzle**: seven kanji in a honeycomb. Find common words that use the centre kanji and no kanji outside the
  seven.
  - Repeats are allowed, and **hiragana is allowed** (生まれる counts with 生); katakana loanwords don't.
  - Found words fill in, in あいうえお order.
  - Ranks go 見習い → 一人前 (30%) → 達人 (60%) → 名人 (all), by the share found.
  - A word using three or more of the seven is marked ◆.
- **Why okurigana are in**: nearly every compound is two kanji, so a kanji-only hive gives a median of 4–5 words, and
  no common word uses five of seven. A hive needs 6–40 of the level's words (2 or more at the level itself).
- **Answer**: type the reading (romaji or kana). Every matching word made of the hive's kanji is accepted, and the
  puzzle stays open all day.
- **Generator** (`utils/daily/hive.ts`): a centre from the day's order, then six others chosen greedily for the most
  words. Words outside the level's pool count as bonus words ✦, but not toward 名人.

### 3.4 珍答 Chintō (rare answers)

Seven prompts, one answer each, 25 seconds per prompt (a Relaxed switch turns the timer off). A correct answer scores
from 10 (the most common valid answer) to 100 (the rarest), by how many valid answers are more common.

- **Prompts** (`utils/daily/chinto.ts`) are templates over the dictionary, for example:
  - a word with 生, or a word where 生 reads せい;
  - a godan verb ending in -く (or -す, -む …), or an ichidan verb;
  - an い-adjective or a な-adjective;
  - a three-kana word starting with か, a word with the 氵 part, a word with ぎゃ in it.
- **How many answers a prompt needs**: 20 valid answers at the level, or **12 at N5** (`chintoMinAnswers`), which gives
  N5 49 prompts.
- **Not accepted as an adjective**: 無い and したい (`NOT_ADJECTIVE_ANSWERS`).
- **Answer**: spelling or reading, matched through `word_forms`. A reading that matches several valid words scores the
  most common one, with "Did you mean…" afterwards.
- **After the round**: each prompt shows the learner's answer and its rarity, plus the most common and rarest answers,
  each with Save.

### 3.5 クロスワード Crossword

- **The grid**: katakana, as Japanese crosswords are written: one kana per cell, small kana written full size (ャ → ヤ),
  ー a cell of its own. Sizes are 5 × 5 at N5, 7 × 7 at N4, 9 × 9 at N3–N2, 11 × 11 at N1.
- **Clues**:
  - N5–N4: the written word. A spelling is used only where one reading is at least 3 times as common as any other, and
    a kana word gets its meaning instead.
  - N3: the meaning.
  - N2–N1: the shortest corpus sentence using the word as written, with its kanji within the level and at least 8
    other characters; otherwise the meaning.
  - Every clue keeps the meaning, for a hint.
- **Made ahead**: generating grids live was too slow and too weak at 9 × 9 and up.
  - `npm run daily:crosswords -- [--days 400] [--start] [--out <dir>] [--levels]` (`scripts/daily-crosswords.js`)
    writes 400 days per level to `reader/public/daily/crosswords/N<level>.json`, in the format of
    `utils/daily/crosswordFile.ts`.
  - Templates are fixed (`crosswordTemplates.ts`).
  - The fill (`crossword.ts`) is backtracking: common words first, an answer rests 10 days (`REST_DAYS`), no answer
    twice. It stops on a step count, so a rebuild writes the same files.
  - A rerun keeps every day already made and adds days up to 400 after today. Rerun it when `dict-version.json`
    changes.
  - `crosswords.integration.test.js` checks every grid against dict.db.
- **Answers**: the level's pool without particles, auxiliaries, the copula and conjunctions.
- **The screen** (`reader/src/daily/CrosswordScreen.tsx`, rules in `crosswordPlay.ts`):
  - One text field takes romaji (becomes katakana as typed; `-` is ー), IME kana or katakana.
  - Tab / Shift+Tab move between clues, Space turns across/down, and the arrows and Backspace move.
  - Check word, Check grid, Reveal cell (−4 points) and Give up.
  - Solved means every cell is right; the score is cells right less 4 per reveal.

### 3.6 並べ替え Narabekae (★ sentence order)

As in the JLPT: a sentence with four blanks in a row, one marked ★, and four chunks to put in order.

- **Five sentences a day.** At N5–N3 each contains a grammar pattern of the level, found as the pattern pages find it.
  At N2–N1 they are chosen by length and kanji only.
- **Chunks** (`chunkWindows`, `utils/daily/narabekae.ts`): four phrases in a row.
  - They come from the parser's phrases (`SentenceBreakdown.phrases`), or from the card's finer phrases where the
    parse gives no window.
  - Each chunk is 2–9 characters, with no sentence ending as a chunk, and at least 3 characters of sentence around them.
  - **No word is cut at a blank's edge** (`splitsAWord`): no cut after a prefix, before a suffix or counter, between a
    bare noun and the next word (except time words and adverbs), or after a ます-stem.
- **Checker** (`windowProblem`):
  - No two chunks are the same or end in the same particle.
  - Every other order of the four must score at least 1 below the original, summed `word_bigrams` PMI at the joins.
- **The word rule**: every word is within the level, the level above, or the 1,500 most used core words. The pattern's
  own pieces, kana function words and katakana words always pass, and nothing the breakdown can't read passes.
- **Pool files, made ahead**: `npm run daily:narabekae -- --analysis 2.1.2` (`getNarabekaeEntries`,
  `services/db/dailyPools.ts`) writes `reader/public/daily/narabekae/N<level>.json`.
  - It needs the parser's local data (`parser:load -- 2.1.2`, `parser:train`).
  - Rerun it when `dict-version.json`, the breakdown or the parser's weights change.
  - The daily integration test re-derives a sample and fails when the files no longer match.
  - Pool sizes (30 November 2026): N5 656 (49 of 61 patterns), N4 626 (60 of 64), N3 136 plus 1,052 without a pattern, N2 1,500, N1 1,500.
- **The day** (`narabekaeForDay`):
  - At N5–N3, five patterns a day from a fixed cycle, a pattern getting at most 4 turns per cycle, never twice in a day.
  - N3 has few patterns, so it also gets sentences without one, every other slot. Since the quality ordering (example-sentences.md 5.5), N3's patterns fill the month on their own (150 entries), so the pool currently has no free sentences; the code still adds them when patterns fall short.
  - At N2–N1, a shuffled order of the pool.
  - The ★ and the shuffle are seeded by the day.
- **Play and score** (`narabekaePlay.ts`): each sentence is submitted once, as in the exam. The score is the ★ chunks
  right (0–5), with full orders counted apart; solved means at least 3 ★ right. Share: 🟩 in order, 🟨 the ★ only, ⬛
  the ★ wrong.

## 4. The Daily view (PC)

- **In the rail**: `{ id: 'daily', label: 'Daily', glyph: '遊' }` in `reader/src/study/sections.ts`. It has no Alt key,
  and is reached from the rail, Ctrl+K and a tile on Today.
- **Tiles**: one per game, with the state of its puzzle (today's, or one that waited), the level chip, and the month's
  calendar of days played (‹ › for earlier months).
- **The calendar**: a day played is a button that lists what was played that day (`playedOnDay`). Open shows each game
  as it was left, with its words to save.
- **Opening a game**: it opens in the main pane, and the word list after it (5) opens in the detail pane.
- **Keys**: Enter submits, Esc goes back, Ctrl+Enter shares.

### 4.1 Decided while building

- **Solved** (the `solved` flag):
  - Wadō: all three puzzles solved (giving one up finishes the game unsolved).
  - Hive: from 一人前, recorded when it is reached while the puzzle stays open.
  - Nakama: all four groups found.
  - Chintō: the seven prompts over with at least four answered.
  - Crossword: every cell right.
  - Narabekae: at least 3 ★ right.
- **Wadō score**: 100 per puzzle, −25 per hint, −10 per wrong kanji, never under 20 once solved, 0 for a reveal.
- **Saved results** hold the puzzle (Wadō's three, Hive's words, Nakama's board, the crossword's grid). Chintō's holds
  only each prompt's answer and its most common and rarest answers; if the prompts differ after a dictionary rebuild,
  what is left counts as passed.
- **Preferences** (`chrome.storage.local` key `daily`): `{ day, auto, levels, relaxed }`. `levels` and `relaxed` are
  kept from day to day, and `auto` is fixed per day.
- **The Narabekae screen** (`reader/src/daily/NarabekaeScreen.tsx`):
  - Five numbered pills, one sentence at a time.
  - Click a chunk or press 1–4 to fill the blanks in order, or drag (pointer events: mouse and pen). Backspace or a
    click on a placed chunk takes it back, and Enter submits. Chunk buttons never take focus.
  - **Readings only over kanji above the puzzle's level** (the learner's choice, `utils/daily/narabekaeRuby.ts`).
  - After a submit: the verdict, the right order, then `SentenceStudy` (`reader/src/study/SentenceStudy.tsx`) with the
    item's pattern found by id and shown first.
  - At the end: the words (`narabekaeWords`, without function words: `FUNCTION_POS`, `utils/daily/levels.ts`).

## 5. After every game: the words

Every game ends on its words (`reader/src/daily/GameWords.tsx`, `services/db/dailyWords.ts`). Each word has
furigana, its meaning, its known state (`KnownToggle`) and **Save to…** (My words or a list, pc-reader.md 4.7).
Shift-click selects several, and clicking a word opens it in the detail pane. This is how the games feed the
flashcards without becoming reviews themselves.

## 6. Tama's teahouse (茶屋)

Every Tōkaidō station had a 名物, a local treat travellers stopped for (丸子's print is a teahouse serving its
とろろ汁).

- **When Tama stops**: on a day with at least one daily solved, Tama stops at the teahouse of the station where Tama is
  that day (`placeAt(legsWalked)`).
- **The stamp book**: the station's cell shows its treat once Tama has had tea there (the learner's choice). Playing
  again at a station Tama hasn't left is おかわり, a second helping, with no new treat. So the treats follow the
  journey, and the journey still comes from reviews.
- **The map**: stations where Tama had tea get a small teahouse mark (`art/Stamps.tsx`).
- **Derived, never stored**: everything comes from `daily_results` and the journey (pc-reader.md 4.11). The phone shows
  nothing of it.
- **Data**: `MEIBUTSU` in `utils/meibutsu.ts`, hand-made (station, treat, reading, a line of story, a source, a sprite
  id), with 18 checked treats. The other 37 stations serve tea and 団子 (`DEFAULT_TREAT`). Check a speciality (a
  print, a city page) before adding it, and put the link in `source`. `utils/__tests__/teahouse.test.ts` checks the
  order, the sources and that every sprite is used.
- **Art**: a few painted treats shared across stations, painted by the learner with Gemini and composited (never
  watercolour faked in SVG). Until they arrive, the reader shows each treat's name in ink (6.1).

### 6.1 The painted treats (still to paint)

14 treat sprites plus one tray plate. The data lives in `utils/meibutsu.ts` (`TREAT_SPRITES`); the tray, the first
tea per station and おかわり are in `utils/teahouse.ts`.

| Sprite | What is painted | Stations |
|---|---|---|
| `dango` | Three round dango on a bamboo skewer, glazed amber (mitarashi) | every station with no famous treat |
| `jugo-dango` | A loop of string strung with ten tiny white dumplings, hung like a charm | 岡部 十団子 |
| `anko-mochi` | Two soft white mochi, half under smooth dark bean paste | 保土ヶ谷 牡丹餅, 四日市 なが餅, 関 関の戸, 草津 姥が餅, 大津 走井餅 |
| `kinako-mochi` | Two mochi rolled in golden kinako, a little sugar on top | 府中 安倍川餅 |
| `kashiwa-mochi` | A white mochi folded in a glossy green oak leaf | 二川 柏餅 |
| `uiro` | Two slices of pale and dark steamed uirō, set like small bricks | 小田原 ういろう |
| `amazake` | A small earthen cup of cloudy white amazake | 箱根 甘酒 |
| `chameshi` | A lidded lacquer bowl of light-brown tea rice, a small cup of tofu soup beside it | 川崎 奈良茶飯 |
| `tororo` | A bowl of barley rice under a pour of white grated yam, a pinch of green aonori | 鞠子 とろろ汁 |
| `somei` | Two triangles of sticky rice dyed bright gardenia yellow | 藤枝 染飯 |
| `tamago` | A small pot of golden egg foam, risen above the rim | 袋井 卵ふわふわ |
| `dengaku` | Three skewers of tofu with dark sweet miso, a little bowl of green-flecked rice | 吉田 菜飯田楽, 石部 目川田楽 |
| `hamaguri` | Two grilled clams, shells open, a little steam | 桑名 焼き蛤 |
| `ame` | A small packet of amber candy pieces, one unwrapped | 日坂 子育飴 |
| `tray` (the plate) | An empty round lacquered tray with a cup of green tea on it, seen from three-quarters above | every tray |

**The prompt for Gemini.** One sheet, so the 14 share a hand, a palette and a light. If Gemini crowds them, ask for
two sheets of 7 with the same style lines.

```
A watercolour asset sheet of Japanese teahouse sweets and dishes from the Edo-period Tōkaidō road, in the same
hand-painted style as a Japanese garden asset sheet: soft wet-on-wet washes, visible paper texture, delicate ink
outlines, warm muted colours, gentle light from the upper left. Each item is painted separately, small and centred
in its own cell of a 4 × 4 grid, seen from three-quarters above, with no table, no shadow beyond a faint soft one,
on a flat pure magenta background (#FF00FF) so it can be cut out. No text, no labels, no people.
Items, in order:
1. three round dango on a bamboo skewer, glazed amber
2. a loop of string strung with ten tiny white dumplings, hung like a charm
3. two soft white mochi, half covered in smooth dark red-bean paste
4. two mochi rolled in golden roasted soybean flour
5. a white mochi folded in a glossy green oak leaf
6. two slices of pale and dark steamed rice cake, like small bricks
7. a small earthen cup of cloudy white sweet rice drink
8. a lidded red lacquer bowl of light-brown rice cooked in tea, with a small cup of tofu soup
9. a bowl of barley rice under a pour of white grated yam, with a pinch of green seaweed flakes
10. two triangles of sticky rice dyed bright gardenia yellow
11. a small pot of golden egg foam risen above the rim
12. three skewers of grilled tofu with dark sweet miso, and a little bowl of rice flecked with chopped greens
13. two grilled clams with open shells and a little steam
14. a small paper packet of amber candy pieces, one unwrapped
```

The tray plate, on its own:

```
A watercolour painting of an empty round red-and-black lacquered serving tray seen from three-quarters above, with a
small cup of green tea standing on its left side and space on the right for a dish. Same style as a Japanese garden
asset sheet: soft wet-on-wet washes, visible paper texture, delicate ink outlines, warm muted colours, light from the
upper left. Centred, on a flat pure magenta background (#FF00FF), no table, no text.
```

**Bringing them in.**
1. Cut each cell out on the magenta key into a transparent PNG named after its sprite (`dango.png` … `tray.png`),
   about 256 px on the long side, in `reader/public/treats/`.
2. Preview the composite with `sharp` (the tray with each treat, light and dark, at stamp-book size) before wiring it
   in.
3. A sprite that reads badly is repainted, not patched in SVG.

## 7. Data

```sql
CREATE TABLE daily_results (
  game        TEXT    NOT NULL,           -- nakama | wado | hive | chinto | crossword | narabekae
  day         TEXT    NOT NULL,           -- the puzzle's day, local YYYY-MM-DD (not when it was played, 2)
  level       INTEGER NOT NULL,           -- 5 (N5) .. 1 (N1)
  solved      INTEGER NOT NULL,           -- 1 once the game is finished successfully
  score       INTEGER,                    -- the game's own score (mistakes, points, words found)
  result      TEXT    NOT NULL,           -- JSON: the puzzle's answers and the learner's moves, to show it again
  finished_at TEXT,
  updated_at  TEXT    NOT NULL,
  PRIMARY KEY (game, day, level)
);
```

- **Shared code**: the migration, backup and merge are shared, so KanjiApp stores and syncs the results without any
  screens. A restore or a sync through the phone never loses them.
- **`result`** keeps the puzzle's answers, so an old result still shows after a dictionary rebuild.
- **Finished** means `finished_at` is set (won or lost). The first try counts: `saveDailyResult` (`services/db/daily.ts`)
  never replaces a finished row, and unfinished saves replace each other.
- **Backup** v14 (`dailyResults`, KanjiApp 2.12.0).
- **Merge** (`syncMerge.ts`, commutative and idempotent), per key:
  - a finished result wins over an unfinished one;
  - between two finished ones, the earlier `finished_at`;
  - between two unfinished ones, the newer `updated_at`;
  - a tie goes to the smaller `result`.
- **Never deleted**, so there is no `recordDeletion` and no tombstone.
- **Tests**: `backupRoundTrip.integration.test.js` and `sync.integration.test.js` carry rows of it.

## 8. Code layout

These shared folders are pure, under the lint rule, and tested with node:sqlite. KanjiApp never imports them, so Metro
never bundles them.

- **`utils/daily/`**:
  - `seed.ts` (date + game + level → a seeded generator), `levels.ts` (pools, Auto), `rotation.ts`.
  - One file per game with its rules, checker and scoring.
  - One **play reducer** per game (`<game>Play.ts`: moves, check, reveal, score, finished, the `result` JSON). It takes
    kana or kanji, never key events.
  - `crosswordFile.ts`, `share.ts`, `blocklist.ts`, `schedule.ts`.
- **`utils/meibutsu.ts`, `utils/teahouse.ts`**: the treats and the tray.
- **`services/db/daily.ts`** (`daily_results`) and **`services/db/dailyPools.ts`** (the pool queries).
- **`reader/src/daily/`**: the Daily view and each game's screen, which only draw the reducer's state.

## 9. Quality

- **Preview**: `npm run daily:preview -- <game> <level> <days> [start]` (`scripts/daily-preview.js`) prints a month of
  puzzles as text, to read at once, and writes them to `.etl-cache/daily-preview/<game>-N<level>.txt`.
- **Checkers**: each is unit-tested with hand-made bad puzzles (two answers, a word in two groups, swappable chunks).
- **Integration**: `services/db/__tests__/daily.integration.test.js` generates 60 days × 5 levels of every game and
  checks that there is always a puzzle, always one answer, the same puzzle for the same date, and that it stays under
  the time budget.
- **Bad words**: words or groups that read badly go into `blocklist.ts` with a reason.

## 10. Checks

- **Every change**: the usual checks (work-plan.md 1), the daily integration test, and a preview of the game changed.
- **After a dictionary rebuild**: rerun `daily:crosswords` and `daily:narabekae`.

## 11. Decisions (confirmed by the learner)

- **Fairness**: the same puzzle for everyone at a level, with the personal part after the game.
- **PC only**: KanjiApp stays for quick learning and only stores and syncs the results.
- **Tama**: solving a daily does something for Tama (the teahouse), and the treats are collected in the stamp book.
- **Treat art**: a few painted sprites shared across stations.
- **Dropped**: the estimation game and the Wordle-style kanji guess. There are no coins: the shop was removed on 13
  November 2026.
