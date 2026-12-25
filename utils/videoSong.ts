import type { SongQuery } from './lrclibPick';

/** What YouTube says about a video (its player response). Onigi Reader reads it from the page, KanjiApp from a pasted link. */
export interface VideoInfo {
  title: string;
  /** The channel's name. */
  author: string;
  lengthSeconds: number;
  /** YouTube's category ("Music"), or ''. */
  category: string;
  /** `MUSIC_VIDEO_TYPE_ATV` (a "Topic" audio track), `…_OMV` (official music video) …, or ''. */
  musicVideoType: string;
}

/** The song a video is, and a second reading of it when the title could be written either way round. */
export interface VideoSong extends SongQuery {
  alternative?: { artist: string; title: string };
}

/** Words in brackets that describe the video, not the song: "(Official Music Video)", 【MV】, "[Lyric Video]". */
const NOISE = /official|music\s*video|\bm\/?v\b|\bpv\b|lyric|audio|visuali[sz]er|full\s*(ver|song|version)|歌詞|公式|フル|ミュージックビデオ|\b[48]k\b|\bhd\b|remaster|リマスター/i;
const BRACKETS = /[(（[【［〔][^()（）[\]【】［］〔〕]*[)）\]】］〕]/g;
const QUOTED = /^(.*?)[「『]([^」』]+)[」』]/;
const SEPARATOR = /\s+[-–—|]\s+|\s*[／/]\s*|\s*[－―]\s*/;

const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The channel as an artist: without "- Topic", "VEVO", "Official" and the like. */
export function artistOfChannel(author: string): string {
  return tidy(author.replace(/\s*-\s*Topic$/i, '').replace(/\s*(VEVO|Official(\s*Channel)?|公式(チャンネル)?|オフィシャル)\s*$/i, ''));
}

/** The title without the brackets that only describe the video; says whether it had any. */
function stripNoise(title: string): { text: string; had: boolean } {
  let had = false;
  const text = title.replace(BRACKETS, (match) => {
    if (NOISE.test(match)) {
      had = true;
      return ' ';
    }
    return match;
  });
  // A trailing " Official Music Video" without brackets.
  const bare = text.replace(/\s+(official\s+(music\s+)?video|official\s+mv|music\s+video|lyric\s+video)\s*$/i, () => {
    had = true;
    return '';
  });
  return { text: tidy(bare), had };
}

/**
 * The song a YouTube video is, or null when it doesn't look like one. Only music is taken (the Music category, a music
 * video type, a Topic channel, or a title written the way songs are named) so an ordinary video never searches for
 * lyrics. The title is read as `Artist「Song」`, `Artist - Song` (either way round, told apart by the channel's name) or
 * just the song, with the channel as the artist.
 */
export function videoToSong(info: VideoInfo): VideoSong | null {
  const durationMs = info.lengthSeconds > 0 ? Math.round(info.lengthSeconds * 1000) : 0;
  const topic = /-\s*Topic$/i.test(info.author);
  const music = topic || info.category.toLowerCase() === 'music' || info.musicVideoType.startsWith('MUSIC_VIDEO_TYPE');
  const channel = artistOfChannel(info.author);
  const { text, had } = stripNoise(info.title);
  if (!text) return null;

  const quoted = QUOTED.exec(text);
  if (quoted && (music || had)) {
    const artist = tidy(quoted[1]) || channel;
    return { artist, title: tidy(quoted[2]), durationMs };
  }
  const parts = text.split(SEPARATOR).map(tidy).filter(Boolean);
  const isChannel = (name: string) => !!channel && (fold(channel).includes(fold(name)) || fold(name).includes(fold(channel)));
  if (parts.length === 2 && !topic && (music || had || isChannel(parts[0]) || isChannel(parts[1]))) {
    const [a, b] = parts;
    if (isChannel(b) && !isChannel(a)) return { artist: b, title: a, durationMs };
    return { artist: a, title: b, durationMs, alternative: { artist: b, title: a } };
  }
  if (!music && !had) return null;
  return { artist: channel, title: text, durationMs };
}

/** The readings to look up, the likelier one first. */
export function songReadings(song: VideoSong): SongQuery[] {
  const { artist, title, durationMs, alternative } = song;
  return [{ artist, title, durationMs }, ...(alternative ? [{ ...alternative, durationMs }] : [])];
}
