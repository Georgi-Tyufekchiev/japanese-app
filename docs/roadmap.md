# Roadmap: KanjiApp today, and a PC reader for later

Where the app stands (November 2026: everything below is in and working) and the plan for a PC companion: a web app and a browser extension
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
  Planned (8 Nov 2026, not started): a real parser, UniDic morphology plus a learned dependency model, still
  data on the device with no neural net or server; see [parser-plan.md](parser-plan.md).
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

Done in KanjiApp 2.5–2.12 (work-plan tracks P and R, all seen on the phone by 7 November 2026): English → Japanese
in list reviews and as cards of their own (own memory, 80% target, a daily share), mixed review over any lists,
learning features that teach better (saved-line cards, examples you can almost read, cards that keep slipping, a
review cap, measured retention, pitch on cards), grammar refreshers instead of grammar drills (2.11.0), daily
results in backups (2.12.0).

Next (work-plan.md, track T, asked for on 7 November 2026):

1. **Practise English → Japanese on its own** (built, KanjiApp 2.13.0: Review → Practice → English → Japanese, and E in the
   Reader; the weakest production cards, logged as practice). Follow-up: production cards in mixed review (existing
   cards only, the same-day rule kept).
2. **Making questions** (built, KanjiApp 2.13.0): a reference page at the head of Words → Grammar (question words, the ways
   to ask, a statement turned into a question), and the Reader's Grammar → Making questions tab.
3. **Connectors** (built, KanjiApp 2.13.0): a reference page beside Making questions: sentence starters by job (それで, ところで…)
   and the endings that join clauses, with real sentences; replaces the planned "conjunctions" kind.

Later, when the course reaches them:

- **Tama and Yuki in the Dynamic Island** (installed app, iPhone Pro): a Live Activity while Tama walks today's
  leg, in the widget extension (no new app slot). Plan in [widgets.md](widgets.md#planned-tama-and-yuki-in-the-dynamic-island).
- **Onomatopoeia** (185: ゆっくり, はっきり, びっくり) as a Words-tab kind; JLPT tests them lightly.
- **Keigo** (いらっしゃる, 申す, お〜になる) at N3; the conjugation engine would need the honorific verb table.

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
