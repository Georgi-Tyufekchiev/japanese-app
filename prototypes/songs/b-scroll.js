/* Songs prototype B: lyric reels. Watch a line of your songs with the music video behind it, read it, tap what you
 * don't understand. Needs shared.js, unlock.js, player.js, b-feed.js (docs/songs.md section 9.3). Plain JS, no framework. */
(function () {
  'use strict';

  var S = window.Shared;
  var U = window.Unlock;
  var F = window.Feed;
  var SP = window.SongPlayer || null;

  var KEY_SONGS = 'songsproto.v1.b.songs';
  var KEY_FURI = 'songsproto.v1.b.furi';
  var KEY_MUTE = 'songsproto.v1.b.mute';
  var KEY_REVIEW = 'songsproto.v1.b.review'; // { wordId: time of the last Remember review }
  var KEY_SAVED = 'songsproto.v1.b.saved'; // { wordId: line key where it was saved }
  var KEY_AUTO = 'songsproto.v1.b.autooffset.'; // the video id whose duration set the offset
  var OFFSET_KEY = 'songsproto.v1.offset.'; // player.js's own key: a saved offset
  var SLIDE_MS = 320;
  var WHEEL_DEBOUNCE = 600;

  function $(id) {
    return document.getElementById(id);
  }
  var esc = S.escapeHtml;
  function lsGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function lsSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      /* no storage: the choice is not remembered */
    }
  }
  function reduced() {
    return S.prefersReducedMotion();
  }

  var el = {
    songs: $('songs'),
    furi: $('furi'),
    reset: $('reset'),
    players: $('players'),
    note: $('note'),
    viewport: $('viewport'),
    vlayers: $('vlayers'),
    veil: $('veil'),
    bubble: $('bubble'),
    live: $('live'),
    phone: $('phone'),
    toast: $('toast'),
    flash: $('pauseflash'),
    drawer: $('drawer'),
    settingsBtn: $('settings-btn'),
    drawerClose: $('drawer-close'),
    rExplain: $('r-explain'),
    rWords: $('r-words'),
    rBadge: $('r-badge'),
    rSave: $('r-save'),
    rSaveLabel: $('r-save-label'),
    rTiming: $('r-timing'),
    msheet: $('msheet'),
    mscrim: $('mscrim'),
    rReplay: $('r-replay'),
    rSound: $('r-sound'),
    rSoundLabel: $('r-sound-label'),
  };

  var st = {
    list: [],
    chosen: [],
    songs: {},
    feed: null,
    cards: [],
    pos: -1,
    cardState: {},
    furi: lsGet(KEY_FURI) !== '0',
    mute: lsGet(KEY_MUTE) === '1',
    busy: false,
    needsRender: false,
    token: 0,
    boot: 0,
    handles: {},
    vslug: null,
    bubble: null,
    el: null,
    wantPlay: false,
    needGesture: false,
    userPaused: false,
    lastAct: 0,
    lastWheelEvent: 0,
    noClickUntil: 0,
    noteTimer: 0,
    drawerOpen: false,
    explain: false, // the word-by-word breakdown stays on for the next cards until turned off
    review: readMap(KEY_REVIEW),
    savedFrom: readMap(KEY_SAVED),
    sheet: null, // 'words' | 'timing'
    undo: null,
  };

  function readMap(key) {
    try {
      var m = JSON.parse(lsGet(key) || '{}');
      return m && typeof m === 'object' ? m : {};
    } catch (e) {
      return {};
    }
  }
  function writeMap(key, map) {
    lsSet(key, JSON.stringify(map));
  }

  function K() {
    return S.knowledge();
  }
  function cur() {
    return st.cards[st.pos] || null;
  }
  function chosenSongs() {
    return st.chosen
      .map(function (slug) {
        return st.songs[slug];
      })
      .filter(Boolean);
  }
  /** Slugs of the chosen songs that have a saved video: they get quiz cards and are favoured 3:1. */
  function videoSlugs() {
    if (!SP || !SP.available()) return [];
    return st.chosen.filter(function (slug) {
      return !!SP.videoFor(slug);
    });
  }
  function say(text) {
    el.live.textContent = '';
    setTimeout(function () {
      el.live.textContent = text;
    }, 30);
  }
  function setNote(text, undo) {
    el.note.textContent = text || '';
    el.toast.innerHTML = esc(text || '') + (undo ? ' <button type="button" class="toast-act">Undo</button>' : '');
    el.toast.hidden = !text;
    st.undo = undo || null;
    clearTimeout(st.noteTimer);
    if (text) {
      st.noteTimer = setTimeout(function () {
        el.note.textContent = '';
        el.toast.hidden = true;
        st.undo = null;
      }, undo ? 4000 : 4500);
    }
  }
  function songTitle(song) {
    var t = String(song.title || song.slug);
    var prefix = String(song.artist || '') + ' - ';
    return song.artist && t.indexOf(prefix) === 0 ? t.slice(prefix.length) : t;
  }
  function hashOf(text) {
    var x = 5381;
    for (var i = 0; i < text.length; i++) x = (((x << 5) + x) ^ text.charCodeAt(i)) >>> 0;
    return x;
  }
  function shortGloss(g) {
    return String(g || '').split(/[;,(]/)[0].trim();
  }

  // ---- sound effects (WebAudio, synthesised); they follow the rail's Sound button ----

  var Sfx = {
    ctx: null,
    master: null,
    ensure: function () {
      if (st.mute) return null;
      if (!this.ctx) {
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.15;
          this.master.connect(this.ctx.destination);
        } catch (e) {
          this.ctx = null;
          return null;
        }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone: function (type, f0, f1, at, dur, peak) {
      var ctx = this.ensure();
      if (!ctx) return;
      var t = ctx.currentTime + at;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },
    tick: function () {
      this.tone('triangle', 1700, 1500, 0, 0.04, 0.5);
    },
    chime: function () {
      this.tone('triangle', 784, 784, 0, 0.45, 0.9);
      this.tone('sine', 1568, 1568, 0, 0.3, 0.25);
      this.tone('triangle', 1175, 1175, 0.11, 0.6, 0.9);
      this.tone('sine', 2349, 2349, 0.11, 0.35, 0.25);
    },
    thunk: function () {
      this.tone('sine', 130, 52, 0, 0.22, 1);
    },
  };

  // ---- the settings drawer ----

  function setDrawer(open) {
    st.drawerOpen = open;
    el.drawer.classList.toggle('open', open);
    document.body.classList.toggle('drawer-open', open);
    el.settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    el.drawer.inert = !open;
    if (open) el.drawerClose.focus();
    else if (document.activeElement && el.drawer.contains(document.activeElement)) el.settingsBtn.focus();
  }

  function renderSongChoices() {
    if (!st.list.length) {
      el.songs.innerHTML = '<p class="quiet">No songs yet</p>';
      return;
    }
    el.songs.innerHTML = st.list
      .map(function (s) {
        var on = st.chosen.indexOf(s.slug) >= 0;
        return (
          '<label class="song-opt"><input type="checkbox" data-slug="' + esc(s.slug) + '"' + (on ? ' checked' : '') + '> <span>' +
          esc(s.title) + '</span></label>'
        );
      })
      .join('');
  }

  // ---- the rail ----

  /** The distinct new (hidden-until-learned) word ids of a line, in order. */
  function newWordIds(line) {
    var k = K();
    var seen = {};
    var out = [];
    (line.pieces || []).forEach(function (p) {
      if (U.pieceState(p, k) === 'barred' && !seen[p.wordId]) {
        seen[p.wordId] = true;
        out.push(p.wordId);
      }
    });
    return out;
  }

  /** The words being learned in the chosen songs: [{ wordId, piece, slug, line }], one per word. */
  function learningWords() {
    var k = K();
    var seen = {};
    var out = [];
    chosenSongs().forEach(function (song) {
      (song.lines || []).forEach(function (line) {
        if (!line.jp) return;
        (line.pieces || []).forEach(function (p) {
          if (p.kind !== 'word' || p.wordId == null || U.pieceState(p, k) !== 'learning') return;
          var key = song.slug + ':' + (typeof line.firstIndex === 'number' ? line.firstIndex : line.i);
          var at = seen[p.wordId];
          if (!at) {
            seen[p.wordId] = { wordId: p.wordId, piece: p, slug: song.slug, line: line, key: key };
            out.push(seen[p.wordId]);
          } else if (st.savedFrom[p.wordId] === key) {
            at.line = line;
            at.key = key;
          }
        });
      });
    });
    return out;
  }

  function syncRail() {
    var card = cur();
    var isLine = !!card && card.type === 'line';
    var cs = (card && st.cardState[st.pos]) || {};
    var fresh = isLine ? newWordIds(card.line).length : 0;
    var undoable = isLine && !!cs.savedAll && cs.savedAll.every(function (id) {
      return K()(id) === 'learning';
    });
    el.rSave.disabled = !isLine || (fresh === 0 && !undoable);
    el.rSave.setAttribute('aria-pressed', undoable ? 'true' : 'false');
    el.rSave.classList.toggle('on', undoable);
    el.rSaveLabel.textContent = undoable ? 'Saved all' : 'Save all';
    el.rExplain.disabled = !isLine;
    el.rExplain.classList.toggle('on', st.explain);
    el.rExplain.setAttribute('aria-pressed', st.explain ? 'true' : 'false');
    var n = learningWords().length;
    el.rBadge.textContent = String(n);
    el.rBadge.hidden = n === 0;
    el.rSound.classList.toggle('off', st.mute);
    el.rSound.setAttribute('aria-pressed', st.mute ? 'false' : 'true');
    el.rSoundLabel.textContent = st.mute ? 'Muted' : 'Sound';
  }

  // ---- video layers: one YouTube player per song, behind the cards ----

  function setIframeMute(h, on) {
    // the player wrapper has no mute call: the YouTube iframe takes the command as a message
    var f = h.frame && h.frame.querySelector('iframe');
    if (!f || !f.contentWindow) return;
    try {
      f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: on ? 'mute' : 'unMute', args: [] }), '*');
    } catch (e) {
      /* not ready */
    }
  }

  function pauseHandle(h) {
    if (h.unsub) {
      h.unsub();
      h.unsub = null;
    }
    if (h.player) {
      try {
        h.player.pause();
      } catch (e) {
        /* not ready */
      }
    }
  }

  /** First time a video is mounted with no saved offset: a music video is usually longer than the song by its intro. */
  function autoOffset(h) {
    var song = st.songs[h.slug];
    if (!SP || !song || !song.durationSec || !h.id) return;
    if (lsGet(OFFSET_KEY + h.slug) !== null || lsGet(KEY_AUTO + h.slug) === h.id) return;
    var tries = 0;
    var id = h.id;
    (function poll() {
      if (h.id !== id || !h.player) return;
      var d = typeof h.player.duration === 'function' ? h.player.duration() : 0;
      if (d > 0) {
        lsSet(KEY_AUTO + h.slug, id);
        var diff = d - song.durationSec;
        if (diff >= 1.5 && diff <= 40 && lsGet(OFFSET_KEY + h.slug) === null) {
          var set = SP.setOffset(h.slug, diff);
          setNote('Timing adjusted +' + set.toFixed(1) + ' s \u2014 fix it in Timing');
          var c = cur();
          if (c && c.slug === h.slug) playCard(c);
        }
      } else if (++tries < 24) {
        setTimeout(poll, 500);
      }
    })();
  }

  function mountVideo(h) {
    var id = SP && SP.available() ? SP.videoFor(h.slug) : null;
    if (id === h.id && (h.player || h.pending)) return;
    h.seq = (h.seq || 0) + 1;
    var seq = h.seq;
    if (h.unsub) {
      h.unsub();
      h.unsub = null;
    }
    if (h.player) {
      try {
        h.player.destroy();
      } catch (e) {
        /* gone already */
      }
    }
    h.player = null;
    h.pending = false;
    h.id = id;
    h.frame.innerHTML = '';
    h.vw.classList.toggle('novideo', !id);
    if (!id) return;
    h.pending = true;
    SP.mount(h.frame, id, {
      controls: false,
      onError: function (code) {
        setNote(code === 'no-embed' ? 'This video cannot be embedded' : 'Video error');
      },
    })
      .then(function (p) {
        if (seq !== h.seq) {
          p.destroy();
          return;
        }
        h.pending = false;
        h.player = p;
        autoOffset(h);
        var c = cur();
        if (st.wantPlay && c && c.slug === h.slug) playCard(c);
      })
      .catch(function () {
        h.pending = false;
        setNote('Video could not load');
      });
  }

  /** Minus / plus / "This line is now" for a song; changing the offset replays the current clip. */
  function timingControls(slug) {
    var h = st.handles[slug] || { player: null };
    var box = SP.offsetControls(
      slug,
      function () {
        return (st.handles[slug] || h).player;
      },
      function () {
        return st.songs[slug];
      },
      function () {
        var c = cur();
        return c && c.slug === slug ? c.line.i : -1;
      }
    );
    box.addEventListener('click', function () {
      var c = cur();
      if (c && c.slug === slug) setTimeout(replay, 0); // after the control's own handler has stored the offset
    });
    return box;
  }

  function ensureHandle(slug) {
    var h = st.handles[slug];
    if (h) return h;
    h = { slug: slug, id: null, player: null, pending: false, seq: 0, unsub: null, seekAt: 0 };
    var song = st.songs[slug];
    // the layer behind the cards: a bright drifting gradient with the title, the video on top of it
    var hv = hashOf(slug);
    var PAIRS = [[330, 270], [205, 160], [18, 340], [262, 205], [145, 190], [45, 8], [300, 215], [175, 130]];
    var pair = PAIRS[hv % PAIRS.length];
    var third = (pair[0] + pair[1]) / 2;
    h.vw = document.createElement('div');
    h.vw.className = 'vwrap novideo';
    h.vw.innerHTML = '<div class="grad"></div><div class="vtitle" lang="ja"></div><div class="vframe"></div>';
    h.vw.querySelector('.vtitle').textContent = song ? songTitle(song) : slug;
    var grad = h.vw.firstChild;
    // literal colours (no custom properties)
    grad.style.backgroundColor = 'hsl(' + pair[0] + ', 70%, 52%)';
    h.vw.style.backgroundColor = 'hsl(' + pair[0] + ', 70%, 52%)';
    grad.style.backgroundImage =
      'linear-gradient(135deg, hsl(' + pair[0] + ', 72%, 56%) 0%, hsl(' + Math.round(third) + ', 68%, 52%) 50%, hsl(' + pair[1] + ', 66%, 48%) 100%)';
    h.frame = h.vw.querySelector('.vframe');
    el.vlayers.appendChild(h.vw);
    // the link field in the drawer
    var block = document.createElement('div');
    block.className = 'pblock';
    var cap = document.createElement('p');
    cap.className = 'pcap';
    cap.textContent = song ? songTitle(song) : slug;
    block.appendChild(cap);
    if (SP && SP.available()) {
      var field = SP.linkField(slug, function () {
        mountVideo(h);
        if (st.feed) st.feed.video = videoSlugs();
      });
      if (field && field.nodeType) block.appendChild(field);
      block.appendChild(timingControls(slug));
    }
    h.block = block;
    st.handles[slug] = h;
    return h;
  }

  function renderPlayers() {
    Object.keys(st.handles).forEach(function (slug) {
      if (st.chosen.indexOf(slug) >= 0) return;
      var h = st.handles[slug];
      h.seq++;
      pauseHandle(h);
      if (h.player) {
        try {
          h.player.destroy();
        } catch (e) {
          /* gone already */
        }
      }
      if (h.block.parentNode) h.block.parentNode.removeChild(h.block);
      if (h.vw.parentNode) h.vw.parentNode.removeChild(h.vw);
      if (st.vslug === slug) st.vslug = null;
      delete st.handles[slug];
    });
    el.players.innerHTML = '';
    if (!SP) {
      setNote('player.js is missing');
      return;
    }
    if (!SP.available()) el.players.appendChild(SP.notServedNote());
    st.chosen.forEach(function (slug) {
      var h = ensureHandle(slug);
      el.players.appendChild(h.block);
      mountVideo(h);
    });
  }

  function stopAll() {
    Object.keys(st.handles).forEach(function (slug) {
      pauseHandle(st.handles[slug]);
    });
  }

  /** Make a song's layer the visible one. dir: 1 the new card comes from below, -1 from above; animate: slide it. */
  function showVideo(slug, dir, animate) {
    var next = st.handles[slug];
    if (!next) return;
    var prevSlug = st.vslug;
    var prev = prevSlug && prevSlug !== slug ? st.handles[prevSlug] : null;
    st.vslug = slug;
    Object.keys(st.handles).forEach(function (s) {
      if (s !== slug && !(prev && s === prevSlug)) st.handles[s].vw.classList.remove('on');
    });
    next.vw.classList.add('on');
    if (!animate || reduced()) {
      if (prev) prev.vw.classList.remove('on');
      return;
    }
    if (!prev) {
      // the same song: a quick dip hides the seek
      el.veil.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: SLIDE_MS, easing: 'ease-out' });
      return;
    }
    next.vw.style.zIndex = '2';
    prev.vw.style.zIndex = '1';
    next.vw.animate([{ transform: 'translateY(' + dir * 100 + '%)' }, { transform: 'translateY(0)' }], { duration: SLIDE_MS, easing: 'ease-out' });
    prev.vw.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + -dir * 100 + '%)' }], { duration: SLIDE_MS, easing: 'ease-out' });
    setTimeout(function () {
      prev.vw.classList.remove('on');
      prev.vw.style.zIndex = '';
      next.vw.style.zIndex = '';
    }, SLIDE_MS + 30);
  }

  /** Play a lyric-time span of a song in a loop (seconds in the lyrics' clock) until the next call. Only this song plays. */
  function playSpan(slug, lyricStart, lyricEnd) {
    Object.keys(st.handles).forEach(function (s) {
      if (s !== slug) pauseHandle(st.handles[s]);
    });
    var h = st.handles[slug];
    if (!SP || !SP.available() || !h || !h.player) return false;
    if (h.unsub) {
      h.unsub();
      h.unsub = null;
    }
    var off = SP.offset(slug);
    var vs = SP.videoTime(lyricStart, off);
    var ve = SP.videoTime(lyricEnd, off);
    if (ve - vs < 1) return false;
    var my = ++st.token;
    st.wantPlay = false;
    st.userPaused = false;
    st.needGesture = false;
    showPaused(false);
    try {
      setIframeMute(h, st.mute);
      h.seekAt = performance.now();
      h.player.seek(vs);
      h.player.play();
      h.unsub = h.player.onTime(function (t) {
        if (my !== st.token) return;
        if (performance.now() - h.seekAt < 700) return; // a seek takes a moment: ignore the old time
        if (t >= ve) {
          h.seekAt = performance.now();
          h.player.seek(vs);
        }
      });
    } catch (e) {
      setNote('Video is not ready');
      return false;
    }
    setTimeout(function () {
      if (my === st.token && !st.userPaused && h.player && !h.player.isPlaying()) {
        st.needGesture = true;
        setNote('Tap the card to play');
      }
    }, 3200);
    return true;
  }

  function playCard(card) {
    var song = st.songs[card.slug];
    if (!song) return false;
    // the whole line: from a little before it starts to a little after the next line begins (never cut, 15 s at most)
    var line = SP && SP.lineSpan(song, card.line.i);
    if (!line) {
      stopAll();
      return false;
    }
    var start = Math.max(0, line.start - 0.2);
    var end = Math.min(Math.max(line.end + 0.4, start + 2.5), start + 15);
    return playSpan(card.slug, start, end);
  }

  /** The big play mark shows only while the learner has paused the video; it fades out over 600 ms once it plays. */
  function showPaused(on) {
    el.flash.classList.toggle('show', !!on);
  }

  function togglePause() {
    var card = cur();
    var h = card && st.handles[card.slug];
    if (!h || !h.player) return;
    if (h.player.isPlaying()) {
      h.player.pause();
      st.userPaused = true;
    } else {
      h.player.play();
      st.userPaused = false;
    }
    showPaused(st.userPaused);
  }

  // ---- card rendering ----

  function wordClass(p, k) {
    var s = U.pieceState(p, k);
    return s === 'barred' ? 'new' : s === 'learning' ? 'learning' : 'known';
  }

  /** A piece with its gloss under it (the breakdown): words in warm white, grammar in indigo-light. */
  function withGloss(inner, p) {
    if (!p.gloss || (p.kind !== 'word' && p.kind !== 'grammar')) return inner;
    return '<span class="wp">' + inner + '<span class="wg' + (p.kind === 'grammar' ? ' gr' : '') + '">' + esc(shortGloss(p.gloss)) + '</span></span>';
  }

  function lineHtml(card, k, furi) {
    var pieces = card.line.pieces || [];
    var out = '';
    for (var n = 0; n < pieces.length; n++) {
      var p = pieces[n];
      var inner;
      if (p.kind === 'word' && p.wordId != null) {
        var cls = wordClass(p, k);
        inner =
          '<button type="button" class="wd ' + cls + '" data-p="' + n + '" data-w="' + esc(p.wordId) + '">' +
          S.furiganaHtml(p, furi) + (cls === 'learning' && card.why === 'saved' ? '<span class="stag" aria-hidden="true">saved</span>' : '') + '</button>';
      } else {
        inner = S.furiganaHtml(p, furi);
      }
      out += st.explain ? withGloss(inner, p) : inner;
    }
    return '<p class="jp-line' + (st.explain ? ' glossed' : '') + '" lang="ja">' + out + '</p>';
  }

  function quizLineHtml(card, cs, furi) {
    var pieces = card.line.pieces || [];
    var ans = card.answerPiece;
    var out = '';
    for (var n = 0; n < pieces.length; n++) {
      var p = pieces[n];
      if (p.wordId != null && String(p.wordId) === String(ans.wordId)) {
        if (cs.answered) {
          var inner = '<span class="slot filled" data-w="' + esc(p.wordId) + '">' + S.furiganaHtml(p, true) + '</span>';
          out += '<span class="wp">' + inner + '<span class="wg">' + esc(shortGloss(p.gloss)) + '</span></span>';
        } else {
          out += '<span class="slot" data-w="' + esc(p.wordId) + '">' + esc(p.surface) + '</span>';
        }
      } else {
        out += S.furiganaHtml(p, furi);
      }
    }
    return '<p class="jp-line' + (cs.answered ? ' glossed' : '') + '" lang="ja">' + out + '</p>';
  }

  /** The Remember card's line: the saved word stands out; its furigana waits for "Show meaning". */
  function rememberLineHtml(card, cs, furi) {
    var pieces = card.line.pieces || [];
    var ans = card.answerPiece;
    var out = '';
    for (var n = 0; n < pieces.length; n++) {
      var p = pieces[n];
      if (p.wordId != null && String(p.wordId) === String(ans.wordId)) {
        out += '<span class="target">' + (cs.revealed ? S.furiganaHtml(p, true) : esc(p.surface)) + '</span>';
      } else {
        out += S.furiganaHtml(p, furi);
      }
    }
    return '<p class="jp-line big" lang="ja">' + out + '</p>';
  }

  function renderCard(card, pos) {
    var song = st.songs[card.slug];
    var k = K();
    var cs = st.cardState[pos] || (st.cardState[pos] = {});
    var name = esc(song ? song.artist : '') + ' &middot; ' + esc(song ? songTitle(song) : card.slug);
    var node = document.createElement('article');
    node.className = 'card card-' + card.type;
    node.dataset.pos = String(pos);

    if (card.type === 'quiz') {
      var ans = card.answerPiece;
      var choices = card.choices
        .map(function (c, i) {
          var cls = 'choice';
          if (cs.answered) {
            if (String(c.wordId) === String(ans.wordId)) cls += ' right';
            else if (cs.picked === i) cls += ' wrong';
            else cls += ' dim';
          }
          return (
            '<button type="button" class="' + cls + '" data-c="' + i + '"' + (cs.answered ? ' disabled' : '') +
            '><span class="num" aria-hidden="true">' + (i + 1) + '</span><span class="cw" lang="ja">' + S.furiganaHtml(c, true) + '</span></button>'
          );
        })
        .join('');
      node.setAttribute('aria-label', 'Quiz');
      node.innerHTML =
        '<div class="shade"></div>' +
        '<div class="body"><p class="qtitle">Which word did you hear?</p>' + quizLineHtml(card, cs, st.furi) + '</div>' +
        '<div class="under"><div class="choices" role="group" aria-label="Choices">' + choices + '</div>' +
        (cs.answered ? '<button type="button" class="next" data-act="next">Next</button>' : '') + '</div>' +
        '<div class="cap"><span class="cap-name">' + name + '</span><span class="cap-sub">Quiz</span></div>';
      return node;
    }

    if (card.type === 'remember') {
      var w = card.answerPiece;
      node.setAttribute('aria-label', 'Remember');
      node.innerHTML =
        '<div class="shade"></div>' +
        '<div class="body"><p class="qtitle">Remember this word?</p>' + rememberLineHtml(card, cs, st.furi) + '</div>' +
        '<div class="under">' +
        (cs.revealed
          ? '<div class="reveal"><div class="rv-read" lang="ja">' + esc(w.reading || w.surface) + '</div><div class="rv-gloss">' + esc(w.gloss || '') + '</div></div>' +
            '<div class="pair"><button type="button" class="btn-not" data-act="not-yet">Not yet</button><button type="button" class="btn-got" data-act="got-it">Got it</button></div>'
          : '<button type="button" class="next" data-act="show">Show meaning</button>') +
        '</div>' +
        '<div class="cap"><span class="cap-name">' + name + '</span><span class="cap-sub">Remember</span></div>';
      return node;
    }

    var n = F.newCount(card.line, k);
    var sub = n > 0 ? '<span class="new-n">' + n + (n === 1 ? ' new word' : ' new words') + '</span>' : '<span class="all-known">All words known</span>';
    node.setAttribute('aria-label', 'Line');
    node.innerHTML =
      '<div class="shade"></div>' +
      '<div class="body">' + lineHtml(card, k, st.furi) + '</div>' +
      '<div class="cap"><span class="cap-name">' + name + '</span><span class="cap-sub">' + sub + '</span></div>';
    return node;
  }

  /** Glosses sit under their piece; when two in a row would touch, every other one goes above its piece. */
  function layoutGlosses(node) {
    var wps = node.querySelectorAll('.card-line .wp');
    var lastDown = {};
    var lastUp = {};
    for (var n = 0; n < wps.length; n++) {
      var wp = wps[n];
      var g = wp.querySelector('.wg');
      if (!g) continue;
      var r = wp.getBoundingClientRect();
      var row = Math.round(r.top / 8);
      var cx = r.left + r.width / 2;
      var span = [cx - g.offsetWidth / 2 - 3, cx + g.offsetWidth / 2 + 3];
      var down = lastDown[row];
      var up = lastUp[row];
      if (!down || span[0] >= down[1]) lastDown[row] = span;
      else if (!up || span[0] >= up[1]) {
        wp.classList.add('up');
        lastUp[row] = span;
      } else lastDown[row] = span;
    }
  }

  // ---- showing cards ----

  function rerender() {
    if (st.pos < 0 || !st.el) return;
    if (st.busy) {
      st.needsRender = true;
      return;
    }
    var node = renderCard(cur(), st.pos);
    if (st.el.parentNode) st.el.parentNode.replaceChild(node, st.el);
    st.el = node;
    layoutGlosses(node);
    syncRail();
  }

  function show(newPos, dir) {
    closeBubble();
    var card = st.cards[newPos];
    var old = st.el;
    st.pos = newPos;
    var node = renderCard(card, newPos);
    st.el = node;
    el.viewport.appendChild(node);
    layoutGlosses(node);
    var animate = !!old && dir !== 0 && !reduced();

    // the video is already seeking while the card slides in
    showVideo(card.slug, dir, animate);
    st.wantPlay = true;
    playCard(card);
    syncRail();

    function done() {
      if (old && old.parentNode) old.parentNode.removeChild(old);
      st.busy = false;
      if (st.needsRender) {
        st.needsRender = false;
        rerender();
      }
      if (st.cards.length - st.pos < 6) appendBatch();
    }

    if (!animate) {
      done();
      return;
    }
    st.busy = true;
    node.animate([{ transform: 'translateY(' + dir * 100 + '%)' }, { transform: 'translateY(0)' }], { duration: SLIDE_MS, easing: 'ease-out' });
    var out = old.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + -dir * 100 + '%)' }], { duration: SLIDE_MS, easing: 'ease-out', fill: 'forwards' });
    var finished = false;
    function once() {
      if (finished) return;
      finished = true;
      done();
    }
    out.onfinish = once;
    setTimeout(once, SLIDE_MS + 120);
  }

  function appendBatch() {
    if (!st.feed) return;
    st.feed.knowledge = K();
    st.feed.video = videoSlugs();
    st.feed.review = st.review;
    st.feed.savedFrom = st.savedFrom;
    var r = F.nextCards(st.feed);
    st.feed = r.state;
    st.cards = st.cards.concat(r.cards);
  }

  function go(dir) {
    if (st.busy || (st.sheet && dir)) return;
    var np = st.pos + dir;
    if (np < 0) return;
    if (np >= st.cards.length) {
      appendBatch();
      if (np >= st.cards.length) return;
    }
    Sfx.tick();
    show(np, dir);
  }

  function startFeed() {
    var boot = ++st.boot;
    stopAll();
    closeBubble();
    st.chosen = st.chosen.filter(function (slug) {
      return st.list.some(function (s) {
        return s.slug === slug;
      });
    });
    return Promise.all(
      st.chosen.map(function (slug) {
        return S.loadSong(slug).then(function (song) {
          st.songs[slug] = song;
        });
      })
    ).then(function () {
      if (boot !== st.boot) return;
      renderPlayers();
      var songs = chosenSongs();
      st.cards = [];
      st.pos = -1;
      st.cardState = {};
      st.el = null;
      el.viewport.innerHTML = '';
      st.feed = F.createState(songs, K(), { seed: (Date.now() >>> 0) || 1, count: 30, video: videoSlugs(), review: st.review, savedFrom: st.savedFrom });
      appendBatch();
      if (!st.cards.length) {
        el.viewport.innerHTML = '<p class="empty">' + (songs.length ? 'No lines to show' : 'Pick a song') + '</p>';
        syncRail();
        return;
      }
      show(0, 0);
    });
  }

  // ---- the word bubble ----

  function pieceAt(pos, idx) {
    var card = st.cards[pos];
    return card && card.line.pieces[idx] ? card.line.pieces[idx] : null;
  }

  function bubbleButton(piece) {
    var s = U.pieceState(piece, K());
    if (s === 'barred') return '<button type="button" class="bb-save" data-act="save">Save to my words</button>';
    if (s === 'learning') return '<button type="button" class="bb-save saved" data-act="unsave">Saved</button>';
    return '<button type="button" class="bb-save" disabled>Known</button>';
  }

  function bubbleHtml(piece) {
    return (
      '<div class="bb-word" lang="ja">' + S.furiganaHtml(piece, true) + '</div>' +
      (piece.reading ? '<div class="bb-read" lang="ja">' + esc(piece.reading) + '</div>' : '') +
      (piece.gloss ? '<div class="bb-gloss">' + esc(piece.gloss) + '</div>' : '') +
      (piece.sung ? '<div class="bb-sung">Sung as ' + esc(piece.sung) + '</div>' : '') +
      bubbleButton(piece)
    );
  }

  function placeBubble(anchor) {
    var b = el.bubble;
    var pr = el.phone.getBoundingClientRect();
    var ar = anchor.getBoundingClientRect();
    var w = b.offsetWidth;
    var h = b.offsetHeight;
    var left = ar.left + ar.width / 2 - pr.left - w / 2;
    left = Math.max(10, Math.min(pr.width - w - 10, left));
    var top = ar.top - pr.top - h - 12;
    if (top < 8) top = ar.bottom - pr.top + 12; // no room above: below the word
    b.style.left = left + 'px';
    b.style.top = top + 'px';
  }

  function openBubble(pos, idx, anchor) {
    var piece = pieceAt(pos, idx);
    if (!piece || piece.wordId == null) return;
    st.bubble = { pos: pos, idx: idx, wordId: piece.wordId };
    el.bubble.innerHTML = bubbleHtml(piece);
    el.bubble.hidden = false;
    placeBubble(anchor);
    if (!reduced()) el.bubble.animate([{ opacity: 0, transform: 'translateY(6px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
  }

  function closeBubble() {
    if (!st.bubble) return;
    st.bubble = null;
    el.bubble.hidden = true;
  }

  function refreshBubble() {
    if (!st.bubble) return;
    var piece = pieceAt(st.bubble.pos, st.bubble.idx);
    if (!piece) return closeBubble();
    var old = el.bubble.querySelector('.bb-save');
    if (old) old.outerHTML = bubbleButton(piece);
  }

  // ---- saving words ----

  function popWords(ids) {
    if (reduced() || !st.el) return;
    ids.forEach(function (id) {
      var nodes = st.el.querySelectorAll('[data-w="' + String(id).replace(/[^0-9A-Za-z_-]/g, '') + '"]');
      for (var n = 0; n < nodes.length; n++) {
        nodes[n].animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], { duration: 440, easing: 'cubic-bezier(0.2,0.9,0.3,1.3)' });
      }
    });
  }

  /** Save words to "my words" (learning). The underline turns dotted sage with a small pop and the chime. */
  function saveWords(ids) {
    var k = K();
    var fresh = ids.filter(function (id) {
      return k(id) === 'new';
    });
    if (!fresh.length) return [];
    var card = cur();
    fresh.forEach(function (id) {
      if (card) st.savedFrom[id] = card.key; // where it was saved: a Remember card shows it in another line
    });
    writeMap(KEY_SAVED, st.savedFrom);
    fresh.forEach(function (id) {
      S.setTap(id, 'learning'); // onChange re-renders the card
    });
    Sfx.chime();
    popWords(fresh);
    say(fresh.length === 1 ? 'Word saved' : fresh.length + ' words saved');
    return fresh;
  }

  /** Take words back out of "my words"; a toast offers Undo for 4 seconds. */
  function unsaveWords(ids) {
    var k = K();
    var gone = ids.filter(function (id) {
      return k(id) === 'learning';
    });
    if (!gone.length) return;
    gone.forEach(function (id) {
      S.setTap(id, 'new');
    });
    Sfx.tick();
    say(gone.length === 1 ? 'Word removed' : gone.length + ' words removed');
    setNote('Removed', function () {
      gone.forEach(function (id) {
        S.setTap(id, 'learning');
      });
      setNote('');
    });
  }

  /** Save all: every new word of the line; tap again and exactly those words go back out. */
  function saveAll() {
    var card = cur();
    var cs = st.cardState[st.pos];
    if (!card || card.type !== 'line' || st.busy || !cs) return;
    closeBubble();
    var k = K();
    if (cs.savedAll && cs.savedAll.every(function (id) {
      return k(id) === 'learning';
    })) {
      var ids = cs.savedAll;
      cs.savedAll = null;
      unsaveWords(ids);
      return;
    }
    var fresh = saveWords(newWordIds(card.line));
    if (fresh.length) cs.savedAll = fresh;
    syncRail();
  }

  // ---- sheets: my words, timing ----

  function openSheet(kind) {
    closeBubble();
    st.sheet = kind;
    el.mscrim.hidden = false;
    el.msheet.hidden = false;
    if (kind === 'words') renderWordsSheet();
    else renderTimingSheet();
    if (!reduced()) el.msheet.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: 260, easing: 'ease-out' });
  }

  function closeSheet() {
    if (!st.sheet) return;
    st.sheet = null;
    el.msheet.hidden = true;
    el.mscrim.hidden = true;
    el.msheet.innerHTML = '';
  }

  function renderWordsSheet() {
    var list = learningWords();
    var rows = list
      .map(function (e) {
        var p = e.piece;
        var det = [p.reading, p.gloss].filter(Boolean).map(esc).join(' &middot; ');
        return (
          '<li class="wrow"><div class="wmain"><div class="wsurf" lang="ja">' + S.furiganaHtml(p, true) + '</div>' +
          '<div class="wgloss">' + det + '</div><div class="wline" lang="ja">' + esc(e.line.text || '') + '</div></div>' +
          '<button type="button" class="wbtn" data-act="play" data-w="' + esc(e.wordId) + '" aria-label="Play this line"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 6l16 10-16 10z"></path></svg></button>' +
          '<button type="button" class="wbtn" data-act="remove" data-w="' + esc(e.wordId) + '" aria-label="Remove ' + esc(p.surface) + '"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 8l16 16M24 8L8 24"></path></svg></button></li>'
        );
      })
      .join('');
    el.msheet.innerHTML =
      '<div class="ms-head"><h2 class="ms-title">My words (' + list.length + ')</h2><button type="button" class="ms-close" data-act="close">Close</button></div>' +
      (list.length ? '<ul class="wlist">' + rows + '</ul>' : '<p class="ms-empty">Nothing saved yet. Tap a word in a line.</p>');
  }

  function renderTimingSheet() {
    var card = cur();
    var song = card && st.songs[card.slug];
    el.msheet.innerHTML =
      '<div class="ms-head"><h2 class="ms-title">Timing' + (song ? ' &middot; ' + esc(songTitle(song)) : '') + '</h2><button type="button" class="ms-close" data-act="close">Close</button></div>' +
      '<p class="ms-note">When the line starts in the video, press "This line is now".</p><div id="ms-timing"></div>';
    if (card && SP && SP.available()) el.msheet.querySelector('#ms-timing').appendChild(timingControls(card.slug));
    else el.msheet.querySelector('#ms-timing').textContent = 'Timing needs a video and the served page.';
  }

  /** Jump the feed to a saved word's line: that line is the next card. */
  function jumpTo(wordId) {
    var e = learningWords().filter(function (x) {
      return String(x.wordId) === String(wordId);
    })[0];
    if (!e) return;
    closeSheet();
    st.cards.splice(st.pos + 1, 0, { type: 'line', slug: e.slug, line: e.line, key: e.key, why: 'jump' });
    go(1);
  }

  // ---- remember ----

  function rememberAct(act) {
    var card = cur();
    var cs = st.cardState[st.pos];
    if (!card || card.type !== 'remember' || !cs) return;
    var id = card.answerPiece.wordId;
    if (act === 'show') {
      cs.revealed = true;
      Sfx.tick();
      rerender();
      return;
    }
    st.review[id] = Date.now();
    writeMap(KEY_REVIEW, st.review);
    if (act === 'got-it') {
      Sfx.chime();
    } else {
      // it comes back soon: another line with the word, five cards on
      var again = F.makeRemember(chosenSongs(), K(), id, { savedFrom: st.savedFrom, avoidKey: card.key });
      if (again) st.cards.splice(Math.min(st.pos + 5, st.cards.length), 0, again);
      Sfx.tick();
    }
    go(1);
  }

  // ---- the quiz ----

  function answerQuiz(index) {
    var card = cur();
    var cs = st.cardState[st.pos];
    if (!card || card.type !== 'quiz' || !cs || cs.answered || st.busy || !card.choices[index]) return;
    var right = String(card.choices[index].wordId) === String(card.answerPiece.wordId);
    cs.picked = index;
    cs.answered = right ? 'right' : 'wrong';
    if (right) {
      Sfx.chime();
      say('Right');
    } else {
      Sfx.thunk();
      say('Not that one');
      playCard(card); // the line once more, so the learner hears the answer
    }
    rerender();
  }

  // ---- events ----

  el.viewport.addEventListener('click', function (e) {
    var card = cur();
    if (!card || st.busy) return;
    if (performance.now() < st.noClickUntil) return;
    var t = e.target.closest ? e.target.closest('button') : null;
    if (t && st.el && st.el.contains(t)) {
      if (t.classList.contains('choice')) {
        closeBubble();
        answerQuiz(Number(t.getAttribute('data-c')));
      } else if (t.getAttribute('data-act') === 'next') {
        go(1);
      } else if (t.getAttribute('data-act') === 'show' || t.getAttribute('data-act') === 'got-it' || t.getAttribute('data-act') === 'not-yet') {
        rememberAct(t.getAttribute('data-act'));
      } else if (t.hasAttribute('data-p')) {
        var idx = Number(t.getAttribute('data-p'));
        if (st.bubble && st.bubble.pos === st.pos && st.bubble.idx === idx) closeBubble();
        else openBubble(st.pos, idx, t);
      }
      return;
    }
    // a tap elsewhere on the card: close the bubble; else start the video if the browser held it back, else pause / play
    if (st.bubble) {
      closeBubble();
      return;
    }
    if (st.needGesture) {
      st.needGesture = false;
      playCard(card);
    } else {
      togglePause();
    }
  });

  el.bubble.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t || !st.bubble || t.disabled) return;
    var act = t.getAttribute('data-act');
    if (act === 'save') {
      saveWords([st.bubble.wordId]);
      refreshBubble();
    } else if (act === 'unsave') {
      unsaveWords([st.bubble.wordId]);
      refreshBubble();
    }
  });

  el.msheet.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t || t.disabled) return;
    var act = t.getAttribute('data-act');
    if (act === 'close') closeSheet();
    else if (act === 'remove') unsaveWords([t.getAttribute('data-w')]);
    else if (act === 'play') jumpTo(t.getAttribute('data-w'));
  });
  el.mscrim.addEventListener('click', closeSheet);
  el.toast.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('.toast-act') : null;
    if (!t || !st.undo) return;
    var fn = st.undo;
    st.undo = null;
    fn();
  });

  function railClick(fn) {
    return function (e) {
      if (performance.now() < st.noClickUntil) return;
      fn();
      if (e.detail) e.currentTarget.blur();
    };
  }
  el.rSave.addEventListener('click', railClick(saveAll));
  el.rExplain.addEventListener('click', railClick(toggleExplain));
  el.rWords.addEventListener('click', railClick(function () {
    openSheet('words');
  }));
  el.rTiming.addEventListener('click', railClick(function () {
    openSheet('timing');
  }));
  el.rReplay.addEventListener('click', railClick(function () {
    closeBubble();
    replay();
  }));
  el.rSound.addEventListener('click', railClick(function () {
    toggleMute(!st.mute);
  }));

  function toggleExplain() {
    var card = cur();
    if (!card || card.type !== 'line') return;
    st.explain = !st.explain;
    closeBubble();
    rerender();
    syncRail();
    setNote(st.explain ? 'Word by word' : '');
  }

  function replay() {
    var c = cur();
    if (!c) return;
    st.needGesture = false;
    if (!playCard(c)) setNote(SP && SP.available() ? 'No clip for this line' : 'Sound needs the served page');
  }

  el.phone.addEventListener(
    'wheel',
    function (e) {
      if (st.sheet && el.msheet.contains(e.target)) return;
      e.preventDefault();
      if (st.drawerOpen || st.sheet || Math.abs(e.deltaY) < 8) return;
      var now = performance.now();
      var gap = now - st.lastWheelEvent;
      st.lastWheelEvent = now;
      if (now - st.lastAct < WHEEL_DEBOUNCE) return;
      if (gap < 80 && now - st.lastAct < 1800) return; // the inertia tail of the last gesture
      st.lastAct = now;
      go(e.deltaY > 0 ? 1 : -1);
    },
    { passive: false }
  );

  var swipe = null;
  el.phone.addEventListener('pointerdown', function (e) {
    swipe = { x: e.clientX, y: e.clientY };
  });
  el.phone.addEventListener('pointerup', function (e) {
    if (!swipe) return;
    var dx = e.clientX - swipe.x;
    var dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      st.noClickUntil = performance.now() + 350;
      go(dy < 0 ? 1 : -1);
    }
  });
  el.phone.addEventListener('pointercancel', function () {
    swipe = null;
  });

  function setToggle(key, name, value) {
    st[name] = value;
    lsSet(key, value ? '1' : '0');
  }

  function toggleMute(value) {
    setToggle(KEY_MUTE, 'mute', value);
    Object.keys(st.handles).forEach(function (slug) {
      setIframeMute(st.handles[slug], value);
    });
    syncRail();
    setNote(value ? 'Sound off' : 'Sound on');
  }

  el.furi.addEventListener('change', function () {
    setToggle(KEY_FURI, 'furi', el.furi.checked);
    closeBubble();
    rerender();
  });
  el.reset.addEventListener('click', function () {
    st.review = {};
    st.savedFrom = {};
    writeMap(KEY_REVIEW, st.review);
    writeMap(KEY_SAVED, st.savedFrom);
    closeSheet();
    S.reset();
    startFeed();
  });
  el.songs.addEventListener('change', function (e) {
    if (!e.target || !e.target.getAttribute('data-slug')) return;
    var slugs = [];
    var boxes = el.songs.querySelectorAll('input[data-slug]');
    for (var n = 0; n < boxes.length; n++) if (boxes[n].checked) slugs.push(boxes[n].getAttribute('data-slug'));
    st.chosen = slugs;
    lsSet(KEY_SONGS, JSON.stringify(slugs));
    startFeed();
  });

  el.settingsBtn.addEventListener('click', function () {
    setDrawer(!st.drawerOpen);
  });
  el.drawerClose.addEventListener('click', function () {
    setDrawer(false);
  });
  document.addEventListener('pointerdown', function (e) {
    if (st.drawerOpen && !el.drawer.contains(e.target) && e.target !== el.settingsBtn) setDrawer(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'checkbox'))) return;
    if (st.drawerOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrawer(false);
      }
      return;
    }
    if (st.sheet) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSheet();
      }
      return;
    }
    var key = e.key;
    if (key === 'e' || key === 'E') {
      toggleExplain();
    } else if (key === 'Escape' && st.bubble) {
      e.preventDefault();
      closeBubble();
    } else if (key === 'ArrowDown' || key === 'j') {
      e.preventDefault();
      go(1);
    } else if (key === 'ArrowUp' || key === 'k') {
      e.preventDefault();
      go(-1);
    } else if (key === ' ') {
      if (t && t !== document.body && t.closest && t.closest('button, input, a, label')) return;
      e.preventDefault();
      replay();
    } else if (key === 'Enter') {
      var c = cur();
      var cs = st.cardState[st.pos];
      if (c && c.type === 'quiz' && cs && cs.answered) {
        e.preventDefault();
        go(1);
      }
    } else if (key === 'm' || key === 'M') {
      toggleMute(!st.mute);
    } else if (key === '1' || key === '2' || key === '3') {
      answerQuiz(Number(key) - 1);
    }
  });

  S.onChange(function () {
    rerender();
    refreshBubble();
    if (st.sheet === 'words') renderWordsSheet();
    syncRail();
  });

  // ---- start ----

  if (S.injectBaseCss) S.injectBaseCss();
  else {
    var style = document.createElement('style');
    style.textContent = S.BASE_CSS;
    document.head.appendChild(style);
  }
  el.furi.checked = st.furi;
  el.drawer.inert = true;
  syncRail();

  S.loadList()
    .then(function (list) {
      st.list = list || [];
      var stored = null;
      try {
        stored = JSON.parse(lsGet(KEY_SONGS) || 'null');
      } catch (e) {
        stored = null;
      }
      var slugs = st.list.map(function (s) {
        return s.slug;
      });
      st.chosen = Array.isArray(stored)
        ? stored.filter(function (slug) {
            return slugs.indexOf(slug) >= 0;
          })
        : slugs;
      renderSongChoices();
      return startFeed();
    })
    .catch(function (err) {
      el.viewport.innerHTML = '<p class="empty">' + esc(err && err.message ? err.message : 'Could not load the songs') + '</p>';
    });
})();
