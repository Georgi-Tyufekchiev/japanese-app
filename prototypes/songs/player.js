/* SongPlayer: YouTube IFrame wrapper + per-song link/offset storage for the song prototypes.
   Pure helpers work in Node (module.exports); DOM parts only run in a browser. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SongPlayer = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var VIDEO_KEY = 'songsproto.v1.video.';
  var OFFSET_KEY = 'songsproto.v1.offset.';
  var ID_RE = /^[A-Za-z0-9_-]{11}$/;

  var storageOverride = null;
  function useStorage(obj) {
    storageOverride = obj || null;
  }
  function store() {
    if (storageOverride) return storageOverride;
    try {
      return root.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  // ---- ids and storage ----------------------------------------------------

  function parseId(input) {
    if (typeof input !== 'string') return null;
    var s = input.trim();
    if (!s) return null;
    if (ID_RE.test(s)) return s;
    var m = s.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be|youtube-nocookie\.com))(\/[^?#]*)?(?:\?([^#]*))?/i);
    if (!m) return null;
    var host = m[1].toLowerCase();
    var path = m[2] || '';
    var query = m[3] || '';
    var id = null;
    if (/(^|\.)youtu\.be$/.test(host)) {
      id = path.split('/')[1];
    } else {
      var pm = path.match(/^\/(?:embed|shorts|live|v)\/([^/]+)/);
      if (pm) {
        id = pm[1];
      } else if (/^\/watch\/?$/.test(path)) {
        var parts = query.split('&');
        for (var i = 0; i < parts.length; i++) {
          if (parts[i].indexOf('v=') === 0) {
            id = parts[i].slice(2);
            break;
          }
        }
      }
    }
    return id && ID_RE.test(id) ? id : null;
  }

  function videoFor(slug) {
    var st = store();
    if (!st) return null;
    var v = st.getItem(VIDEO_KEY + slug);
    return v && ID_RE.test(v) ? v : null;
  }
  function setVideoFor(slug, id) {
    var st = store();
    if (!st) return;
    if (id == null || id === '') st.removeItem(VIDEO_KEY + slug);
    else st.setItem(VIDEO_KEY + slug, String(id));
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }
  function offset(slug) {
    var st = store();
    if (!st) return 0;
    var n = parseFloat(st.getItem(OFFSET_KEY + slug));
    return isFinite(n) ? round1(n) : 0;
  }
  function setOffset(slug, sec) {
    var st = store();
    var n = Number(sec);
    if (!isFinite(n)) n = 0;
    n = round1(n);
    if (st) st.setItem(OFFSET_KEY + slug, String(n));
    return n;
  }

  // ---- time maths ---------------------------------------------------------

  function lyricTime(videoSec, off) {
    return videoSec - (off || 0);
  }
  function videoTime(lyricSec, off) {
    return lyricSec + (off || 0);
  }

  function hasTime(line) {
    return !!line && line.t != null && isFinite(line.t);
  }

  function lineAt(song, lyricSec) {
    var lines = (song && song.lines) || [];
    var found = -1;
    for (var i = 0; i < lines.length; i++) {
      if (hasTime(lines[i]) && lines[i].t <= lyricSec) found = i;
    }
    return found;
  }

  function lineSpan(song, i) {
    var lines = (song && song.lines) || [];
    var line = lines[i];
    if (!hasTime(line)) return null;
    var start = line.t;
    var end = start + 6;
    for (var j = i + 1; j < lines.length; j++) {
      if (hasTime(lines[j]) && lines[j].t > start) {
        end = lines[j].t;
        break;
      }
    }
    return { start: start, end: end };
  }

  function clipSpan(song, i, opts) {
    var o = opts || {};
    var min = o.min != null ? o.min : 4;
    var max = o.max != null ? o.max : 8;
    var lead = o.lead != null ? o.lead : 0.3;
    var span = lineSpan(song, i);
    if (!span) return null;
    var start = Math.max(0, span.start - lead);
    var end = Math.min(Math.max(span.end, start + min), start + max);
    return { start: start, end: end };
  }

  // ---- environment --------------------------------------------------------

  function available() {
    var loc = root.location;
    return !!loc && (loc.protocol === 'http:' || loc.protocol === 'https:');
  }

  // ---- DOM helpers --------------------------------------------------------

  var styled = false;
  function injectStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    var css =
      '.sp-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0;color:var(--ink,#2b2623)}' +
      '.sp-label{font-size:14px;color:var(--ink,#2b2623)}' +
      '.sp-input{flex:1 1 220px;min-height:44px;padding:0 12px;font:inherit;color:var(--ink,#2b2623);' +
      'background:var(--paper,#faf6ee);border:1px solid var(--line,#d9d0c1);border-radius:6px}' +
      '.sp-btn{min-height:44px;padding:0 16px;font:inherit;cursor:pointer;color:var(--ink,#2b2623);' +
      'background:var(--paper,#faf6ee);border:1px solid var(--line,#d9d0c1);border-radius:6px}' +
      '.sp-btn:hover{border-color:var(--indigo,#3b4a7a)}' +
      '.sp-btn:focus-visible,.sp-input:focus-visible{outline:2px solid var(--indigo,#3b4a7a);outline-offset:2px}' +
      '.sp-btn-main{color:var(--paper,#faf6ee);background:var(--indigo,#3b4a7a);border-color:var(--indigo,#3b4a7a)}' +
      '.sp-note{font-size:14px;color:var(--ink,#2b2623);opacity:.8;margin:8px 0}' +
      '.sp-saved{font-size:14px;color:var(--indigo,#3b4a7a)}' +
      '.sp-offset{font-size:14px;min-width:96px;color:var(--ink,#2b2623)}';
    var el = document.createElement('style');
    el.setAttribute('data-sp', '1');
    el.textContent = css;
    document.head.appendChild(el);
  }

  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function formatOffset(n) {
    return 'Offset ' + n.toFixed(1) + ' s';
  }

  function linkField(slug, onChange) {
    injectStyle();
    var wrap = h('div', 'sp-row');
    var label = h('label', 'sp-label', 'Video');
    var input = h('input', 'sp-input');
    input.type = 'text';
    input.placeholder = 'YouTube link';
    input.setAttribute('aria-label', 'Video');
    var save = h('button', 'sp-btn', 'Save');
    save.type = 'button';
    var saved = h('span', 'sp-saved');
    function show() {
      var id = videoFor(slug);
      saved.textContent = id ? 'Saved ' + id : 'No video saved';
      input.value = '';
    }
    save.addEventListener('click', function () {
      var raw = input.value.trim();
      if (!raw) {
        setVideoFor(slug, null);
        show();
        if (onChange) onChange(null);
        return;
      }
      var id = parseId(raw);
      if (!id) {
        saved.textContent = 'Not a YouTube link';
        return;
      }
      setVideoFor(slug, id);
      show();
      if (onChange) onChange(id);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') save.click();
    });
    wrap.appendChild(label);
    wrap.appendChild(input);
    wrap.appendChild(save);
    wrap.appendChild(saved);
    show();
    return wrap;
  }

  function offsetControls(slug, getPlayer, getSong, getLineIndex) {
    injectStyle();
    var wrap = h('div', 'sp-row');
    var minus = h('button', 'sp-btn', '\u22120.5 s');
    var plus = h('button', 'sp-btn', '+0.5 s');
    var now = h('button', 'sp-btn', 'This line is now');
    minus.type = plus.type = now.type = 'button';
    var shown = h('span', 'sp-offset');
    function refresh() {
      shown.textContent = formatOffset(offset(slug));
    }
    minus.addEventListener('click', function () {
      setOffset(slug, offset(slug) - 0.5);
      refresh();
    });
    plus.addEventListener('click', function () {
      setOffset(slug, offset(slug) + 0.5);
      refresh();
    });
    now.addEventListener('click', function () {
      var p = getPlayer && getPlayer();
      var song = getSong && getSong();
      var i = getLineIndex ? getLineIndex() : -1;
      var line = song && song.lines && song.lines[i];
      if (!p || !hasTime(line)) return;
      setOffset(slug, p.time() - line.t);
      refresh();
    });
    wrap.appendChild(minus);
    wrap.appendChild(plus);
    wrap.appendChild(now);
    wrap.appendChild(shown);
    refresh();
    return wrap;
  }

  function notServedNote() {
    injectStyle();
    return h('p', 'sp-note', 'Run npm run proto:songs-serve to hear the songs');
  }

  // ---- YouTube IFrame player ---------------------------------------------

  var apiPromise = null;
  function loadApi() {
    if (apiPromise) return apiPromise;
    apiPromise = new Promise(function (resolve, reject) {
      if (root.YT && root.YT.Player) return resolve(root.YT);
      var prev = root.onYouTubeIframeAPIReady;
      root.onYouTubeIframeAPIReady = function () {
        if (typeof prev === 'function') prev();
        resolve(root.YT);
      };
      var s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = function () {
        apiPromise = null;
        reject(new Error('YouTube API failed to load'));
      };
      document.head.appendChild(s);
    });
    return apiPromise;
  }

  var TICK_MS = 100;

  function mount(el, videoId, cbs) {
    var callbacks = cbs || {};
    return loadApi().then(function (YT) {
      return new Promise(function (resolve) {
        var yt = null;
        var ready = false;
        var state = -1;
        var listeners = [];
        var timer = null;
        var clipDone = null;

        function time() {
          if (!ready || !yt || typeof yt.getCurrentTime !== 'function') return 0;
          var t = yt.getCurrentTime();
          return isFinite(t) ? t : 0;
        }
        function isPlaying() {
          return state === 1;
        }
        function tick() {
          if (!isPlaying()) return;
          var t = time();
          for (var i = 0; i < listeners.length; i++) listeners[i](t);
        }
        function ensureTimer() {
          if (!timer) timer = setInterval(tick, TICK_MS);
        }

        var player = {
          play: function () {
            if (ready) yt.playVideo();
          },
          pause: function () {
            if (ready) yt.pauseVideo();
          },
          seek: function (sec) {
            if (ready) yt.seekTo(Math.max(0, sec), true);
          },
          time: time,
          isPlaying: isPlaying,
          setVolume: function (v) {
            var n = Math.max(0, Math.min(100, Number(v) || 0));
            if (ready && yt && typeof yt.setVolume === 'function') yt.setVolume(n);
            return n;
          },
          duration: function () {
            if (!ready || !yt || typeof yt.getDuration !== 'function') return 0;
            var d = yt.getDuration();
            return typeof d === 'number' && isFinite(d) ? d : 0;
          },
          volume: function () {
            if (!ready || !yt || typeof yt.getVolume !== 'function') return null;
            var v = yt.getVolume();
            return typeof v === 'number' && isFinite(v) ? v : null;
          },
          playClip: function (startSec, endSec) {
            if (clipDone) clipDone();
            return new Promise(function (res) {
              var started = false;
              var lastT = startSec;
              var waited = 0;
              var clipTimer = null;
              function finish() {
                if (clipTimer) clearInterval(clipTimer);
                clipTimer = null;
                clipDone = null;
                res();
              }
              clipDone = finish;
              player.seek(startSec);
              player.play();
              clipTimer = setInterval(function () {
                var t = time();
                if (!started) {
                  waited += TICK_MS;
                  if (isPlaying() && Math.abs(t - startSec) < 1.5) {
                    started = true;
                    lastT = t;
                  } else if (waited > 4000) {
                    finish();
                  }
                  return;
                }
                if (!isPlaying()) return finish(); // user paused
                if (t >= endSec) {
                  player.pause();
                  return finish();
                }
                if (Math.abs(t - lastT) > 1.5) return finish(); // user seeked
                lastT = t;
              }, TICK_MS);
            });
          },
          onTime: function (cb) {
            listeners.push(cb);
            ensureTimer();
            return function () {
              var k = listeners.indexOf(cb);
              if (k >= 0) listeners.splice(k, 1);
            };
          },
          destroy: function () {
            if (clipDone) clipDone();
            if (timer) clearInterval(timer);
            timer = null;
            listeners = [];
            ready = false;
            try {
              if (yt && yt.destroy) yt.destroy();
            } catch (e) {
              /* already gone */
            }
          },
        };

        var host = document.createElement('div');
        el.appendChild(host);
        yt = new YT.Player(host, {
          videoId: videoId,
          width: '100%',
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            origin: root.location.origin,
            // A page may hide YouTube's own controls (B draws its own Replay and Sound).
            controls: callbacks.controls === false ? 0 : 1,
          },
          events: {
            onReady: function () {
              ready = true;
              // Start quiet (the learner's ears): the saved volume, else 20. Only a page's own slider saves it;
              // YouTube's reported volume is never written back (it can read 100 before setVolume lands).
              try {
                var saved = Number(root.localStorage.getItem('songsproto.v1.volume'));
                yt.setVolume(saved > 0 && saved <= 100 ? saved : 20);
              } catch (e) {
                /* no storage: the YouTube default */
              }
              if (callbacks.onReady) callbacks.onReady(player);
              resolve(player);
            },
            onStateChange: function (e) {
              state = e.data;
              if (callbacks.onState) callbacks.onState(state);
            },
            onError: function (e) {
              var code = e && e.data;
              if (callbacks.onError) {
                callbacks.onError(code === 101 || code === 150 ? 'no-embed' : 'error:' + code);
              }
              if (!ready) resolve(player);
            },
          },
        });
      });
    });
  }

  return {
    parseId: parseId,
    videoFor: videoFor,
    setVideoFor: setVideoFor,
    offset: offset,
    setOffset: setOffset,
    lyricTime: lyricTime,
    videoTime: videoTime,
    lineAt: lineAt,
    lineSpan: lineSpan,
    clipSpan: clipSpan,
    useStorage: useStorage,
    available: available,
    mount: mount,
    linkField: linkField,
    offsetControls: offsetControls,
    notServedNote: notServedNote,
  };
});
