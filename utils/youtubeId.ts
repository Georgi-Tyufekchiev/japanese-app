/** A YouTube video id: 11 characters of letters, digits, `_` and `-`. */
export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isYouTubeId(value: unknown): value is string {
  return typeof value === 'string' && YOUTUBE_ID_RE.test(value);
}

const URL_RE =
  /^(?:https?:\/\/)?((?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be|youtube-nocookie\.com))(\/[^?#]*)?(?:\?([^#]*))?/i;

/** The YouTube link in what the learner typed or pasted (the share sheet may put words around it), or null. */
export function youTubeLinkIn(text: string): string | null {
  return /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)(?:\/[^\s<>"]*)?/i.exec(text)?.[0] ?? null;
}

/**
 * The video id in a pasted YouTube link (watch, youtu.be, shorts, live, embed, music.youtube, nocookie) or a bare
 * 11-character id. Anything else is null. Ported from `prototypes/songs/player.js`.
 */
export function parseYouTubeId(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  if (!s) return null;
  if (YOUTUBE_ID_RE.test(s)) return s;
  const m = URL_RE.exec(s);
  if (!m) return null;
  const host = m[1].toLowerCase();
  const path = m[2] ?? '';
  const query = m[3] ?? '';
  let id: string | undefined;
  if (/(^|\.)youtu\.be$/.test(host)) {
    id = path.split('/')[1];
  } else {
    const pm = /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(path);
    if (pm) {
      id = pm[1];
    } else if (/^\/watch\/?$/.test(path)) {
      for (const part of query.split('&')) {
        if (part.startsWith('v=')) {
          id = part.slice(2);
          break;
        }
      }
    }
  }
  return id && YOUTUBE_ID_RE.test(id) ? id : null;
}
