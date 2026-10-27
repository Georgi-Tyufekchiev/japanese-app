# Daily games: the plan

Status: planned (27 October 2026), nothing built. Onigi Reader only (the PC): a **Daily** section in Study
(`docs/pc-reader.md` 4.9). KanjiApp gets no screens, only the shared data (7). Built on the reader branch
(pc-reader.md 15), except the shared migration, backup and merge, which go on main.

## 1. What it is

Six small puzzles a day, in the spirit of the daily word games, made for Japanese and made from the dictionary the
apps already have. Each takes 2–5 minutes, and each ends on the words it used, so a puzzle leads into the learner's
flashcards. Solving a daily also sends Tama to a teahouse on the road (6).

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

- **The same puzzle for everyone at a level.** Each puzzle is generated from the date, the game and the level
  (seeded like the kanji of the day, `dayIndex` in `utils/today.ts`), so it is fair and the result can be shared.
  The personal part comes after the game (5). Nothing about the puzzle itself is stored.
- **Levels N5–N1, plus Auto.** Auto is the lowest level where the learner knows (or is learning) under 70% of that
  level's core words (`knowledgeSql`). It is fixed for the day at the first open, and each game's level can be
  changed.
- **Practice only.** No game writes an FSRS review or a `review_log` row, and none changes a box, so scheduling and
  the streak stay about reviews. A word only enters the queue when the learner saves it (5).
- **Kind.** No broken-streak messages and no timers that can't be turned off. Days played show on a calendar.
- **Free, offline, deterministic.** The generators are code over `dict.db`: no server, no model. Results are shared
  as text (an emoji grid copied to the clipboard).
- **Real data only.** Every word, reading and sentence comes from the dictionary and the Tanaka corpus. No
  hand-written puzzles; a small blocklist (`utils/daily/blocklist.ts`) drops words or groups that read badly.

### 2.1 Pools per level

- **Words**: common words (`words.common = 1`) whose estimated JLPT (`words.jlpt`, the hardest kanji's level) is the
  level or easier, ordered by `usage`, with **corpus usage of at least 3** (JMdict's "common" includes 公子, 中京,
  一女, 外電; the floor keeps 1,730 of 3,033 words at N4). At least one word per group is at the level itself, so
  N3 isn't all N5 words. Kana-only words have no estimate; they join from N5 by `core_rank` / `usage`.
- **In kanji-based games** (Nakama, Wadō, Hive): no words usually written in kana (JMdict `uk`, shown in kana by the
  apps, so 先ず can't be in "with 先") and no expressions (`exp`: 事にする).
- **Kanji**: `kanji.jlpt` at the level or easier.
- **Sentences** (並べ替え, crossword clues): Tanaka sentences whose kanji are all within the level.

## 3. The games

Each game is a generator (date + level → puzzle), a checker (rejects puzzles with no answer or more than one), and
a screen. When the checker rejects a puzzle, the generator tries the next seed, so every day still has one.

### 3.1 仲間 Nakama (groups)

- 16 word tiles; select four and Submit. Four mistakes allowed. The groups are revealed in four colours from
  easiest to trickiest (sage, indigo, amber and a fourth from the theme; never vermilion, which marks a miss).
- **Group kinds**, each a query that returns candidate groups with a label:

  | Kind | Example | From | From level |
  |---|---|---|---|
  | Shared kanji | 会社 会議 会話 出会い ("with 会") | `word_kanji` | N5 |
  | A kanji's reading | 一生 誕生 生涯 生じる ("生 read しょう") | `word_kanji.kanji_reading` | N4 |
  | Same part | 海 池 洗う 泳ぐ ("氵 water") | KanjiVG's component tree (`kanji.components`) | N4 |
  | Same sound | 関心 感心 歓心 寒心 ("かんしん") | `words.reading` | N3 |
  | Similar meaning | 早い 速い 素早い 迅速な | `word_relations` (synonyms) | N4 |
  | Looks like a る-verb, isn't | 帰る 切る 知る 入る | `words.conjugation` (v5r ending in -iru / -eru) | N4 |
  | な-adjectives ending in い | きれいな 嫌いな 丁寧な 失礼な | `words.conjugation` + reading | N5 |
  | Transitive (take を) | 開ける 閉める 始める 止める | `verb_pairs`; the checker uses JMdict's `vt` | N4 |

- **Red herrings on purpose**: a word with a reading group's kanji, read another way, in another group (分ける on
  a board with "分 read ぶん"; 経つ beside "経 read けい"). The spike found one in most puzzles by trying a few
  hundred seeds, which takes milliseconds.
- **Checker**: every word fits exactly one of the four labels; a word that also fits another label in the puzzle
  rejects the puzzle.
- **The checker tests what the learner sees**, not how the group was found:
  - Transitive means any verb JMdict marks `vt`. With only `verb_pairs`, 投げる, 学ぶ and 集める sat in other
    groups while "transitive" was an answer. Verbs marked both `vt` and `vi` (開く) stay out of the group.
  - "Same part" uses the part as drawn (KanjiVG's elements: 刂, 氵, 忄), not the Kangxi radical. The radical
    files 前 under 刀 and 帰 under 巾, which nobody sees.
  - A group's four words have different spellings (中 なか and 中 ちゅう both came up once), and in "with 研"
    no two words share a second kanji (研究, 研究者, 研究室 is one idea, not four).
- **Nothing repeats for weeks.** Each kind's groups, and a single-group kind's words, are stepped through in a
  fixed shuffled order by day, so a group only returns when its list is used up. A kind with few groups (homophones
  at N3: たつ and ひ only) is used at most once a week. In the spike without this, N5 got the same 南 千 半 十
  every day.
- After solving, each group shows its label with a short note (the る-verb trap links to the grammar note).
- Later, if the structural groups feel too hard at N5: topic groups (animals, food, weather) from WordNet's
  lexicographer files (`noun.animal`, `noun.food`). That needs nouns in the WordNet ETL and a dictionary schema bump
  (`SUPPORTED_DICTIONARY_SCHEMA`).

### 3.2 和同開珎 Wadō (the kanji in the middle)

The classic newspaper puzzle: four kanji around an empty square, arrows saying whether the missing kanji comes
before or after each (□→学 means "□学"; 大→□ means "大□"). One kanji makes all four compounds.

- Three puzzles a day, easy to hard. Hints: one compound's reading, then the kanji's meaning (they lower the score).
- **Answer**: type the kanji with the IME, or type a reading in romaji or kana and pick from the kanji with that
  reading (`kanji.onyomi` / `kunyomi`), so no IME is needed.
- **Generator**: a kanji at the level and four partners whose two-kanji common words are at the level or easier.
- **Checker**: no other kanji makes all four compounds in the same directions.
- A centre kanji doesn't come back within 60 days (a fixed order by day, as in Nakama); in the spike 名, 長 and 使
  came twice in a week.
- After: the four words with reading, meaning, known state and Save.

### 3.3 巣 Hive (compounds from seven kanji)

- Seven kanji in a honeycomb. Find common words written only with them (repeats allowed, no kana) that use the
  centre kanji. The found words fill in, in あいうえお order; ranks 見習い → 一人前 → 達人 → 名人 by the
  share found. A word using five or more of the seven is a bonus.
- **Answer**: type the reading (romaji or kana); every matching word made of the hive's kanji is accepted. The
  puzzle stays open all day.
- **Generator**: a centre kanji at the level, then six others chosen greedily for the most compounds. Keep sets
  with 12–40 words in the level's pool.
- Words outside the level's pool (rarer, or less common words) count as bonus words ✦ but not toward 名人.

### 3.4 珍答 Chintō (rare answers)

Seven prompts, one answer each, 25 seconds per prompt (a Relaxed switch turns the timer off). A correct answer
scores from 10 (the most common valid answer) to 100 (the rarest), by its corpus usage within the prompt's valid
answers.

- **Prompts** are templates over the dictionary, each with at least 20 valid answers at the level: a word with 生;
  a word where 生 reads せい; a godan verb ending in -く; an い-adjective about feelings (WordNet); a word starting
  with か, three kana long; a word with the 氵 radical; a な-adjective; a word with ぎゃ in it.
- **Answer**: spelling or reading, matched through `word_forms`. A reading matching several valid words
  (かんしん) scores the most common one, with "Did you mean…" afterwards to pick the intended word.
- After the round, each prompt shows the learner's answer and its rarity, plus the most common and the rarest
  answers at the level, each with known state and Save. This is the game that sends the most new words to My words.

### 3.5 クロスワード Crossword

- A katakana grid, as Japanese crosswords are written: one kana per cell, small kana written full size (ャ → ヤ,
  ッ → ツ), ー a cell of its own. 7×7 at N5 up to 11×11 at N1.
- **Clues** by level: the kanji spelling plus its meaning (N5–N4, a reading test), the meaning only (N3), a Tanaka
  sentence with the word masked (N2–N1, from `sentence_words.surface`).
- **Typing**: romaji becomes katakana as it is typed (`utils/kana.ts`); arrow keys, Tab to the next clue,
  Backspace steps back. Check a word or the grid, and reveal a cell (both are shown in the result).
- **Generator**: hand-made symmetric block templates (more blocks at N5), filled by backtracking over the pool's
  readings, seeded by the date. **Checker**: every run of two or more cells is a pool word, no word twice.
- **The spike says: precompute.** Random templates that keep the Japanese rules (blocks never side by side, none in
  the corners, white cells connected) filled 3 of 5 N4 grids at 7×7 (7 ms to 6 s), but 9×9 and 11×11 mostly failed
  or ran past 10 s, and N5's pool was too small for any 7×7. The fills also took weak entries (一 as ヒト, 休場).
  So: a year of grids made at build time with hand-made templates, a fill that prefers common words, then a read
  through the preview; 5×5 at N5.

### 3.6 並べ替え Narabekae (★ sentence order)

As in the JLPT: a sentence with four blanks in a row, one marked ★, and four chunks to put in order. The learner
orders all four (drag, or the keys 1–4); the score counts full orders, and the ★ chunk alone as in the exam.

- Five sentences a day. At N5–N3 each contains a grammar pattern of the level (`utils/grammarPatterns.ts`, found by
  the breakdown as the pattern pages do); at N2–N1, by sentence length and kanji only.
- **Chunks** from the sentence card's phrases (`utils/sentenceCard.ts`), four in a row around the pattern.
- **Checker**: no two chunks the same, and no two ending in the same particle (they could swap). Then every order of
  the four is scored with `word_bigrams` PMI at the chunk joins; the original order must beat every other order by
  a margin, or the sentence is skipped.
- After: the sentence with furigana, its English (`sentences.english`), the pattern linked, and the sentence card.

## 4. The Daily view (PC)

```
┌──────┬────────────────────────────────────────────────────────────────────────┐
│ Today│ Daily · Tuesday 27 October                              Level: Auto (N4)│
│ Daily│                                                                        │
│Review│  仲間 Nakama      ✓ 2 mistakes        和同開珎 Wadō    ✓ ✓ ·            │
│ Words│  巣 Hive          一人前 · 14 / 31     珍答 Chintō      410 ·  play      │
│ Kanji│  クロスワード      play                並べ替え         4 / 5            │
│ Lists│                                                                        │
│ ⚙    │  茶屋: Tama stopped at 丸子 for とろろ汁  ·  October ▢▣▣▣▢▣▣…            │
└──────┴────────────────────────────────────────────────────────────────────────┘
```

- One tile per game with today's state, the level chip, and the month's calendar of days played.
- A game opens in the main pane. The word list after a game (5) opens in the detail pane beside it, as the Words
  table does (pc-reader.md 7.4).
- Keyboard first: Enter submits, Esc goes back, Ctrl+Enter shares.
- The toolbar popup shows "Daily · 3 of 6" and opens the view.

## 5. After every game: the words

Every game ends on its words: each with furigana, meaning, known state (`KnownToggle`), the kanji's garden stage,
and **Save to…** (My words or a list, as in pc-reader.md 4.7). Shift-click selects several. Clicking a word opens
it in the detail pane. This is how the games feed the learner's flashcards without becoming reviews themselves.

## 6. The garden: Tama's teahouse (茶屋)

Hiroshige's Tōkaidō is full of teahouses (丸子's print is a teahouse serving its famous とろろ汁), and every
station had a 名物, a local treat travellers stopped for. So:

- **On a day with at least one daily solved, Tama stops at the teahouse** of the station where it is that day
  (`placeAt(legsWalked)`), and the station's 名物 appears on a tray beside Tama's basket.
- The treats are collected in a **名物帳** (book of treats), next to Postcards & gifts, one per station, earned the
  first time. Playing again at a station Tama hasn't left (no reviews yesterday) is "おかわり", a second helping:
  nice, but no new treat. So the treats follow the journey, and the journey still comes from reviews.
- On the PC's Tōkaidō map (pc-reader.md 4.11), stations where Tama had tea get a small teahouse mark.
- **Derived, never stored**: the tray and the book come from `daily_results` (synced, 7) and the journey, as the
  rules in pc-reader.md 4.11 ask. The phone shows nothing new (the learner wants KanjiApp for quick learning), but
  because the data syncs, it could show the tray later without any new data.
- **Data**: `MEIBUTSU` in `utils/meibutsu.ts`, hand-made like `utils/tokaido.ts`: station, treat, reading, a line
  of story, and a source. Check each speciality before adding it, as for the gifts. Known examples to verify:
  川崎 奈良茶飯, 小田原 ういろう, 箱根 甘酒 (the 甘酒茶屋), 府中 安倍川餅, 丸子 とろろ汁, 宇津ノ谷 十団子,
  日坂 わらび餅, 桑名 焼き蛤, 草津 姥が餅, 大津 走井餅. A station with no well-attested 名物 serves tea and 団子.
  The planned gift 姥が餅 (garden.md 3.5) moves here, since a treat is eaten and a gift is kept.
- Drawn in the reader's ink style; preview every treat with `sharp` in light and dark, as for the garden.

## 7. Data

The one new kind of user data. It goes through the usual checklist (pc-reader.md 15). The migration, backup and
merge are shared code on main, so KanjiApp stores and syncs the results without any screens: a restore or a sync
through the phone never loses them.

```sql
CREATE TABLE daily_results (
  game        TEXT    NOT NULL,           -- nakama | wado | hive | chinto | crossword | narabekae
  day         TEXT    NOT NULL,           -- local date YYYY-MM-DD
  level       INTEGER NOT NULL,           -- 5 (N5) .. 1 (N1)
  solved      INTEGER NOT NULL,           -- 1 once the game is finished successfully
  score       INTEGER,                    -- the game's own score (mistakes, points, words found)
  result      TEXT    NOT NULL,           -- JSON: the puzzle's answers and the learner's moves, to show it again
  finished_at TEXT,
  updated_at  TEXT    NOT NULL,
  PRIMARY KEY (game, day, level)
);
```

- `result` keeps the puzzle's answers, so an old result still shows after a dictionary rebuild changes what the
  generator would make for that day.
- **Backup**: the next format version (v11 if it lands with saved lines, pc-reader.md 5.2, else v12) adds
  `dailyResults`; older versions still import.
- **Merge**: per key, a finished result wins over an unfinished one, and between two finished ones the earlier
  `finished_at` (the first try counts). Never deleted, so no tombstones.
- `backupRoundTrip.integration.test.js` and `sync.integration.test.js` get rows of it.

## 8. Code layout

Shared folders (pure, under the lint rule, tested with node:sqlite against the built `dict.db`); KanjiApp never
imports them, so Metro never bundles them:

- `utils/daily/`: `seed.ts` (date + game + level → a seeded generator), `levels.ts` (pools, Auto), one file per
  game (`nakama.ts`, `wado.ts`, `hive.ts`, `chinto.ts`, `crossword.ts`, `narabekae.ts`) with its rules, checker and
  scoring, `share.ts` (the emoji text), `blocklist.ts`.
- `utils/meibutsu.ts`, `utils/teahouse.ts` (the tray and the book from results + journey).
- `services/db/daily.ts`: the pool queries and `daily_results` reads and writes.
- `reader/`: the Daily view and each game's screen.

## 9. Quality

Generated puzzles can be flat or ambiguous, and Nakama most of all. So:

- **Preview before shipping**: `npm run daily:preview -- <game> <level> <days>` prints puzzles from today on as
  text, to read a month of them at once (like `breakdown:eval`, not part of `npm test`).
- Each checker is unit-tested with hand-made bad puzzles (two answers, a word in two groups, swappable chunks).
- An integration test generates 60 days × 5 levels of every game and checks: always a puzzle, always one answer,
  the same puzzle for the same date, under the time budget.
- Words or groups that read badly go into `blocklist.ts` with a reason.

## 10. Build steps

1. ~~**Spike**: a week of Nakama and Wadō from the real `dict.db`, and crossword fills timed.~~ Done 27 October
   2026, at N5, N4 and N3, 0–8 ms a puzzle. Wadō was good from the start (発明 明白 文明 明日 → 明; 質問 問題
   疑問 訪問 → 問), apart from fragments like 時半 for the blocklist. Nakama became good after a second pass:
   usage floor, no kana-written words or expressions, herrings, and it showed what is still needed (3.1: the
   checker tests what the learner sees, nothing repeats for weeks). The crossword needs precomputing (3.5).
   The learner accepted the samples (27 October 2026): plan only for now, built later.
2. Shared: `seed.ts`, `levels.ts`, the `daily_results` migration, backup and merge (main), tests.
3. Wadō, Hive, Nakama, Chintō (generators, checkers, preview), then their screens in the reader.
4. The after-game word list (5) and sharing.
5. The teahouse: `MEIBUTSU` with sources, the tray, the 名物帳, previews with `sharp`.
6. Crossword (after its spike), then Narabekae.

The Daily view needs Study's frame (Phase 8 in pc-reader.md); it is listed under Phase 10 there.

## 11. Decisions (confirmed by the learner, 27 October 2026)

- **The same puzzle for everyone at a level**, with the personal part after the game.
- **PC only**: no game screens in KanjiApp, which stays for quick learning. The phone only stores and syncs the
  results.
- **Solving a daily does something in the garden**: the teahouse (6).
- **Dropped**: the estimation game and the Wordle-style kanji guess.
- **The spike's samples are good enough** to build on; planned now, built later (with Study, Phase 8).
