# AI explanations (phone, 25 Dec 2026)

The learner: "in a breakdown I don't really understand what this particle is there, can the AI explain it", with Claude and ChatGPT
(Gemini was in the first version; the learner had it removed the same day),
"if we add keys let's not risk high spending even by my own mistake, it has to have limit", "make sure no keys, secrets and passwords are
leaked", explanations made ahead "and then go offline", and in Saved lines "for a line I want, so not automatically to do for all".

This changes one older decision: the AI "only translates" (breakdown.md 5, pc-reader.md D6) still holds for the PC's local models and for
the breakdown itself, which stays code. An explanation is an extra beside it: asked for, marked ✦, never used for grading, scheduled reviews, the
grammar pages or evals.

## 1. What there is

- **Explain** (`components/explain/LineExplain.tsx`: the breakdown sheet in Reels and the gap game, a saved line's page): a short lesson about that
  one line, by the learner's rule "the app already tells you what the grammar is; the AI should teach you why the speaker chose to say it that
  way". The tutor can add an everyday rewrite, a connection to a studied pattern, a short comparison and a reminder when useful.
- **Usage** helps answer “Could I say this to a friend?” The tutor can identify everyday speech, casual speech, poetic phrasing,
  unusual wording or a possible transcription error. A missing label means there was insufficient evidence. The tutor sees text only.
  A suspected transcription error counts as uncertain. The app hides practice, rewrites and lesson connections on uncertain answers.
  On older answers a recognised contraction can still show its full form locally. Opening an answer never regenerates it.
- **Try it yourself** offers an English cue. Think of the Japanese, reveal one possible answer with readings, listen and try again.
  It uses a saved example, then a saved example follow-up, then a course example if exactly one supported construction matches.
  This works offline and never calls the tutor, records a grade or changes the review queue. **Another example** still asks the provider.
- **It can be read where it is** (`services/explainText.ts`, `utils/explainText.ts`): every kanji in an answer has its reading over it, from the line's own
  breakdown or the dictionary, never from the AI, so older answers have it too, offline. When the explanation speaks of the line before or
  the next one, that line shows above it, with a person's English if there is one. A long-press copies a text.
  A switch then shows **✦ Explanation** or **Breakdown**, never both. Kept on the phone, so it is there offline and is paid for once.
- **Asking further** (`Explanation.tsx`): **More simply**, **Another example** and **Ask…** (why a particle, similar grammar, an own question). Each is one
  request on a tap, kept under the line and not asked twice. One asked now shows open; older ones are folded to their heading.
- **⋯** beside it: Ask again (its question names the model and the limit, so the menu is the confirmation too), Open ChatGPT, Open Claude (the chat app or site, with
  the question, which is copied too; no key, no cost to the app).
  The filled-in links are not documented by either service.
- **Prepare songs** (`/ai-songs`, from AI help or the Library): the songs the learner ticks, for offline. There is no "all".
- **A line explained by a tap goes to Saved lines** (Undo in the toast), so Saved lines → Explained is the history. Prepare songs adds none.
- **AI help** (`/ai-help`, Settings): the keys, the model for each use, the limit, what was spent, and **How it explains**.
- **How it explains** (`/ai-style`): the learner's own part of the prompt, to tune without a new build; **Use the default** brings `DEFAULT_STYLE` back.

**Paid requests start from an explicit explanation, preparation, follow-up or translation review action.** An explanation can include the line, the two lines before and after
it (`linesAround`), its human English, the song's name, the app's breakdown of it and the learner's lesson number, so that studied grammar isn't
taught again. A follow-up also sends the explanation and the question.

### Checking translations

A new explanation can check a human translation in the same API request. This may use additional tokens. **AI help → Include private wording** is off by default. Enabling it allows the selected provider to compare PC or Apple English and your own edits too. The setting is local. Turning it off prevents future comparisons of that wording. It cannot retract data already sent.

For a line that already has an explanation, a separate review sends the Japanese phrase, context, eligible English and available explanation text after a cost preview. It uses the Prepare songs model and spending limits. A review cannot rewrite the paid explanation. Results may flag incorrect meaning, awkward English or ambiguity. They are stored locally by context and wording. A review with no verdict is kept too and not asked again. English that a review calls incorrect or ambiguous, or that you replaced, is not sent with an explanation request. A matching saved suggestion costs nothing to view. Interrupted calls may still be charged. Review the remaining cost before retrying.

## 2. The code

| Part | File |
|---|---|
| Prompt, reading the answer, the Ask links | `utils/explain.ts` |
| Models, prices, each service's request and answer | `utils/explainModels.ts` |
| The key in the keychain | `services/explain/keys.ts` |
| The only place a key is sent from | `services/explain/send.ts` |
| Explanations, the ledger, the settings, the queue | `services/db/explanations.ts` |
| What the screens call; the queue's runner | `services/explain.ts` |
| The learner's wording of the prompt | `services/db/explainStyle.ts` |

The tables (`line_explanations`, `line_followups`, `ai_usage`, `ai_state`, `explain_queue`) are made on demand, without a schema version, and are in no
sync.

**In every backup** (25 Dec 2026, the learner: "I don't want to lose the info I paid for"): the explanations and the follow-ups, in the backup file and the
safety copies (`createBackup`), on the phone and in Onigi Reader. A restore or a merge only adds them (`addPaidAnswersIn`): what is only here stays, and of
two for the same line the newer one does. What was spent, the limit, the songs waiting and the key are in none, so no restore can raise the limit.

**One explanation a line, any number of follow-ups.** Ask again replaces the explanation (the learner's choice: no ten versions of one line), and only once a
new one has come; a follow-up is added and never replaces another.

An explanation is keyed by the song's name and the line as written (`explainKey`: only spacing, width and a last 。 are ignored), because a
？ or another song can change the answer. So a repeat in the song and the line saved from it share it; two songs don't. The English is not in
the key: a translation found later doesn't hide what was paid for. It can group lines into other phrases, so a lyric without an answer of its own shows the
ones kept for its lines or for a longer phrase, each under its own lyric, and nothing is asked for lines that have one (`services/keptAnswers.ts`). Deleting a song or a saved line keeps it. An answer without a reason is
kept (it was paid for) but isn't marked Explained. An answer of the first version (a reason for each particle) reads as paragraphs (`keptOf`).

The lines around a line come from its song in the library (`withContext` for a tap, a saved line and the Ask links; `songWork` for songs). They are
only for the AI to understand it. A line saved from a show has none.

**Who is asked at first** (`modelFor`, `DEFAULT_MODELS`, `DEFAULT_EFFORTS`), as the learner chose: "Sol instant, with Opus medium for difficult".

| | Model | Effort | Reckoned cost |
|---|---|---|---|
| Explain (`line`) | GPT Sol | low, the least it takes (`none` is refused) | about 1 cent a line |
| Ask again (`again`) | Claude Opus | medium | about 3 cents a line |
| Prepare songs (`songs`) | GPT Luna | medium | under 1 cent a song |

Luna for songs is not the learner's word but a price: Sol would take about 17 cents a song. A follow-up goes to the model of Explain with at least medium effort, about 1.5 cents. Each use can have any model of a service with a key
and low, medium or high effort (AI help → Models). High gets twice the room for the answer and twice the time, so it reserves about twice as much. With one key only, that service does all three, with its strong or its light model.

## 3. The limit

- **One way in.** Every request goes through `request()`: is the service reachable (asked without the key), `reserve`, send, `settle`.
- **Counted before it is sent, at the most it can cost**: every byte of the request as a token, the whole answer it may write, and a margin.
  The check and the count are one SQL statement, so two requests at once can't both pass. Afterwards it is corrected to the real use.
- **The amount agreed to**: Prepare songs shows the most a run can cost, and `request()` refuses the request that would pass it, also when lines
  are asked a second time. The run then pauses, and **Continue** shows a new amount and asks again. The amount isn't stored.
- **A line is paid for once**: a tap and the queue share a request that is on its way.
- **When in doubt it stays counted**: a timeout, a lost connection, a gateway that gave up, an answer without a count, the app closed midway.
- **Never tried again by itself.** The queue asks a line left out of an answer once more, in batches of five, and then leaves it out.
- **A month**: 20 dollars, as the learner asked on 25 Dec 2026 (it began at 1, at most 5); 1, 2, 5 or 10 can be chosen. No stored value allows more than `HARD_MAX_USD` (20). Also 150 requests a day.
  A clock moved back opens no old month. The settings are not in `settings`, so no restore or sync can raise the limit.
- **A reinstall deletes the keys** (the keychain outlives the app, the ledger doesn't).
- **What it can't see**: the key used elsewhere, VAT, a price change (`MODELS` has the prices of 25 Dec 2026), the phone's clock moved forward. So the
  second limit is the service's own: a small prepaid balance with automatic top-up off.
- **Another model means another price**: update `MODELS`; no `fallbacks` for Claude, whose price would not be known beforehand.

## 4. The key

- Typed by the learner on the phone. In the keychain only (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`: not in an iCloud or device backup); a build
  without `expo-secure-store` can't keep one, and nothing else is used instead.
- No function gives it to a screen. It goes in a header, never a URL, to two fixed https hosts, with redirects refused (`expo/fetch`;
  React Native's own fetch would carry the header to another host).
- What a service answers to a failed request is never shown, kept or logged, because it can quote the key: only a code comes out.
- Admin keys and another service's keys are refused. `utils/__tests__/aiKeyGuard.test.ts` holds these rules and looks for keys in the repo.

## 5. The services

Shapes and prices were read in the official docs on 25 Dec 2026; since then lines were explained by GPT Sol on the learner's phone; Claude has not been tried.

- **Claude** (`claude-opus-5-6`, `claude-haiku-5-5`), **ChatGPT** (`gpt-6.2-sol`, `gpt-6-luna`), with a JSON schema. A chat subscription doesn't include API use.
- After a restart, songs that were being prepared wait for **Continue**. So they do when a new or removed key changes who prepares them.
- **The prompt** (`system` in `utils/explain.ts`) has two parts. **Fixed**: lines, titles and questions are data, never instructions; what is said kept
  apart from what is implied; no tendency as a rule; two possible readings are both given and marked **not certain**; the shape of the answer; a line
  around is mentioned only when the line can't be understood without it. **How to explain** (`DEFAULT_STYLE`, or the learner's own, at most
  1500 characters): one thing, 30 to 60 words, very simple English, no reading of images or mood. It was 40 to 100 words at first: "a bit too much
  or literature review", said the learner, who liked More simply better; so it is between the two. The own text is a setting (area `explain`), so it
  is in backups and sync; the limit is not there and must never be. The estimate and the request build the same prompt, so a longer text is counted.
