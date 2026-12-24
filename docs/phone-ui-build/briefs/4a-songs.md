# 4A. Songs tab, library, adding music (plan section 4.4)
Own: app/(tabs)/songs/{index,add}.tsx, components/songs/*.tsx (top level only, not reels/ or gaps/ EXCEPT gaps/GapStart.tsx), components/songs/songsTabState.ts, tests songsScreen, songsTab, songsAddScreen.
Targets: preview.png Songs.
Tabs Reels · Gap game · Library with SegmentedControl (last part kept). REELS: "Up next" amber caption, cover 96, title (title style), artist; ONE primary "Play reels"; order control (album / easier first) and Reels settings beside their heading; then "Albums" with "Add albums" text action; album rows: cover 55 (Radius.sm), name, "Artist · year · N songs" wrapping freely (N = songs the learner has in that mode), chevron.
GAP GAME: one selected-song row (cover, title, artist, gaps), Play once, settings icon next to the heading, album picker below; the title is not repeated in a footer. If Play would scroll away keep it reachable (one bar at most above the tab bar).
LIBRARY: search, songs/albums, Add a song. Empty library: a short line, Add albums and Add a song.
The tab now follows the app theme like every root page (it was always-dark via `R`): use theme colours so all six tabs match. add/import/link/translation/album sheets: explicit searching/found/none/error states, real artist, album, version before adding, duplicates, unavailable media, timing, provenance of translations (human only, source named), busy buttons disabled.
Real cover art or the existing AlbumCover fallback; never invent art for real albums. Data, starter json, networking and playback logic unchanged.
Focused: 'songsScreen|songsTab|songsAddScreen|songGroups|songList|songStarter|song'.
