# AI explanations (phone, 25 Dec 2026)

The learner: "in a breakdown I don't really understand what this particle is there, can the AI explain it", with Claude, ChatGPT and Gemini,
"if we add keys let's not risk high spending even by my own mistake, it has to have limit", "make sure no keys, secrets and passwords are
leaked", explanations made ahead "and then go offline", and in Saved lines "for a line I want, so not automatically to do for all".

This changes one older decision: the AI "only translates" (breakdown.md 5, pc-reader.md D6) still holds for the PC's local models and for
the breakdown itself, which stays code. An explanation is an extra beside it: asked for, marked ✦, never used for grading, drills, the
grammar pages or evals.

## 1. What there is

- **Explain**, under a line's breakdown in Reels and on a saved line's page (`components/explain/ExplainSection.tsx`): why each particle and
  ending is there, for that one line. Kept on the phone, so it is there offline and is paid for once.
- **Ask** ChatGPT, Claude or Gemini: opens the chat app or site with the question and copies it too. No key, no cost to the app.
  Gemini's page can't be filled in, so there the question is pasted. The filled-in links are not documented by either service.
- **Prepare songs** (`/ai-songs`, from AI help or the Library): the songs the learner ticks, for offline. There is no "all".
- **Save line** in the breakdown keeps the line on its own in Saved lines, where its explanation shows too.
- **AI help** (`/ai-help`, Settings): the service, the key, the model, the limit, what was spent.

**Nothing is sent without a tap on Explain or a song ticked in Prepare songs.** Sent: the line, the two lines before and after
it (`linesAround`), its human English, the song's name.

## 2. The code

| Part | File |
|---|---|
| Prompt, reading the answer, the Ask links | `utils/explain.ts` |
| Models, prices, each service's request and answer | `utils/explainModels.ts` |
| The key in the keychain | `services/explain/keys.ts` |
| The only place a key is sent from | `services/explain/send.ts` |
| Explanations, the ledger, the settings, the queue | `services/db/explanations.ts` |
| What the screens call; the queue's runner | `services/explain.ts` |

The tables (`line_explanations`, `ai_usage`, `ai_state`, `explain_queue`) are made on demand and device-local: no schema version, never in a
backup, a restore or a sync. An explanation is keyed by the song's name and the line as written (`explainKey`: only spacing, width and a last 。 are ignored), because a
？ or another song can change the answer. So a repeat in the song and the line saved from it share it; two songs don't. The English is not in
the key: a translation found later doesn't hide what was paid for. Deleting a song or a saved line keeps it. An answer without a reason is
kept (it was paid for) but isn't marked Explained.

The lines around a line come from its song in the library (`withContext` for a tap, a saved line and the Ask links; `songWork` for songs). They are
only for the AI to understand it: a point must be in the line itself. A line saved from a show has none.

**Defaults** (25 Dec 2026, by price and the services' own advice; no answer has been compared yet):

| | Model | Effort | Reckoned cost |
|---|---|---|---|
| One line, on a tap (`model`) | the strong one: Claude Opus, GPT Sol, Gemini Hydrogen | medium | 1 to 2 cents |
| Prepare songs (`songModel`) | the light one: Claude Haiku, GPT Luna, Flash-Lite | medium | under 1 cent a song, about 2 for Flash-Lite |

Songs are many lines: with the strong model about 5 would use up a 1 dollar limit. A line prepared by the light model can be asked again, and
then the strong one answers. The service is the one whose key was saved first. Both models can be changed in the service's sheet.

## 3. The limit

- **One way in.** Every request goes through `ask()`: is the service reachable (asked without the key), `reserve`, send, `settle`.
- **Counted before it is sent, at the most it can cost**: every byte of the request as a token, the whole answer it may write, and a margin.
  The check and the count are one SQL statement, so two requests at once can't both pass. Afterwards it is corrected to the real use.
- **The amount agreed to**: Prepare songs shows the most a run can cost, and `ask()` refuses the request that would pass it, also when lines
  are asked a second time. The run then pauses, and **Continue** shows a new amount and asks again. The amount isn't stored.
- **A line is paid for once**: a tap and the queue share a request that is on its way.
- **When in doubt it stays counted**: a timeout, a lost connection, a gateway that gave up, an answer without a count, the app closed midway.
- **Never tried again by itself.** The queue asks a line left out of an answer once more, in batches of five, and then leaves it out.
- **A month**: 1 dollar at first; 0.50, 1, 2 or 5. No stored value allows more than `HARD_MAX_USD` (5). Also 150 paid requests a day.
  A clock moved back opens no old month. The settings are not in `settings`, so no restore or sync can raise the limit.
- **A reinstall deletes the keys** (the keychain outlives the app, the ledger doesn't).
- **What it can't see**: the key used elsewhere, VAT, a price change (`MODELS` has the prices of 25 Dec 2026), the phone's clock moved forward,
  and "No billing" switched on for a Gemini project that has billing (then only 20 or 50 requests a day hold; a new or removed Gemini key
  switches it off again). So the second limit is the
  service's own: a small prepaid balance with automatic top-up off.
- **Another model means another price**: update `MODELS`; no `fallbacks` for Claude, whose price would not be known beforehand.

## 4. The key

- Typed by the learner on the phone. In the keychain only (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`: not in an iCloud or device backup); a build
  without `expo-secure-store` can't keep one, and nothing else is used instead.
- No function gives it to a screen. It goes in a header, never a URL, to three fixed https hosts, with redirects refused (`expo/fetch`;
  React Native's own fetch would carry the header to another host).
- What a service answers to a failed request is never shown, kept or logged, because it can quote the key: only a code comes out.
- Admin keys and another service's keys are refused. `utils/__tests__/aiKeyGuard.test.ts` holds these rules and looks for keys in the repo.

## 5. The services

Shapes and prices were read in the official docs on 25 Dec 2026; nothing has been sent to a real one yet.

- **Claude** (`claude-opus-5-6`, `claude-haiku-5-5`), **ChatGPT** (`gpt-6.2-sol`, `gpt-6-luna`), **Gemini** (`gemini-4-hydrogen`,
  `gemini-3.5-flash-lite`), each at medium effort with a JSON schema. A chat subscription doesn't include API use.
- **Gemini and the EEA** (the learner is in Bulgaria): Google's terms allow only the paid service for apps offered to people there, and say the
  API is not for consumer use. So its requests count money unless "No billing" is switched on, and it isn't the suggested service.
- Free Gemini goes on by itself on a later day with songs already ticked; a paid service waits for **Continue** after a restart.
- **Explain · Claude**: the button names the service that is asked, apart from the Ask links under "Ask in another app".
