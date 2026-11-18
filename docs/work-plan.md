# Work plan

The one place for status: what is built, what is next, what still needs a look by hand, the releases, and the
decisions behind them. Each feature's detail lives in its own doc (`docs/README.md`); the architecture and rules in
CLAUDE.md. Rewritten 9 November 2026 in the docs consolidation (it replaces `roadmap.md`, `track-t.md` and the status
tables and progress logs that were spread over the feature docs).

## 1. How we work

- **One branch, `main`**, in `C:\japanese-app` (KanjiApp and Onigi Reader together since 9 November 2026; the old
  `reader` branch is deleted, its tip is the tag `reader-final`). Shared code is changed in place; KanjiApp never imports from
  `reader/`.
- **Sessions**: `.\scripts\session.ps1 -List` shows the steps with a key (`scripts\sessions.psd1`), and
  `.\scripts\session.ps1 d9` opens a tab running claude with that step's model, effort and opening message. For a
  step without a key: "Step <X>. Read docs/work-plan.md and the step's doc; work in this folder; follow the token
  rules."
- **Models**: Opus 5.5 for spikes, design docs, security and AI work; Sonnet 5.5 for building to a written design;
  Haiku 5.5 for version bumps and doc lines.
- **Token rules**: search before reading, at most 200 lines per read, short replies, say when the context reaches
  500k, name the recommended model and effort when planning.
- **At the end of a step**: write how it was built into its feature doc (where it differs from the design), move its
  line from Next to Built here, add anything left to check by hand to section 4 and to `docs/testing-checklist.md`,
  then commit.
- **Checks before every commit**:
  - `npm test` (with the doc citation guard, `scripts/__tests__/docCitations.test.js`), `npm run typecheck`,
    `npx expo lint --max-warnings 0`.
  - `npm run reader:test`, `reader:typecheck`, `reader:lint`; in `reader/`: `npm run build`, then `npm run e2e`.
  - Breakdown changes: `npm run breakdown:eval` not worse (breakdown.md 1).
- **Docs**: one place per fact. A citation like `pc-reader.md 6.2` must name a real heading (the guard test fails
  otherwise), so a section that moves gets its citations rewritten. Pictures a doc uses live beside it in a folder
  named after the doc.

## 2. Built

**KanjiApp** (the phone and iPad; 2.13.0 installed, 2.14.0 bumped (it carries 2.13.1), IPA still to build):

- Writing with stroke feedback, introductions before tests, FSRS writing schedule with box names Starting → Mastered;
  the practice sheet (CLAUDE.md item 5).
- Flashcards on FSRS-6, two decks (main, My words), card styles, English → Japanese cards with their own memory
  (2.8.0) and their own practice round (2.13.0, T1); mixed review over lists (2.7.0); workload limits and
  measured retention (2.6.0) (item 7, `fsrs-optimization.md`).
- Drills (Compounds, Fill the gap, Readings, Listening); no grammar drills, no Numbers quiz (2.11.0) (item 6).
- Today, Tricky kanji, Keeps slipping, notes, lists and course presets, the Shirabe Jisho import (items 8–10).
- Words tab: conjugation, adverbs, less common words, known words, My words, saved lines (2.3) and their pages
  (2.11.0) (items 11, 15).
- Grammar refreshers with N level and Minna no Nihongo lesson (2.11.0); Making questions and Connectors (2.13.0, T2,
  T3) (item 12).
- The sentence breakdown and the sentence card, Q1–Q5 (`breakdown.md`).
- Backup format v14, Merge a backup file, safety copies (item 14); iPhone ↔ iPad sync (`sync.md`); widgets
  (`widgets.md`); Pencil detection and text from photos (item 16).
- Tama's journey and souvenirs (`journey.md`); the garden and the shop were removed on 13 November 2026.
- The link with Onigi Reader over home Wi-Fi, no pairing (2.10.1); daily results stored and synced (2.12.0).

**Onigi Reader** (the PC; version 0.9.0):

- The foundation: one Chrome extension, the database in an offscreen worker, the security baseline
  (`pc-reader.md` 6, 10).
- Study: Today, Review with the drills, Words, Kanji, Grammar, Lists, Breakdown, Daily, Stats, Data, Settings,
  Ctrl+K, the practice sheet (pc-reader.md 4.9); Stats (4.10).
- The overlay on YouTube (pc-reader.md 6.6.1) and Netflix (6.6.2): the line, furigana, the popup, known words,
  comprehension %, the transcript, Save to…, saved lines, mined lines, the line's grammar.
- Songs: Apple Music, YouTube songs, LRCLIB, timing tools (pc-reader.md 4.6).
- The local AI's translation, Prepare this song, examples for a word and What it reads as (`breakdown.md` 5).
- The link with KanjiApp over home Wi-Fi (pc-reader.md 5.4).
- The journey map, stamp book and postcards (`pc-garden.md` 12); the garden scroll and the shop were removed on 13 November 2026.
- Daily puzzles: Nakama, Wadō, Hive, Chintō, the crossword, Tama's teahouse (`daily-games.md`, D2–D8s); Narabekae's
  pool files (`npm run daily:narabekae`), its day, its play reducer and its screen (D9 on 9 November 2026, D9s on 13 November 2026).
- More sources: subtitle files on every site (V2), local video (V3), any page (V6), the text reader (V7), Looked up 3+
  (V8), MKV subtitles (V9), EPUB (V10) (`pc-sources.md`).
- The PC file and the daily copy to a backup folder (pc-reader.md 6.2).
- The November 2026 consolidation: one branch; the Numbers quiz removed from the PC; "Starting" for box 1 and no
  "Box N"; one palette for the overlay (`OVERLAY_COLORS`) and one `.button`; `onSolid`; these docs.
- The phone's design pass (18 November 2026, from two ui-ux-pro-max reviews; four stages run by subagents): fills and
  text shades at 4.5:1 with a guard test, Starting without red in both apps, `Type` / `IconSize` / `MaxScale` (U2 on
  the phone), `Section`, the kanji page led by the kanji, the Today / Review dedupe, the canvas sized for large
  text (`useCanvasFit`), Settings' backup rows, vermilion only a miss or seal red.
- Design fixes K2–K7 (18 November 2026, `phone-redesign.md`): VoiceOver (sheets close with the two-finger Z, split
  rows), no combo badge, the type-scale guard, Today and Review rebuilt around one question each, the JLPT rings and
  box ladder on the Kanji tab, quiet section titles.

## 3. Next

In order where an order is given; each line says its model and effort.

1. **KanjiApp 2.14.0 on the phone** (2.13.1's contents plus the design pass): run the IPA workflow and sideload
   (`ios-sideload.md`), then the checks in section 4 and the checklist's "Design pass" block. Open: the digits 1–5 on
   the grid's status badge and in the status picker (the learner's call: keep, or name and colour only). Before the
   IPA: the rest of the phone's design fixes, K2–K8 in `phone-redesign.md`, done 18 November 2026; the IPA checks include the checklist's Design pass block.
2. **Daily puzzles**: all six have screens (D9s built 13 November 2026). Left: the learner judges Narabekae in the screen and reads
   its preview (section 4); Onigi Reader 0.9.0 is bumped.
3. **More sources** (`pc-sources.md`, one at a time, the learner's order): V11s and the headless part of V12s are
   done (9 November 2026; both PC only, `tabCapture` added for clips on Netflix and Crunchyroll). V11 names are built
   (9 November 2026, `pc-sources.md`). Next: V12s's two checks in the learner's Chrome (Opus · medium, `v12s`), then V12 clips
   (Sonnet · high); V13s a Firefox build (Opus · medium, `v13s`); then V1, spike
   S5 Crunchyroll + Jimaku with the learner present (Opus · high, `v1`); then V4 the Jimaku client and V5 the
   Crunchyroll adapter (Sonnet · high, `v4`, `v5`).
4. **A real parser** (`breakdown.md` 6; PC only, the phone is left aside): **done** (13 November 2026). Built: the analysis and
   hybrid, the phrase parser, pos and particle roles with the grammar patterns that use them, the card's negation scope and
   sentence type, the local AI's prompt carrying the heads, `sou-desu-ka` either split, Narabekae's chunks from the parse, and
   the UniDic and GSD credits on the Data page. Attachment stays at 87.9% / 82.4% on dev: training, word classes and a graph
   attacher were measured and gained nothing (`breakdown.md` 6.6), so the 6.7 grammar points (under the 90% bar) stay unbuilt
   until new data, such as a bunsetsu treebank, is available.
5. **Spoken lines** (`breakdown.md` 7; planned 13 November 2026; **Q7 and Q8 built 16 November 2026; Q9 built 18 November 2026, for the learner's try (`breakdown.md` 7.6); on 18 November the pure halves of Q10 (precision
   98.5%, bar 98%) and Q11 (91.3% when it answers, bar 90%) and all of Q12 built, for the learner's review; Q10's
   reader part built 18 November 2026 after P9 (the card's "Show the whole sentence", lyrics' "＋ previous / next line"),
   for the learner's try; Q11's reader part built 18 November 2026 (the popup's "fits this line's English"), so the
   track is built, awaiting the learner's review**): the breakdown and the sentence card on
   subtitle and lyric lines. A probe of 38 spoken-style lines found the errors in spoken forms and card labels, not in
   attachment, so no more attacher work. Six steps, each its own session and commit, in this order: Q7 spoken forms in
   the deinflection rules (Opus · medium, `q7`; built: たって "even if", rough い-adjectives, んない, emphasis; `breakdown.md` 7.4); Q8 card rules for spoken lines (Opus · medium, `q8`; built: adverbs, because, って at the end, links, questions without a mark, `breakdown.md` 7.5); Q9 the lines the
   breakdown could not read, as a list from what is watched (Sonnet · high, `q9`; built: `cut` pieces, the list in Study → Data, "Looks wrong"); Q10 the whole sentence across cues and
   lyric lines (Opus · medium, `q10`); Q11 the word sense that fits the line's English (Opus · medium, `q11`); Q12 grammar
   met in the videos (Sonnet · high, `q12`). Q7 and Q8 are shared code, so KanjiApp's next IPA carries them; Q9–Q12 are
   Onigi Reader (0.10.0 after Q9).
6. **U1**: the design review of the whole PC reader, towards a redesign (`pc-design-review.md`; planned 13 November
   2026; it replaces the localhost preview of Study). Four steps, in order: R0 the look tool, the real
   extension in headless Chrome steered by Claude (Sonnet · high, `r0`; **built 16 November 2026**, `npm run look`); R1 capture and review with the learner's data
   (Opus · high, `r1`; **done 16 November 2026**: six themes and 21 ranked findings in `pc-design-review.md` 3.1, the sites seen in the
   learner's Chrome); R2 the learner's discussion with Fable on the design approach and direction, ending in a brief
   (Fable · high, `r2`; **done 16 November 2026**, the brief in `pc-design-review.md` 4.1); R3 the direction shown on the real app, to choose from (Opus · high, `r3`). The redesign is a
   new plan after that. **U2**: a type scale on both apps (the phone has about 450 font-size literals, the PC 208);
   after U1, as the redesign's first step on the PC (P1 below).
7. **The PC reader's redesign** (`pc-redesign.md`; planned 16 November 2026 from the brief; **P0 built 16 November
   2026; P1 to P6 built 17 November 2026 before R3, on the defaults; R3 done and P7 built the same day
   (`pc-redesign.md` 5); P8 and P11's low pages built 18 November 2026, for the learner's review; next P9 and P10,
   which need the learner, then P11's closing**). Run by a
   managing Fable session that hands one step at a time to a subagent and checks it (`pc-redesign.md` 2), not by
   session keys. P0 the fixes that are not design (Sonnet · medium; built: song titles in Stats, the PC file's
   summary, the Keys grid, the stamp book's ink, the focus ring, text shades for small coloured text; what differs is
   in `pc-redesign.md` 5); R3 as above, filling in the choices;
   then P1 the scales, the frame and a guard test (Sonnet · high; U2 on the PC), P2 the shell (Sonnet · high), P3
   Today and Practice (Sonnet · high), P4 Mined (Sonnet · high), P5 the library and reading pages (Sonnet · high), P6
   sessions (Sonnet · medium), P7 Stats (Sonnet · high), P8 keys (Sonnet · high), P9 the overlay's sizes and the card
   (Sonnet · high, the learner's Chrome), P10 Netflix's panel (Opus · medium, a spike with the learner), P11 the low
   pages and closing (Sonnet · medium).
7. **Ultra reviews** (`/code-review ultra`, started by the learner): the order across areas is the learner's to set;
   it was named in the consolidation plan but not written down.
8. **Small, any time**:
   - On the phone, saved lines from a web page or a text show "0:00" and no link (`utils/savedLines.ts`: no time for
     `web` and `text`, `savedLineUrl` for an `http(s)` source); a Crunchyroll moment link if wanted.
   - Journey: Tama's walk is a position, not a movement; station names on the map show only for the selected one; no e2e for
     the seal press. Two overlay notes from an old screenshot ("romaji on its own faint line", "a dark transcript panel following
     the page theme") need a fresh screenshot from the learner.
   - The Japanese house (a tatami room, a veranda, a tokonoma) for Tama, Yuki and the `house` souvenirs (`journey.md` 3): the
     learner's idea, not designed yet; first a short design with mockups.
   - Print editions (a second Hiroshige series for the postcards) were a shop extra and are dropped with it; a second road
     (`journey.md` 4.5) is the way to more prints.
   - Lyrics: a listening check of about 20 songs (YouTube captions vs LRCLIB, matching, timing), spike S7, if the
     learner wants it.
9. **The phone, later**: Tama and Yuki in the Dynamic Island (`widgets.md`); onomatopoeia as a Words-tab kind; keigo
   when the course reaches N3 (the conjugation engine needs the honorific table); the crossword on the phone
   (`daily-games.md` 12). English → Japanese follow-ups: production cards in mixed review (existing cards only, the
   sibling rule kept), more-new, a "read but not said" badge, a separate optimizer set at about 1,000 production
   reviews. Recurring: optimize FSRS at about 1,000 reviews per kind, then every 1–2 months
   (`fsrs-optimization.md`); Review settings says "ready to optimize".

## 4. Not yet checked by hand

The items are in `docs/testing-checklist.md`; this is what has never been seen at all.

- **KanjiApp on the phone**: an English → Japanese practice round (Review → Practice), Making questions and
  Connectors (2.13.0), the lessons proposed for `qword-ka` (13), `qword-mo` (6) and `no-question` (20)
  against the book; with 2.13.1: "Starting" on the box staircase and kanji pages, no "Box" in Compounds and Tricky kanji, "Kanji
  come from" on Review, the filled buttons after `onSolid`, a song saved line opening its Apple Music link; with
  2.14.0 the whole design pass (checklist "Design pass"), above all the writing review at the largest text size.
- **The overlay after the palette change**: the YouTube light-page panel and the Netflix drawer (the e2e fakes neither
  page); the Phase 3 screenshots that differ only by timing were not all looked at.
- **Subtitle files on real sites** (V2): the drop, the keys and the 鬼 menu on YouTube and Netflix.
- **Local video** (V3): the folder chooser, the next episode, the codec notice; **MKV** (V9) on a real multi-GB file
  (its speed is not measured).
- **Any page** (V6): Chrome's permission prompt and the toolbar popup; **the text reader** (V7): choosing and
  dropping a `.txt`; **EPUB** (V10) with a real book.
- **Narabekae** (D9, D9s): a month of puzzles at each level (`npm run daily:preview -- narabekae <level> 30`), and playing the screen
  with a pen (the drag, the readings above the level); the learner built the screen first and will judge the puzzles in it.
- **The PC file and the backup folder**: the real `showDirectoryPicker`, a folder on another drive, "Allow the
  backup folder" after a Chrome restart, and removing and re-adding the extension.
- **The redesign's P0**: a song played in Apple Music showing its title in Stats (the e2e cannot log in), and the
  focus ring on a button inside a word's popup on a video.

## 5. Releases

| Release | Contents | State |
|---|---|---|
| KanjiApp 2.13.0 | T1–T3 | installed |
| KanjiApp 2.13.1 | "Starting", no "Box N", "Kanji come from", `onSolid`, the song-line link | bumped 9 November 2026; also the garden removed (Tama's journey screen, Yuki beside Tama) and Q7's spoken forms and Q8's card rules (16 November 2026); never built: carried by 2.14.0 |
| KanjiApp 2.14.0 | 2.13.1, plus the phone's design pass | bumped 18 November 2026; IPA still to build and sideload |
| Onigi Reader 0.5–0.7 | the daily puzzles D2–D8s; subtitle files and local video (V2, V3); any page and the text reader (V6, V7) | never set separately: `reader/package.json` stayed at 0.1.0 until 0.8.0 |
| Onigi Reader 0.8.0 | everything up to V10, the Numbers quiz gone, the PC file, one branch | 9 November 2026 |
| Onigi Reader 0.9.0 | Narabekae (D9, D9s) | 13 November 2026 |
| Onigi Reader later | the spikes V11s–V13s; Crunchyroll + Jimaku (V1, V4, V5) | planned |

Bump `reader/package.json` for each reader release; `app.json` + `package.json` together for each KanjiApp build,
then run the IPA workflow and sideload (`ios-sideload.md`).

## 6. Known limits

- The breakdown splits all-kana sentences less reliably (no kanji to anchor words), and on the phone names come out as
  unknown; Onigi Reader has the parser and the names dictionary (`breakdown.md` 6), and the common spoken forms are
  handled in both apps (Q7, `breakdown.md` 7.4).
- `services/db/queries.ts` (about 1,000 lines) should be split by area when it is next touched.
- `assets/dict.db` (about 37 MB) is committed on every rebuild and grows the git history; Git LFS or building it in
  CI would fix that.
- Nothing is measured on the device yet (speed of a 30-line breakdown, the first-launch dictionary copy).
- Sideloading (`ios-sideload.md`): in October 2026 iloader's SMS two-factor login failed (use a code from a trusted
  device) and SideStore sign-in gave error -80045 (change or reset the anisette server).

## 7. Decisions

- **The iPhone app stays React Native + Expo (TypeScript)**, developed on Windows and used as the installed
  app: the unsigned IPA is built by GitHub Actions on a cloud Mac and sideloaded, so no Mac is needed (Expo Go is
  hardly ever used). Swift would add PencilKit, Vision and widgets but needs a
  Mac and would lock the core logic to Apple devices (the installed app gets those through small native modules,
  CLAUDE.md constraint 1).
- **The PC gets one Chrome extension, Onigi Reader**, holding the overlay and its own pages (Study, the player, the
  text reader); no website or PWA (pc-reader.md D1). The phone keeps the native app.
- **No ML in the breakdown**: every split is scored against the dictionary and conjugations are undone by rules.
  Onigi Reader adds a real parser, still data on the device with no neural net or server (`breakdown.md` 6). The only AI is
  optional, local, on the PC, and only translates.
- **No server, no account, no paid services.** All learner data lives in `user.db` on each device; devices merge
  backups, sync over Multipeer, and the PC links over home Wi-Fi (no pairing or encryption, the learner's choice of 2
  November 2026).
- **One branch** (9 November 2026), the docs consolidated the same day, `docs/spikes/` deleted (restore from commit
  `308d95f` if needed).
- **The learner's naming and content choices**: box 1 is "Starting" and the UI never says "Box N"; "Tricky kanji" and
  "Keeps slipping" stay as they are; no grammar drills and no Numbers quiz in either app (grammar is reminders); daily
  games on the PC only for now; Prime Video and Disney+ dropped as sources.
