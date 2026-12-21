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
  var KEY_MEETS = 'songsproto.v1.b.meets'; // { wordId: pips 0..3 }: a saved word met again
  var KEY_AUTO = 'songsproto.v1.b.autooffset.'; // the video id whose duration set the offset
  var OFFSET_KEY = 'songsproto.v1.offset.'; // player.js's own key: a saved offset
  var SLIDE_MS = 320;
  var WHEEL_DEBOUNCE = 600;
  var DOUBLE_TAP_MS = 300;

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
    clipDone: false, // the card's clip has played once and stopped: a tap plays it again
    userPaused: false,
    lastAct: 0,
    lastWheelEvent: 0,
    noClickUntil: 0,
    noteTimer: 0,
    drawerOpen: false,
    explain: false, // the word-by-word breakdown stays on for the next cards until turned off
    review: readMap(KEY_REVIEW),
    savedFrom: readMap(KEY_SAVED),
    meets: readMap(KEY_MEETS),
    pulse: {}, // wordId -> true while its three pips pulse
    pulseTimer: 0,
    lastTap: null, // { pos, idx, at }: the last word tap, for the double tap
    flyHold: 0, // words still flying to the Words button: the badge waits for them
    allLoading: false,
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
    pip: function () {
      this.tone('sine', 988, 988, 0, 0.16, 0.45);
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

  /** Every song that is loaded (the chosen ones, and the others once loadAllSongs has run), in list order. */
  function loadedSongs() {
    var out = st.list
      .map(function (s) {
        return st.songs[s.slug];
      })
      .filter(Boolean);
    return out.length ? out : chosenSongs();
  }

  /** The one pool of saved words: every word whose knowledge is 'learning' (B's saves and C's Keep): [{ wordId, piece, slug, line, key }]. */
  function learningWords() {
    return F.poolWords(loadedSongs(), K(), st.savedFrom);
  }

  /** Load the songs that are not chosen too, so the pool can show a word kept in C. Once. */
  function loadAllSongs() {
    if (st.allLoading) return;
    st.allLoading = true;
    Promise.all(
      st.list.map(function (s) {
        if (st.songs[s.slug]) return null;
        return S.loadSong(s.slug)
          .then(function (song) {
            st.songs[s.slug] = song;
          })
          .catch(function () {
            /* a song that does not load is left out of the pool */
          });
      })
    ).then(function () {
      syncRail();
      if (st.sheet === 'words') renderWordsSheet();
    });
  }

  function syncRail() {
    var card = cur();
    var isLine = !!card && card.type === 'line';
    var cs = (card && st.cardState[st.pos]) || {};
    var fresh = isLine ? newWordIds(card.line).length : 0;
    var isQuiz = !!card && card.type === 'quiz';
    el.rExplain.hidden = isQuiz;
    el.rWords.hidden = isQuiz;
    el.rSave.hidden = isQuiz;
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
    var n = Math.max(0, learningWords().length - st.flyHold);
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
    h.vw.classList.remove('playing');
    // the video's thumbnail stands in until the video plays (the embed is black for a second or two)
    h.poster.style.backgroundImage = id ? 'url("https://i.ytimg.com/vi/' + id + '/hqdefault.jpg")' : '';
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
    h.vw.innerHTML = '<div class="grad"></div><div class="vtitle" lang="ja"></div><div class="vframe"></div><div class="poster"></div>';
    h.vw.querySelector('.vtitle').textContent = song ? songTitle(song) : slug;
    var grad = h.vw.firstChild;
    // literal colours (no custom properties)
    grad.style.backgroundColor = 'hsl(' + pair[0] + ', 70%, 52%)';
    h.vw.style.backgroundColor = 'hsl(' + pair[0] + ', 70%, 52%)';
    grad.style.backgroundImage =
      'linear-gradient(135deg, hsl(' + pair[0] + ', 72%, 56%) 0%, hsl(' + Math.round(third) + ', 68%, 52%) 50%, hsl(' + pair[1] + ', 66%, 48%) 100%)';
    h.frame = h.vw.querySelector('.vframe');
    h.poster = h.vw.querySelector('.poster');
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
    if (!next) {
      // a song that is not chosen (a word jumped to from the pool): no video behind it
      Object.keys(st.handles).forEach(function (s) {
        st.handles[s].vw.classList.remove('on');
      });
      st.vslug = null;
      return;
    }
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

  /** Play a lyric-time span of a song once, then stop (seconds in the lyrics' clock); a tap on the card or Replay plays it again. Only this song plays. */
  function playSpan(slug, lyricStart, lyricEnd, card) {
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
    if (!h.player.isPlaying()) h.vw.classList.remove('playing'); // the poster covers the video until it plays
    st.wantPlay = false;
    st.userPaused = false;
    st.needGesture = false;
    st.clipDone = false;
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
          // the clip played once: stop at its end (the phone app does the same)
          if (h.unsub) {
            h.unsub();
            h.unsub = null;
          }
          st.clipDone = true;
          h.player.pause();
          if (card) clipEnded(card);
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
    return playSpan(card.slug, start, end, card);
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

  function isWordPiece(p) {
    return p.kind === 'word' && p.wordId != null;
  }

  /**
   * One piece of a line, always one unbreakable block (a line wraps only between pieces). A word is a button (a plain span in
   * the sweep layer, which carries no taps); anything else is a plain span.
   */
  function pieceHtml(p, n, k, furi, overlay) {
    if (isWordPiece(p)) {
      var cls = 'wd ' + wordClass(p, k);
      var w = esc(p.wordId);
      if (overlay) return '<span class="' + cls + '" data-w="' + w + '">' + S.furiganaHtml(p, furi) + '</span>';
      return '<button type="button" class="' + cls + '" data-p="' + n + '" data-w="' + w + '">' + S.furiganaHtml(p, furi) + '</button>';
    }
    return '<span class="pc">' + S.furiganaHtml(p, furi) + '</span>';
  }

  /** A piece with its gloss in its own row under it (the breakdown): words in warm white, grammar in indigo-light. */
  function withGloss(inner, p) {
    if (!p.gloss || (p.kind !== 'word' && p.kind !== 'grammar')) return inner;
    return '<span class="wp"><span class="wt">' + inner + '</span><span class="wg' + (p.kind === 'grammar' ? ' gr' : '') + '">' + esc(shortGloss(p.gloss)) + '</span></span>';
  }

  /** The line twice, one on the other: the base text and the sweep layer (clipped to the sung part while the clip plays). */
  function lineHtml(card, k, furi) {
    var pieces = card.line.pieces || [];
    var base = '';
    var over = '';
    for (var n = 0; n < pieces.length; n++) {
      var a = pieceHtml(pieces[n], n, k, furi, false);
      var b = pieceHtml(pieces[n], n, k, furi, true);
      if (st.explain) {
        a = withGloss(a, pieces[n]);
        b = withGloss(b, pieces[n]);
      }
      base += a;
      over += b;
    }
    var cls = 'jp-line' + (st.explain ? ' glossed' : '');
    return (
      '<div class="sw"><p class="' + cls + ' sw-base" lang="ja">' + base + '</p>' +
      '<p class="' + cls + ' sw-over" lang="ja" aria-hidden="true">' + over + '</p></div>'
    );
  }

  function isRightChoice(card, c) {
    var ans = card.answerPiece;
    return c === ans || (c.wordId != null && ans.wordId != null && String(c.wordId) === String(ans.wordId));
  }

  /**
   * The quiz line. Hearing: the word is an in-flow blank, as wide as the word and as tall as the glyphs, on the text baseline.
   * Meaning: the word is highlighted, not blanked.
   */
  function quizLineHtml(card, cs, furi) {
    var pieces = card.line.pieces || [];
    var ans = card.answerPiece;
    var meaning = card.kind === 'meaning';
    var k = K();
    var out = '';
    for (var n = 0; n < pieces.length; n++) {
      var p = pieces[n];
      if (p === ans || (p.wordId != null && ans.wordId != null && String(p.wordId) === String(ans.wordId))) {
        if (meaning) {
          out += '<span class="pc"><span class="hl ' + wordClass(p, k) + '" data-w="' + esc(p.wordId) + '">' + S.furiganaHtml(p, true) + '</span></span>';
        } else if (cs.answered) {
          out += '<span class="pc"><span class="slot filled" data-w="' + esc(p.wordId) + '">' + S.furiganaHtml(p, true) + '</span></span>';
        } else {
          out += '<span class="slot" data-w="' + esc(p.wordId) + '" style="width:' + (Math.max(2, String(p.surface).length) + 0.4) + 'em"></span>';
        }
      } else {
        out += '<span class="pc">' + S.furiganaHtml(p, furi) + '</span>';
      }
    }
    return '<p class="jp-line" lang="ja">' + out + '</p>';
  }

  /** The Remember card's line: the saved word stands out; its furigana waits for "Show meaning". */
  function rememberLineHtml(card, cs, furi) {
    var pieces = card.line.pieces || [];
    var ans = card.answerPiece;
    var out = '';
    for (var n = 0; n < pieces.length; n++) {
      var p = pieces[n];
      if (p.wordId != null && String(p.wordId) === String(ans.wordId)) {
        out += '<span class="pc"><span class="target">' + (cs.revealed ? S.furiganaHtml(p, true) : esc(p.surface)) + '</span></span>';
      } else {
        out += '<span class="pc">' + S.furiganaHtml(p, furi) + '</span>';
      }
    }
    return '<p class="jp-line big" lang="ja">' + out + '</p>';
  }

  /** "2 new words" (amber) and "1 saved" (sage); "All words known" only when there is neither. */
  function statusHtml(line, k) {
    var nNew = F.newCount(line, k);
    var seen = {};
    var nSaved = 0;
    (line.pieces || []).forEach(function (p) {
      if (isWordPiece(p) && U.pieceState(p, k) === 'learning' && !seen[p.wordId]) {
        seen[p.wordId] = true;
        nSaved++;
      }
    });
    var parts = [];
    if (nNew > 0) parts.push('<span class="new-n">' + nNew + (nNew === 1 ? ' new word' : ' new words') + '</span>');
    if (nSaved > 0) parts.push('<span class="saved-n">' + nSaved + ' saved</span>');
    if (!parts.length) parts.push('<span class="all-known">All words known</span>');
    return parts.join(' &middot; ');
  }

  function renderCard(card, pos) {
    var song = st.songs[card.slug];
    var k = K();
    var cs = st.cardState[pos] || (st.cardState[pos] = {});
    var name = esc(song ? song.artist : '') + ' &middot; ' + esc(song ? songTitle(song) : card.slug);
    var node = document.createElement('article');
    node.className = 'card card-' + card.type + (card.type === 'quiz' ? ' card-' + (card.kind || 'hear') : '');
    node.dataset.pos = String(pos);

    if (card.type === 'quiz') {
      var meaning = card.kind === 'meaning';
      var ans = card.answerPiece;
      var choices = card.choices
        .map(function (c, i) {
          var cls = 'choice' + (meaning ? ' choice-gloss' : '');
          if (cs.answered) {
            if (isRightChoice(card, c)) cls += ' right';
            else if (cs.picked === i) cls += ' wrong';
            else cls += ' dim';
          }
          var inner = meaning
            ? '<span class="cw">' + esc(shortGloss(c.gloss)) + '</span>'
            : '<span class="cw" lang="ja">' + S.furiganaHtml(c, true) + '</span>';
          return (
            '<button type="button" class="' + cls + '" data-c="' + i + '"' + (cs.answered ? ' disabled' : '') +
            '><span class="num" aria-hidden="true">' + (i + 1) + '</span>' + inner + '</button>'
          );
        })
        .join('');
      node.setAttribute('aria-label', meaning ? 'Meaning quiz' : 'Quiz');
      node.innerHTML =
        '<div class="shade"></div>' +
        '<div class="body"><p class="qtitle">' + (meaning ? 'What does this mean?' : 'Which word did you hear?') + '</p>' + quizLineHtml(card, cs, st.furi) +
        (!meaning && cs.answered ? '<p class="ans-gloss">' + esc(shortGloss(ans.gloss)) + '</p>' : '') + '</div>' +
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

    node.setAttribute('aria-label', 'Line');
    node.innerHTML =
      '<div class="shade"></div>' +
      '<div class="body">' + lineHtml(card, k, st.furi) + '</div>' +
      '<div class="cap"><span class="cap-name">' + name + '</span><span class="cap-sub">' + statusHtml(card.line, k) + '</span></div>';
    return node;
  }

  // ---- the karaoke sweep: while the clip plays, the line brightens left to right ----

  var sweep = { node: null, on: false, last: -1 };

  /** The card's sweep wrapper (line cards only); every render calls this. */
  function sweepAttach(node) {
    sweep.node = node.querySelector('.sw');
    sweep.on = false;
    sweep.last = -1;
  }

  function setSweeping(on) {
    sweep.on = on;
    sweep.last = -1;
    if (!sweep.node) return;
    sweep.node.classList.toggle('sweeping', on);
    var over = sweep.node.querySelector('.sw-over');
    if (over) over.style.clipPath = on ? 'inset(0 100% 0 0)' : '';
  }

  /** 0..1: how far into the line the video is (the line's own span, at most about half a second per character). */
  function sweepFraction(card, h) {
    var song = st.songs[card.slug];
    var span = SP && song ? SP.lineSpan(song, card.line.i) : null;
    if (!span || !h.player) return 1;
    var chars = 0;
    (card.line.pieces || []).forEach(function (p) {
      chars += String(p.surface || '').length;
    });
    var dur = Math.min(span.end - span.start, Math.max(2.5, chars * 0.5));
    var lyric = SP.lyricTime(h.player.time(), SP.offset(card.slug));
    return Math.max(0, Math.min(1, (lyric - span.start) / dur));
  }

  /** Clip the bright layer to the first p of the line's width, row after row (the line may wrap onto several rows). */
  function sweepApply(p) {
    var box = sweep.node.getBoundingClientRect();
    var base = sweep.node.querySelector('.sw-base');
    var over = sweep.node.querySelector('.sw-over');
    if (!base || !over) return;
    var rows = [];
    for (var n = 0; n < base.children.length; n++) {
      var r = base.children[n].getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      var row = rows.length ? rows[rows.length - 1] : null;
      if (row && Math.abs(r.top - row.top) < r.height * 0.5) {
        row.left = Math.min(row.left, r.left);
        row.right = Math.max(row.right, r.right);
        row.bottom = Math.max(row.bottom, r.bottom);
      } else {
        rows.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
    }
    var total = 0;
    rows.forEach(function (row2) {
      total += row2.right - row2.left;
    });
    var target = total * p;
    var acc = 0;
    var d = '';
    rows.forEach(function (row2) {
      var w = row2.right - row2.left;
      var f = Math.max(0, Math.min(w, target - acc));
      acc += w;
      if (f > 0) {
        d += 'M' + (row2.left - box.left).toFixed(1) + ' ' + (row2.top - box.top - 2).toFixed(1) + 'h' + f.toFixed(1) + 'v' + (row2.bottom - row2.top + 4).toFixed(1) + 'h-' + f.toFixed(1) + 'z';
      }
    });
    over.style.clipPath = d ? "path('" + d + "')" : 'inset(0 100% 0 0)';
  }

  /** Every frame: the poster leaves once the video plays; the sweep follows the video's own clock. */
  function frameLoop() {
    requestAnimationFrame(frameLoop);
    var card = cur();
    var h = card && st.handles[card.slug];
    var playing = !!(h && h.player && h.player.isPlaying());
    if (playing && !h.vw.classList.contains('playing') && performance.now() - h.seekAt > 900) h.vw.classList.add('playing');
    var on = playing && !reduced() && !st.sheet && card.type === 'line' && !!sweep.node && sweep.node.isConnected;
    if (!on) {
      if (sweep.on) setSweeping(false);
      return;
    }
    if (!sweep.on) setSweeping(true);
    var p = sweepFraction(card, h);
    if (p >= 0.999) {
      sweep.node.querySelector('.sw-over').style.clipPath = 'none';
      sweep.last = 1;
      return;
    }
    if (Math.abs(p - sweep.last) < 0.002 && !st.busy) return;
    sweep.last = p;
    sweepApply(p);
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
    sweepAttach(node);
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
    sweepAttach(node);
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

  /** Put a card at index `at`; the per-card state of every later card moves with it. */
  function insertCard(at, card) {
    var moved = {};
    Object.keys(st.cardState).forEach(function (key) {
      var n = Number(key);
      moved[n >= at ? n + 1 : n] = st.cardState[key];
    });
    st.cardState = moved;
    st.cards.splice(at, 0, card);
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
      loadAllSongs();
    });
  }

  // ---- the word bubble ----

  var RAIL_ZONE = 72; // the rail and its margin, on the card's right: the bubble stays left of it

  function pieceAt(pos, idx) {
    var card = st.cards[pos];
    return card && card.line.pieces[idx] ? card.line.pieces[idx] : null;
  }

  function bubbleButton(piece) {
    var s = U.pieceState(piece, K());
    if (s === 'barred') return '<button type="button" class="bb-save" data-act="save">Save to my words</button>';
    if (s === 'learning') return '<button type="button" class="bb-save saved" data-act="unsave">Saved \u2713</button>';
    return '<button type="button" class="bb-save" disabled>Known</button>';
  }

  /** Three pips: how often a saved word was met again (a clip played to the end, a quiz answered right). */
  function pipsHtml(wordId) {
    var n = F.pipCount(st.meets, wordId);
    var out = '';
    for (var i = 0; i < F.MEETS_MAX; i++) out += '<i class="' + (i < n ? 'on' : '') + '"></i>';
    return '<span class="pips' + (st.pulse[wordId] ? ' pulse' : '') + '" role="img" aria-label="' + n + ' of ' + F.MEETS_MAX + ' meetings">' + out + '</span>';
  }

  function canHear(card) {
    return !!card && !!SP && SP.available() && !!SP.videoFor(card.slug);
  }

  function bubbleHtml(piece) {
    var saved = U.pieceState(piece, K()) === 'learning';
    var card = st.bubble ? st.cards[st.bubble.pos] : null;
    return (
      '<div class="bb-word" lang="ja">' + S.furiganaHtml(piece, true) + '</div>' +
      (piece.gloss ? '<div class="bb-gloss">' + esc(piece.gloss) + '</div>' : '') +
      (piece.sung ? '<div class="bb-sung">Sung as ' + esc(piece.sung) + '</div>' : '') +
      (saved ? '<div class="bb-pips">' + pipsHtml(piece.wordId) + '</div>' : '') +
      '<div class="bb-actions">' + bubbleButton(piece) +
      (canHear(card) ? '<button type="button" class="bb-hear" data-act="hear"><span aria-hidden="true">\u25B6</span> Hear it</button>' : '') + '</div>'
    );
  }

  /** Above the tapped word (below when there is no room), inside the card, and never over the rail. */
  function placeBubble(anchor) {
    var b = el.bubble;
    b.style.left = '0px'; // measure at the full width the rules allow, not squeezed by the last position
    b.style.top = '0px';
    var pr = el.phone.getBoundingClientRect();
    var ar = anchor.getBoundingClientRect();
    var w = b.offsetWidth;
    var h = b.offsetHeight;
    var maxRight = pr.width - RAIL_ZONE;
    var left = ar.left + ar.width / 2 - pr.left - w / 2;
    left = Math.max(10, Math.min(maxRight - w, left));
    var top = ar.top - pr.top - h - 12;
    if (top < 8) top = ar.bottom - pr.top + 12; // no room above: below the word
    top = Math.max(8, Math.min(pr.height - h - 8, top));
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

  /** Redraw the open bubble (the word was saved or removed, a pip filled) and keep it on its word. */
  function refreshBubble() {
    if (!st.bubble) return;
    var piece = pieceAt(st.bubble.pos, st.bubble.idx);
    if (!piece) return closeBubble();
    el.bubble.innerHTML = bubbleHtml(piece);
    var anchor = st.el && st.el.querySelector('.sw-base .wd[data-p="' + st.bubble.idx + '"]');
    if (anchor) placeBubble(anchor);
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

  /**
   * A small copy of the word flies to the Words button and the badge bumps (+1). Reduce Motion: no flight, the badge just updates.
   * Call before the save: the card is drawn again by the save and the word's own element goes. Returns true when it flies.
   */
  function flyToWords(anchor, text) {
    if (reduced() || !anchor || !anchor.getBoundingClientRect) return false;
    var pr = el.phone.getBoundingClientRect();
    var ar = anchor.getBoundingClientRect();
    var tr = el.rWords.getBoundingClientRect();
    if (!tr.width || !ar.width) return false;
    var node = document.createElement('div');
    node.className = 'fly';
    node.lang = 'ja';
    node.textContent = text;
    var x0 = ar.left + ar.width / 2 - pr.left;
    var y0 = ar.top + ar.height / 2 - pr.top;
    node.style.left = x0 + 'px';
    node.style.top = y0 + 'px';
    el.phone.appendChild(node);
    var dx = tr.left + tr.width / 2 - pr.left - x0;
    var dy = tr.top + tr.height / 2 - pr.top - y0;
    st.flyHold++;
    var landed = false;
    function land() {
      if (landed) return;
      landed = true;
      if (node.parentNode) node.parentNode.removeChild(node);
      st.flyHold = Math.max(0, st.flyHold - 1);
      syncRail();
      el.rBadge.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(0.2,0.9,0.3,1.3)' });
    }
    var a = node.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: 'translate(-50%, -50%) translate(' + dx * 0.35 + 'px,' + (dy * 0.35 - 28) + 'px) scale(1.15)', opacity: 1, offset: 0.3 },
        { transform: 'translate(-50%, -50%) translate(' + dx + 'px,' + dy + 'px) scale(0.3)', opacity: 0.25 },
      ],
      { duration: 620, easing: 'cubic-bezier(0.45, 0, 0.7, 0.6)' }
    );
    a.onfinish = land;
    setTimeout(land, 900);
    return true;
  }

  /** Save words to "my words" (learning). The underline turns dotted sage with a small pop and the chime. */
  function saveWords(ids) {
    var k = K();
    var fresh = ids.filter(function (id) {
      return k(id) === 'new';
    });
    if (!fresh.length) return [];
    var card = cur();
    var cs = st.cardState[st.pos];
    fresh.forEach(function (id) {
      if (card) st.savedFrom[id] = card.key; // where it was saved: a Remember card shows it in another line
      delete st.meets[id]; // a fresh save starts with empty pips
      if (cs) (cs.savedHere = cs.savedHere || {})[id] = true; // saved on this card: this card is not "met again"
    });
    writeMap(KEY_SAVED, st.savedFrom);
    writeMap(KEY_MEETS, st.meets);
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

  // ---- meets: three pips per saved word ----

  /** Give a pip to each id for this card (once per word per card); the pips refresh where they are shown. */
  function awardMeets(ids, cs) {
    if (!ids.length) return;
    cs.met = cs.met || {};
    ids.forEach(function (id) {
      cs.met[id] = true;
    });
    var r = F.bumpMeets(st.meets, ids);
    st.meets = r.meets;
    writeMap(KEY_MEETS, st.meets);
    if (!r.bumped.length) return;
    Sfx.pip();
    popWords(r.bumped);
    if (r.full.length && !reduced()) {
      r.full.forEach(function (id) {
        st.pulse[id] = true;
      });
      clearTimeout(st.pulseTimer);
      st.pulseTimer = setTimeout(function () {
        st.pulse = {};
      }, 1400);
    }
    refreshBubble();
    if (st.sheet === 'words') renderWordsSheet();
  }

  /** The card's clip played to its end (first time on this card): each saved word of the line is met again. */
  function clipEnded(card) {
    var pos = st.cards.indexOf(card);
    var cs = pos >= 0 ? st.cardState[pos] : null;
    if (!cs || cs.ended) return;
    cs.ended = true;
    awardMeets(F.meetIds(card, K(), { kind: 'play', skip: cs.savedHere, done: cs.met }), cs);
  }

  // ---- sheets: my words, timing ----

  function openSheet(kind) {
    closeBubble();
    st.sheet = kind;
    el.mscrim.hidden = false;
    el.msheet.hidden = false;
    if (kind === 'words') {
      renderWordsSheet();
      loadAllSongs(); // a word kept in C may be in a song not loaded here yet
    } else renderTimingSheet();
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
        var song = st.songs[e.slug];
        return (
          '<li class="wrow"><div class="wmain"><div class="wsurf" lang="ja">' + S.furiganaHtml(p, true) + '</div>' +
          '<div class="wgloss">' + det + '</div><div class="wline" lang="ja">' + esc(e.line.text || '') + '</div>' +
          '<div class="wmeta"><span class="wsong">' + esc(song ? songTitle(song) : e.slug) + '</span>' + pipsHtml(e.wordId) + '</div></div>' +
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
    insertCard(st.pos + 1, { type: 'line', slug: e.slug, line: e.line, key: e.key, why: 'jump' });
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
      if (again) insertCard(Math.min(st.pos + 5, st.cards.length), again);
      Sfx.tick();
    }
    go(1);
  }

  // ---- the quiz ----

  function answerQuiz(index) {
    var card = cur();
    var cs = st.cardState[st.pos];
    if (!card || card.type !== 'quiz' || !cs || cs.answered || st.busy || !card.choices[index]) return;
    var right = isRightChoice(card, card.choices[index]);
    cs.picked = index;
    cs.answered = right ? 'right' : 'wrong';
    if (right) {
      Sfx.chime();
      say('Right');
      awardMeets(F.meetIds(card, K(), { kind: 'quiz', right: true, skip: cs.savedHere, done: cs.met }), cs);
    } else {
      Sfx.thunk();
      say('Not that one');
      if (card.kind !== 'meaning') playCard(card); // the line once more, so the learner hears the answer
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
        var now = performance.now();
        var again = st.lastTap && st.lastTap.pos === st.pos && st.lastTap.idx === idx && now - st.lastTap.at < DOUBLE_TAP_MS;
        st.lastTap = { pos: st.pos, idx: idx, at: now };
        var tapped = pieceAt(st.pos, idx);
        if (again && tapped && K()(tapped.wordId) === 'new') {
          // the reels "like": a second tap saves the word, the bubble goes, a copy of the word flies to Words
          st.lastTap = null;
          closeBubble();
          flyToWords(t, tapped.surface);
          saveWords([tapped.wordId]);
        } else if (st.bubble && st.bubble.pos === st.pos && st.bubble.idx === idx) closeBubble();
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
    } else if (st.clipDone) {
      replay();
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
    } else if (act === 'hear') {
      replay();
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
    st.meets = {};
    writeMap(KEY_REVIEW, st.review);
    writeMap(KEY_SAVED, st.savedFrom);
    writeMap(KEY_MEETS, st.meets);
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

  requestAnimationFrame(frameLoop);
  window.addEventListener('resize', function () {
    sweep.last = -1;
    var b = st.bubble && st.el && st.el.querySelector('.sw-base .wd[data-p="' + st.bubble.idx + '"]');
    if (b) placeBubble(b);
  });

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
