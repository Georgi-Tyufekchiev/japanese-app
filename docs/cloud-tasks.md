# Cloud tasks (handed over 21 Dec 2026)

Briefs for cloud sessions, from the learner's screenshots of 2.28.2/2.29.0. Start a session at claude.ai/code on this
repo and say "Do task 1 in docs/cloud-tasks.md" (or task 2). Each works on its own branch and opens a PR (CLAUDE.md,
"Cloud sessions"). The two tasks stay out of each other's files. Delete this file once both PRs are merged.

Rules for both, besides CLAUDE.md: lyrics and translations are never committed, bundled or put in tests (invented lines
only); fetched on request, cached on the device, never in backups. Only human translations (LyricsTranslate, Color Coded
Lyrics, pasted). Space LyricsTranslate requests >= 3 s, user agent "KanjiApp", obey robots.txt (its search pages are
disallowed), never fake a browser or get around blocks, send no personal data. Commit messages end with
`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; PR descriptions end with
`🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Task 1: song translations

Branch `songs/translations-fix`. Read docs/songs.md section 14 first. Stay in: utils/lyricTranslation.ts,
services/lyricSources.ts, services/lyricstranslate.ts, services/ccl.ts, services/songTranslation.ts,
services/songBatch.ts, services/db/songTranslations.ts, the translation sheet (TranslationPanel). Touch Reels or gap
game files only for a minimal call site, and say so in the PR. Your environment may not reach the sites: then work
from the code and say so.

1. **Missing translations.** Some songs show no English line though translations exist online, e.g. TWICE "Peach
   Soda" (DIVE). The starter list is assets/songs-starter.json (5 albums, 50 songs). Find why the search misses them:
   title normalisation (punctuation, case, full-width, "(Japanese ver.)", katakana vs English titles, feat.), the LT
   artist page (pagination, artist aliases), the translation language on LT, CCL (WordPress REST, TWICE category 40214:
   Japanese releases may sit in another category or tag, or need the REST `search` param and pagination). If the sites
   are reachable, report how many of the 50 get a translation before and after (numbers only).
2. **Paste a link.** In the translation sheet: paste a LyricsTranslate or Color Coded Lyrics page URL for the song;
   one fetch; the same parsing as the automatic path; the host checked.
3. **Misaligned lines.** A translation lands on the wrong lyric line. In Doughnut, a line meaning roughly "I think
   there's a hole in the shape of you" is followed by a shorter line ("the hole is open"), and the second line showed
   the fragment "in the shape of you", which belongs to the first. LRCLIB splits and merges lines differently from the
   translation source. Align with the source page's own original-language lines (LT pages carry them with matching
   `ll-<stanza>-<line>` ids; CCL has a Japanese column) against the LRC lines by normalised text, handling 1:1, 1:2 and
   2:1. A line shows only a translation that belongs to it; one source line over two LRC lines shows once (choose and
   document); when unsure, nothing. If re-aligning needs the source's original lines stored, add them to the
   device-local table (created on demand, not in backups), and make stored translations re-align or re-fetch.
4. Unit tests (invented lines) for alignment, title normalisation and link parsing.

## Task 2: Reels learning fixes and a UI pass

Branch `songs/reels-learning-ui`, one PR, one commit per item, in order. Read docs/songs.md sections 11-13,
docs/ui-standard-phone.md (finish with its checklist) and docs/breakdown.md. Don't edit task 1's files; leave the
translation sheet out of the UI pass.

1. **"Which word did you hear?" is out of sync.** In TWICE "Hare Hare" the quiz clip misses the blanked line
   entirely. Find the root cause: clipSpan/lineSpan in utils/reelsFeed.ts (lead-in 300 ms), the clip's end, the video
   offset (effectiveOffsetMs: an automatic offset from the video-vs-lyrics length difference can be wrong for music
   videos with intros), the LRC times. The quiz clip must hold the whole line with sensible padding (~0.6 s before,
   ~0.8 s after); make a wrong automatic offset less likely (prefer a stored one, a safer auto rule, perhaps the Timing
   nudge on quiz cards). Tests on the maths.
1b. **The gap game has the same sync problem**, and sometimes after a round the next gap's video doesn't play at all
   until "Replay line" is pressed, and then it plays out of sync. Share the fix from item 1 (clip spans, offset) with the
   gap game (utils/gapGame.ts, utils/gapRound.ts, components/songs/gaps/*), and find why the next gap's play command is
   lost: the held/deferred play added in 0b3a7ae (play deferred while the screen is held), a finished word card or
   reveal timer, the player state after a seek, a 'cued'/buffering state never followed by play. Reducer and screen
   tests that reproduce it.
2. **YouTube's centre button shows**: a big ▶ after a clip ends (Reels keeps the last frame on 'ended': posterGone in
   utils/reelsPlay.ts, whose test says the last frame stays) and sometimes "II" while playing. YouTube's UI can't be
   styled cross-origin: cover the video with our poster and dim whenever it isn't playing (update that test and its
   reason); find why "II" shows while playing (player variables in utils/youtubeBridge.ts). The word bubble is
   translucent and the icon shows through it: make it opaque enough.
3. **Known words with unseen grammar.** In 好きなんだ / 好きなのよ, tapping 好きな says "Known" and the line says "All
   words known", but the endings (なんだ, のよ, な, て + よ…) are grammar the learner hasn't met. 笑って is glossed only
   "to laugh". Show the dictionary form and the form ("笑う · て-form"), the ending as its own part with a short meaning;
   a word whose ending is grammar not yet reached doesn't count as fully known ("All words known · 1 new ending").
   Use the app's existing deinflection, breakdown and grammar progress (docs/breakdown.md; utils/), no parallel system;
   grammar text follows CLAUDE.md (backed by the learner's sources, else the form's name only). If song pieces need new
   fields, bump the song lines' version so old songs rebuild (services/db/songImport.ts).
4. **Choose where to save.** The bubble's Save and Save all put the word into My words and the song's list
   (saveSongWord). Keep one-tap Save to a remembered destination, plus a small control beside it opening a list picker
   (My words only; the song's list; any list; a new list), remembered on the device. Undo takes back exactly what was
   added. Tests for the service part.
5. **UI pass over the Songs area** ("the UI is poor quality in general"): Reels cards, rail, gear menu, word bubble,
   quiz cards, Words and Timing sheets, the gap game, the Songs tab (Reels home, Library, Add), Today's "Of the day"
   card. Seen in screenshots: the gloss row under lyric words is noisy (particles glossed "'s / of / one", "to / at /
   in": gloss content words only, or on tap); solid vs dotted underlines mean something nobody explains (one clear
   system, explained behind `?`); rail labels crowd the edge over bright video; text loses contrast over bright frames;
   type sizes and weights vary without hierarchy; the song caption and status collide with lines. Apply
   docs/ui-standard-phone.md and these rules (from the learner's ui-ux-pro-max skill): one icon family and stroke, no
   emoji as icons; touch targets >= 44 pt, hit areas never overlapping; pressed feedback in 80-150 ms without layout
   shift; text contrast >= 4.5:1 measured over the real video with its scrim (3:1 only for large text and non-text); a
   4/8 pt rhythm with clear tiers (16/24/32); safe areas respected; one primary gesture per region; clear disabled
   states; colour never the only cue; Reduce Motion and Dynamic Type without breakage; icon controls named for
   VoiceOver. Prefer a small set of shared Songs styles over one-off tweaks. The Songs area may be livelier than the
   rest ("FUN"), but clean.
