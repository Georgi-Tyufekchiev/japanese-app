// Spike S4 (Netflix), the probe run in the page's console on a netflix.com/watch/<id> page, 2 November 2026.
// Read-only apart from pausing the video. It prints counts and shapes, never subtitle text or the (signed) track URLs.
// Results: README.md here; the adapter's design: docs/pc-reader.md 4.1.1 and 6.6.

const app = netflix.appContext.state.playerApp;
const vp = app.getAPI().videoPlayer;
// The current session only: the state also holds the next episode's tracks.
const sid = vp.getAllPlayerSessionIds().at(-1);
const player = vp.getVideoPlayerBySessionId(sid);
player.pause();

const listed = new Map(player.getTimedTextTrackList().map((t) => [t.trackId, t]));

/** The session's timedtext objects for the listed tracks, the one with the most URLs per track. */
function timedText() {
  const seen = new WeakSet();
  const hits = new Map();
  (function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 20 || seen.has(o) || o instanceof ArrayBuffer || ArrayBuffer.isView(o)) return;
    seen.add(o);
    if (o.type === 'timedtext' && listed.has(o.trackId)) {
      const before = hits.get(o.trackId);
      if (!before || (o.urls?.length ?? 0) > (before.urls?.length ?? 0)) hits.set(o.trackId, o);
      return;
    }
    for (const key of Object.keys(o)) {
      try {
        walk(o[key], depth + 1);
      } catch {}
    }
  })(app.getState().videoPlayer.cadmiumPlayerRepository.playersById[sid], 0);
  return [...hits.values()];
}

const tracks = timedText();
console.table(
  tracks.map((o) => ({
    lang: o.bcp47 ?? 'off',
    kind: o.rawTrackType,
    profile: o.profile,
    urls: o.urls?.length ?? 0,
    image: o.isImageBased,
    forced: o.forced,
  })),
);

const ja = tracks.find((o) => o.bcp47 === 'ja' && o.urls?.length);
if (ja) {
  const doc = new DOMParser().parseFromString(await (await fetch(ja.urls[0].url)).text(), 'application/xml');
  const root = doc.documentElement;
  const styles = [...doc.getElementsByTagName('style')];
  const rubyText = new Set(styles.filter((s) => s.getAttribute('tts:ruby') === 'text').map((s) => s.getAttribute('xml:id')));
  const ps = [...doc.getElementsByTagName('p')];
  const rows = (p) => {
    const c = p.cloneNode(true);
    c.querySelectorAll('span').forEach((s) => rubyText.has(s.getAttribute('style')) && s.remove());
    c.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
    return c.textContent.split('\n').map((s) => s.trim());
  };
  const all = ps.flatMap(rows);
  console.log({
    tickRate: root.getAttribute('ttp:tickRate'),
    timeBase: root.getAttribute('ttp:timeBase'),
    profile: root.getAttribute('ttp:contentProfiles'),
    lines: ps.length,
    twoRows: ps.filter((p) => p.getElementsByTagName('br').length).length,
    rubyStyles: styles.filter((s) => s.getAttribute('tts:ruby')).map((s) => `${s.getAttribute('xml:id')}=${s.getAttribute('tts:ruby')}`),
    verticalRegions: doc.querySelectorAll('region[*|writingMode]').length,
    speakerPrefix: all.filter((r) => /^（[^）]*）\S/.test(r)).length,
    wholeRowParen: all.filter((r) => /^（[^）]*）$/.test(r)).length,
  });
}

const video = document.querySelector('video');
console.log({ playerMs: player.getCurrentTime(), videoMs: Math.round(video.currentTime * 1000), durationMs: player.getDuration() });
