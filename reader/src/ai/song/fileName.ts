/** The name of a song's phone file: its title, made safe for Windows. */

const MAX_TITLE = 60;
const FORBIDDEN = /[\\/:*?"<>|\p{Cc}]/gu;
const ENDS = /^[. ]+|[. ]+$/g;

export function songFileName(title: string): string {
  const safe = title.replace(/\s+/g, ' ').replace(FORBIDDEN, '').replace(/ {2,}/g, ' ').replace(ENDS, '');
  // Cut by code point, so no emoji or rare kanji is halved; the cut may leave a new end.
  const cut = [...safe].slice(0, MAX_TITLE).join('').replace(ENDS, '');
  return `onigi-english-${cut || 'song'}.json`;
}
