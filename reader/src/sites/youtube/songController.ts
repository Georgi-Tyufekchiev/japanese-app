import { YOUTUBE } from '../registry';
import { createSongSession, type SongDeps, type SongTrack } from '../shared/songSession';
import { artistOfChannel, songReadings, videoToSong, type VideoInfo, type VideoSong } from './song';

export type YouTubeSongDeps = SongDeps;

/** How long to wait for the video's caption tracks before deciding it has none of its own: the page side keeps trying for 15 s while the player starts (a refresh can be slow). */
export const TRACKS_WAIT_MS = 16_000;

/**
 * Finds the lyrics of the music video that is open (docs/pc-reader.md 4.6, S4). The video's own Japanese captions come
 * first (the overlay shows those as subtitles; nothing here), then LRCLIB by the song the title and channel name, then
 * what the learner gave: a search they corrected or a `.lrc` file, both remembered for this video. Pure: the content
 * script feeds it the page's messages, so every decision is tested.
 */
export function createYouTubeSongController(deps: YouTubeSongDeps) {
  const session = createSongSession(deps);
  let videoId: string | null = null;
  let info: VideoInfo | null = null;
  let tracksKnown = false;
  let manualCaptions = false;
  let started = false;
  let timer: unknown = null;

  const stopTimer = () => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
  };

  async function begin(id: string, video: VideoInfo): Promise<void> {
    const durationMs = video.lengthSeconds > 0 ? Math.round(video.lengthSeconds * 1000) : 0;
    const of: SongTrack = { key: `${YOUTUBE.id}:${id}`, durationMs };
    const mem = await session.open(of, true);
    if (videoId !== id) return;
    const song = videoToSong(video);
    // An ordinary video: nothing, unless the learner has already given it lyrics.
    if (!song && !mem.fix && !mem.lrc) return;
    const guess = mem.fix ?? { artist: song?.artist ?? artistOfChannel(video.author), title: song?.title ?? video.title };
    session.offer(of, guess);
    if (session.useKeptFile(of, mem, guess)) return;
    // The video's own captions are the lyrics; a corrected search is the learner's decision to use LRCLIB instead.
    if (manualCaptions && !mem.fix) return deps.setStatus({ kind: 'captions' });
    deps.setStatus({ kind: 'waiting' });
    const query: VideoSong = mem.fix ? { ...mem.fix, durationMs } : (song as VideoSong);
    await session.find(of, songReadings(query), mem.offsetMs ?? 0, { kind: 'none' });
  }

  function maybeStart(): void {
    if (started || !videoId || !info || !tracksKnown) return;
    started = true;
    stopTimer();
    void begin(videoId, info);
  }

  return {
    /** A different video opened (or none): everything from the one before goes. */
    onVideo(next: string | null): void {
      if (next === videoId) return;
      stopTimer();
      videoId = next;
      info = null;
      tracksKnown = false;
      manualCaptions = false;
      started = false;
      void session.open(null);
      deps.setStatus({ kind: 'idle' });
      if (!next) return;
      // No caption tracks reported in time: the video has none of its own.
      timer = deps.setTimeout(() => {
        tracksKnown = true;
        maybeStart();
      }, TRACKS_WAIT_MS);
    },

    /** The page side's report of what the video is. */
    onInfo(id: string, video: VideoInfo): void {
      if (id !== videoId) return;
      info = video;
      maybeStart();
    },

    /** The caption tracks: whether the video has Japanese ones made by people. */
    onTracks(id: string, hasManualJapanese: boolean): void {
      if (id !== videoId) return;
      tracksKnown = true;
      manualCaptions = hasManualJapanese;
      maybeStart();
    },

    dispose: stopTimer,
  };
}
