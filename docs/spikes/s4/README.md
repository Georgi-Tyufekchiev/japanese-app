# Spike S4: Netflix (2 November 2026)

Run in the learner's Chrome, signed in, with `probe.js` (and the same steps by hand) on two titles: a film
(Spirited Away, 60023642) and an anime series (My Happy Marriage, show 81564905, which opened episode 13 as
81651201). Counts and shapes only; no subtitle text is kept here. The decisions are in docs/pc-reader.md 4.1.1.

## Tracks

| | Film | Series |
|---|---|---|
| Japanese track | `ja`, CLOSEDCAPTIONS, `imsc1.1`, text | the same |
| Image-based Japanese | no | no |
| Tracks listed | 35 | 35 |
| Tracks with URLs before any choice | en, de, ru, tr, uk, ja | en, en-CC, de, tr, uk, ja-CC |
| Other timedtext objects in the session | – | 29 (the next episode's, not in the track list) |
| English | SUBTITLES | SUBTITLES, CC, and a **forced** SUBTITLES track (4 lines) |

- The URLs (3 per track, one CDN host, signed) sit in
  `playerApp.getState().videoPlayer.cadmiumPlayerRepository.playersById[sessionId]`, on objects with
  `type === 'timedtext'`, matched to `getTimedTextTrackList()` by `trackId`.
- They are there for the profile's languages without choosing the track. A track without URLs (French here) got
  them 0.9 s after `setTimedTextTrack(track)` (a promise); setting the previous track back restored it.
- `fetch` of a URL from the page (netflix.com origin): 200, `text/xml`, 232 ms for the film's 263 KB.

## The IMSC file

| | Film | Series |
|---|---|---|
| `ttp:tickRate` / `timeBase` | 10000000 / media | 10000000 / media |
| `<p>` (cues) | 1466 | 359 |
| `<p>` with `<br>` (two rows) | 394 | not counted |
| Ruby containers | 728 | not counted (6 ruby styles) |
| Vertical (`tbrl`) regions | 0 | 2 regions, 8 cues |
| Rows starting with a speaker label （…）text | 185 | 14 distinct labels |
| Rows that are only （…） | 204 | 16 distinct: 10 cues with a name over speech on row 2; sounds (7 end in 音, 2 in 息) |
| Ruby inside a （…） | not counted | 9 (names) |

- Times: `begin="227310416t"` (ticks). The last cue ends at 7470.8 s of a 7516.2 s film: media time, no offset.
- Ruby: `<span style=container><span style=base>漢字</span><span style=text>かんじ</span></span>`; the style ids
  differ within one file (1/2/3, 6/7/8, 12/13/14), so `tts:ruby` is read from the `<style>` definitions.
  `rubyPosition` before and after are both kana readings (after = under the second row).
- Other styles: `fontStyle=oblique`, `shear=16.667%` (italic, a voice off screen), `textAlign=center`.

## The player

- `getCurrentTime()` / `getDuration()` in ms; equal to `<video>.currentTime` when paused, about 140 ms behind it
  while playing (read the `<video>` in the frame loop).
- `seek(60000)` landed on 60 001 ms; `play()`, `pause()`, `isPaused()` work. Not tried: writing
  `currentTime` (error M7375, reported by others).
- `getMovieId()` is the episode id; `getVideoMetadataByVideoId(id).getCurrentVideo()` gives `getTitle()`,
  `isEpisodic()`, `getSeason()._season.seq`, `getEpisodeNumber()`, `getEpisodeTitle()`.
- The URL is `/watch/<episode id>?trackId=…`; the show id redirects to an episode.
- Netflix's caption layer: `.player-timedtext`.

## Not seen

- An image-based Japanese track (`isImageBased`): neither title had one.
