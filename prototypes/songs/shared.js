/* Songs prototypes: shared state and helpers (docs/songs.md section 9.1).
 * Browser: window.Shared. Node: module.exports (tests pass a fake storage with Shared.useStorage). */
(function (root, factory) {
  var api = factory(root || globalThis);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Shared = api;
})(typeof window !== 'undefined' ? window : null, function (g) {
  'use strict';

  var STORE_KEY = 'songsproto.v1';
  var STATES = { known: 1, learning: 1, new: 1 };

  // Values copied from constants/colors.ts (light and dark), as CSS custom properties.
  var COLORS = {
    '--paper': '#F7F3EC',
    '--surface': '#FFFDF8',
    '--ink': '#22201C',
    '--ink-soft': '#6F685E',
    '--line': '#E8E0D3',
    '--grid': '#E3D9C9',
    '--vermilion': '#E5484D',
    '--indigo': '#3E63DD',
    '--sage': '#30A46C',
    '--amber': '#C27C0E',
    '--indigo-soft': '#E8EDFC',
    '--sage-soft': '#E3F4EA',
    '--vermilion-soft': '#FCE6E4',
    '--amber-soft': '#FAEFD9',
    '--indigo-text': '#3556C8',
    '--sage-text': '#1C7A4D',
    '--vermilion-text': '#C22F37',
    '--amber-text': '#8A5700',
    '--indigo-fill': '#3E63DD',
    '--sage-fill': '#1D7F50',
    '--vermilion-fill': '#D0353A',
    '--amber-fill': '#C27C0E',
    '--on-solid': '#FFFFFF',
    '--on-amber-fill': '#14120F',
  };
  var COLORS_DARK = {
    '--paper': '#14120F',
    '--surface': '#1F1C18',
    '--ink': '#F3EEE6',
    '--ink-soft': '#A39A8D',
    '--line': '#332E28',
    '--grid': '#433C34',
    '--vermilion': '#E5484D',
    '--indigo': '#5B7CF0',
    '--sage': '#30A46C',
    '--amber': '#FFB224',
    '--indigo-soft': '#1F2645',
    '--sage-soft': '#173326',
    '--vermilion-soft': '#3B1D1C',
    '--amber-soft': '#3A2C12',
    '--indigo-text': '#7B93F5',
    '--sage-text': '#3DD68C',
    '--vermilion-text': '#FF6369',
    '--amber-text': '#FFB224',
    '--indigo-fill': '#3E63DD',
    '--sage-fill': '#1D7F50',
    '--vermilion-fill': '#D0353A',
    '--amber-fill': '#FFB224',
    '--on-solid': '#FFFFFF',
    '--on-amber-fill': '#14120F',
  };

  function vars(map) {
    return Object.keys(map)
      .map(function (k) {
        return k + ':' + map[k] + ';';
      })
      .join('');
  }

  var BASE_CSS =
    ':root{' + vars(COLORS) + '--font-jp:"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","MS PMincho",serif;' +
    '--font-ui:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}' +
    '@media (prefers-color-scheme:dark){:root{' + vars(COLORS_DARK) + '}}' +
    '*,*::before,*::after{box-sizing:border-box;}' +
    'html,body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--font-ui);}' +
    '.jp,[lang="ja"]{font-family:var(--font-jp);}' +
    'rt{font-size:0.5em;color:var(--ink-soft);}' +
    'button{font:inherit;color:inherit;}' +
    ':focus-visible{outline:2px solid var(--indigo);outline-offset:2px;}' +
    '@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none !important;animation:none !important;scroll-behavior:auto !important;}}';

  // ---- storage ----

  var memory = {};
  var memoryStorage = {
    getItem: function (k) {
      return Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null;
    },
    setItem: function (k, v) {
      memory[k] = String(v);
    },
    removeItem: function (k) {
      delete memory[k];
    },
  };
  var storage = null;

  function store() {
    if (storage) return storage;
    try {
      if (g.localStorage) return g.localStorage;
    } catch (e) {
      /* file:// in some browsers blocks localStorage */
    }
    return memoryStorage;
  }

  function useStorage(obj) {
    storage = obj || null;
  }

  function taps() {
    var raw = null;
    try {
      raw = store().getItem(STORE_KEY);
    } catch (e) {
      raw = null;
    }
    var out = {};
    if (!raw) return out;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.keys(parsed).forEach(function (id) {
          if (STATES[parsed[id]] === 1) out[id] = parsed[id];
        });
      }
    } catch (e) {
      /* corrupt: treat as empty */
    }
    return out;
  }

  var listeners = [];

  function notify() {
    listeners.slice().forEach(function (cb) {
      try {
        cb();
      } catch (e) {
        /* a listener must not break the others */
      }
    });
  }

  function setTap(wordId, state) {
    if (STATES[state] !== 1) throw new Error('Bad tap state: ' + state);
    var t = taps();
    t[String(wordId)] = state;
    store().setItem(STORE_KEY, JSON.stringify(t));
    notify();
  }

  function reset() {
    store().removeItem(STORE_KEY);
    notify();
  }

  /** A snapshot function wordId -> 'known' | 'learning' | 'new': taps win over window.KNOWN. Call again after a change. */
  function knowledge() {
    var t = taps();
    var base = g.KNOWN || {};
    return function (wordId) {
      var key = String(wordId);
      if (Object.prototype.hasOwnProperty.call(t, key)) return t[key];
      var k = Object.prototype.hasOwnProperty.call(base, key) ? base[key] : null;
      return k === 'known' || k === 'learning' ? k : 'new';
    };
  }

  function onChange(cb) {
    listeners.push(cb);
    return function () {
      var at = listeners.indexOf(cb);
      if (at >= 0) listeners.splice(at, 1);
    };
  }

  /** The window 'storage' event: another tab changed the taps (key null = storage cleared). */
  function handleStorageEvent(e) {
    if (!e || e.key === null || e.key === undefined || e.key === STORE_KEY) notify();
  }
  if (typeof g.addEventListener === 'function') g.addEventListener('storage', handleStorageEvent);

  // ---- loading data scripts ----

  var scripts = {};

  function loadScript(src, optional) {
    if (scripts[src]) return scripts[src];
    scripts[src] = new Promise(function (resolve, reject) {
      var el = g.document.createElement('script');
      el.src = src;
      el.onload = function () {
        resolve();
      };
      el.onerror = function () {
        delete scripts[src];
        if (optional) resolve();
        else reject(new Error('Could not load ' + src));
      };
      g.document.head.appendChild(el);
    });
    return scripts[src];
  }

  function loadSong(slug) {
    if (!/^[A-Za-z0-9_-]+$/.test(String(slug))) return Promise.reject(new Error('Bad song name: ' + slug));
    if (g.SONGS && g.SONGS[slug]) return Promise.resolve(g.SONGS[slug]);
    return loadScript('data/' + slug + '.js', false).then(function () {
      if (!g.SONGS || !g.SONGS[slug]) throw new Error('data/' + slug + '.js did not define the song');
      return g.SONGS[slug];
    });
  }

  function loadList() {
    return loadScript('data/index.js', false)
      .then(function () {
        return loadScript('data/known.js', true);
      })
      .then(function () {
        return g.SONG_LIST || [];
      });
  }

  // ---- small helpers ----

  function prefersReducedMotion() {
    try {
      return !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Escaped HTML for a piece; with showFurigana, segments that have a reading become <ruby>. */
  function furiganaHtml(piece, showFurigana) {
    var segs = piece && piece.furigana;
    if (!segs || !segs.length) return escapeHtml(piece ? piece.surface : '');
    return segs
      .map(function (s) {
        if (showFurigana && s.reading) return '<ruby>' + escapeHtml(s.text) + '<rt>' + escapeHtml(s.reading) + '</rt></ruby>';
        return escapeHtml(s.text);
      })
      .join('');
  }

  /** Inject BASE_CSS once (browser only). */
  function injectBaseCss() {
    if (!g.document || g.document.getElementById('songsproto-base')) return;
    var style = g.document.createElement('style');
    style.id = 'songsproto-base';
    style.textContent = BASE_CSS;
    g.document.head.appendChild(style);
  }

  return {
    STORE_KEY: STORE_KEY,
    COLORS: COLORS,
    COLORS_DARK: COLORS_DARK,
    BASE_CSS: BASE_CSS,
    useStorage: useStorage,
    taps: taps,
    setTap: setTap,
    knowledge: knowledge,
    reset: reset,
    onChange: onChange,
    handleStorageEvent: handleStorageEvent,
    loadSong: loadSong,
    loadList: loadList,
    prefersReducedMotion: prefersReducedMotion,
    furiganaHtml: furiganaHtml,
    escapeHtml: escapeHtml,
    injectBaseCss: injectBaseCss,
  };
});
