# Roadmap: KanjiApp today, and a PC reader for later

Where the app stands (late October 2026: everything below is in and working) and the plan for a PC companion: a web app and a browser extension
for reading Japanese on YouTube, Netflix and websites, in the spirit of
[Kimchi Reader](https://kimchi-reader.app) for Korean. Its Study part and the overlay on YouTube are built on
the `reader` branch (pc-reader.md section 16). CLAUDE.md has the detailed architecture of the app as it is.

## Decisions so far

- **The iPhone app stays React Native + Expo (TypeScript).** Development happens on Windows. Expo Go
  needs no Mac, and the unsigned IPA is built by GitHub Actions on a cloud Mac. Swift would add
  PencilKit (real Pencil vs finger), on-device Vision text recognition and widgets, but needs a Mac and
  would lock the core logic to Apple devices. Sideloading has the same 7-day free-Apple-ID limit either way.
- **The web app (PWA) and the browser extension are for the PC only.** The phone keeps the native app;
  no effort goes into making the web version good on a phone (Safari's storage eviction and the 37 MB
  dictionary download make it a poor phone app anyway).
- **No ML.** The sentence breakdown scores every possible split against the dictionary, and conjugations
  are undone by rules (see CLAUDE.md, items 11-12). It runs in milliseconds and needs no model or server.
- **No server yet.** All learner data lives in `user.db` on the devices. Onigi Reader (PC) links to the
  app through the sync merge (see [pc-reader.md](pc-reader.md), section 5).

## What the app has today

See CLAUDE.md for what the app does and where the code is, and `docs/README.md` for the feature docs. The code the PC
reader shares (`utils/`, `services/srs/`, `services/db/`, `assets/dict.db`) is plain TypeScript with no React Native or
Expo (CLAUDE.md, hard constraint 2; pc-reader.md 6.4).

## Next for the phone app

Recurring: optimize FSRS once a kind reaches about 1,000 reviews, then every 1–2 months
([fsrs-optimization.md](fsrs-optimization.md)); Review settings shows "ready to optimize".


Done in October 2026: **more flashcard types** (furigana and audio hints on card fronts, listening and production styles of word cards, example sentences with furigana on their backs), **counters** and **numbers, dates, times and prices** (Words tab → Counters &
numbers; the Numbers quiz was removed in 2.11.0, unused), **adverbs** as a Words-tab kind with notes for fixed partners,
**known-word tracking** (new / learning / known), **My words** (flashcards for any word, own daily limit),
the **Shirabe Jisho import**, ~15,000 **less common words** in the dictionary, Home and Lock Screen
**widgets**, Apple Pencil detection and text from photos (installed app). See CLAUDE.md.

Done in KanjiApp 2.7.0–2.8.0 (work-plan tracks P and R):

- **Practice sheet**: a kanji that cannot load says so instead of spinning (the empty sheet could not be
  reproduced; to be confirmed on the phone).
- **English → Japanese**: a list's review has an "English to Japanese" mode (2.7.0). Flashcards give a word
  that its reading card holds for 7 days a card of its own, with its own FSRS memory, a lower target (80%), a
  daily share of the reading reviews (25%, at least 5), never on the day of the reading card (2.8.0, backup
  v12). "Known needs English to Japanese" is a setting (off). Left out so far: mixed review, practice rounds,
  more-new, a separate optimizer set (at about 1,000 production reviews), a "read but not said" badge.
- **Mixed review over more lists** (2.7.0): beside Kanji, Verbs and Adjectives, any lists, each with its own
  count and all its words (`extraLists`), on the phone and in the Reader.

Agreed to come later, when the course reaches them (highest priority first):

- **Tama and Yuki in the Dynamic Island** (installed app, iPhone Pro): a Live Activity while Tama walks
  today's leg, in full colour in the island and on the Lock Screen. It lives in the widget extension, so it
  needs no new app slot. Plan in [widgets.md](widgets.md#planned-tama-and-yuki-in-the-dynamic-island).

- **Known words skip new flashcards**: done for the main deck in 2.5.0; My words follows in track R (R1).
- **Learning that teaches better** (work-plan track R, KanjiApp 2.6): review a word in the line it was saved
  from; example sentences you can almost read; cards that keep slipping get their note and lookalikes; a
  daily review cap and fewer new cards under a backlog; measured retention per kind; pitch on word cards.
  On the PC: next words to learn from your own videos and songs, and a shadowing loop. After S6, AI
  mnemonics, checked example sentences and feedback on sentences you write.

4. ~~**Grammar drills**~~ dropped (3 November 2026, the learner's choice: they take lessons, the app reminds).
   Built instead in 2.11.0: grammar **refreshers** (N level, Minna no Nihongo lesson, 2-3 points per pattern,
   27 more patterns), Words → Grammar by level or by lesson with "My lesson", saved lines opening a page with
   their grammar, and on the PC lines mined on their own (＋, X) and a quiet grammar row in the word popup.
5. **Onomatopoeia** (185: ゆっくり, はっきり, びっくり) and **conjunctions** (だから, しかし, それで) as
   Words-tab kinds; less urgent, JLPT tests them lightly.
6. **Keigo** (honorific and humble forms: いらっしゃる, 申す, お〜になる) when the course reaches N3; the
   conjugation engine would need the honorific verb table.

## Onigi Reader (the PC reader)

A separate Chrome extension in this repo (`reader/`, `reader` branch): the overlay on YouTube and songs, plus a Study
section for the PC. The plan, what is built and the decisions are in [pc-reader.md](pc-reader.md) (section 16 is
what exists); what to do next and in which order is in [work-plan.md](work-plan.md).

## Suggested order

1. Use the phone app for a few weeks; note anything slow (nothing is measured on the device yet).
2. The phone-app items above, as the course needs them.
3. Onigi Reader: see work-plan.md.

## Known limits to carry over

- The breakdown splits all-kana sentences less reliably (no kanji to anchor words), and has no
  full-sentence translation. Names and slang come out as unknown.
- `services/db/queries.ts` (~1,000 lines) should be split by area when it is next touched.
- `assets/dict.db` (~37 MB) is committed on every rebuild and grows the git history; Git LFS or building
  it in CI would fix that.
- Sideloading (`docs/ios-sideload.md`): in October 2026 iloader's SMS two-factor login failed (use a code
  from a trusted device) and SideStore sign-in gave error -80045 (change or reset the anisette server).
