/* Prototype A: the song page (docs/songs.md section 9.3). Throwaway. Lyrics come from data/*.js and are never copied.
 * Every string that goes into innerHTML passes Shared.escapeHtml or Number(). */
(function () {
  'use strict';

  var S = window.Shared;
  var U = window.Unlock;
  var FL = window.FirstLook;
  var M = window.Meter;
  var SP = window.SongPlayer || null;
  var esc = S.escapeHtml;

  var LS_SONG = 'songsproto.v1.a.song';
  var LS_FURI = 'songsproto.v1.a.furigana';
  var LS_SOUND = 'songsproto.v1.a.sound';
  var LS_VIDEO = 'songsproto.v1.a.videoShut';

  function lsGet(k) {
    try {
      return window.localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }
  function lsSet(k, v) {
    try {
      window.localStorage.setItem(k, v);
    } catch (e) {
      /* no storage: the choice is kept for this visit only */
    }
  }
  function lsRemove(k) {
    try {
      window.localStorage.removeItem(k);
    } catch (e) {
      /* nothing to remove */
    }
  }

  function $(id) {
    return document.getElementById(id);
  }

  var el = {
    top: $('top'),
    pick: $('pick'),
    title: $('title'),
    seal: $('seal'),
    furi: $('furi'),
    snd: $('snd'),
    vid: $('vid'),
    reset: $('reset'),
    meter: $('meter'),
    pctNum: $('pctNum'),
    track: $('track'),
    fill: $('fill'),
    togo: $('togo'),
    next: $('next'),
    stage: $('stage'),
    panel: $('videoPanel'),
    vbody: $('vbody'),
    banner: $('banner'),
    fx: $('fx'),
  };

  var state = {
    list: [],
    slug: null,
    song: null,
    token: 0,
    mode: 'loading', // loading | first | page | error
    furi: lsGet(LS_FURI) !== '0',
    sound: lsGet(LS_SOUND) !== '0',
    view: null,
    preview: null,
    iToN: {},
    lastPct: 0,
    shown: {},
    chorusWas: false,
    visitOpened: 0,
    kbIndex: -1,
    kbCard: false,
    card: null,
    ignoreScrollUntil: 0,
    playing: -1,
    player: null,
    playerReady: false,
    playerFailed: false,
    unsubTime: null,
    videoToken: 0,
  };

  function canAnimate() {
    return !S.prefersReducedMotion() && typeof Element.prototype.animate === 'function';
  }

  // ---------------------------------------------------------------- sound (WebAudio, synthesised)

  var Snd = (function () {
    var ctx = null;
    var master = null;

    function ensure() {
      if (!state.sound) return null;
      if (!ctx) {
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.15;
          master.connect(ctx.destination);
        } catch (e) {
          ctx = null;
          return null;
        }
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    function note(freq, startSec, dur, type, gain, endFreq) {
      var c = ensure();
      if (!c) return;
      var t = c.currentTime + startSec;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur * 0.7);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    return {
      pop: function (known) {
        note(known ? 330 : 280, 0, 0.14, 'sine', 0.9, known ? 560 : 440);
      },
      tick: function () {
        note(1400, 0, 0.05, 'triangle', 0.5);
      },
      chime: function (n, delaySec) {
        var f = M.pitchFor(n);
        note(f, delaySec, 0.5, 'sine', 0.8);
        note(f * 2, delaySec, 0.32, 'sine', 0.35);
        note(f * 3, delaySec, 0.18, 'sine', 0.15);
      },
      chord: function (delaySec) {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, k) {
          note(f, delaySec + k * 0.06, 1.1, 'sine', 0.5);
        });
      },
    };
  })();

  // ---------------------------------------------------------------- small helpers

  function fmtTime(t) {
    if (typeof t !== 'number' || !isFinite(t)) return '';
    var m = Math.floor(t / 60);
    var s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function buildIndexMap(song) {
    var map = {};
    song.lines.forEach(function (line, n) {
      map[typeof line.i === 'number' ? line.i : n] = n;
    });
    return map;
  }

  function computeStates(song, know) {
    var ls = [];
    var ps = [];
    song.lines.forEach(function (line) {
      ls.push(U.lineState(line, know));
      ps.push(
        (line.pieces || []).map(function (piece) {
          return U.pieceState(piece, know);
        })
      );
    });
    return { ls: ls, ps: ps };
  }

  function chorusMap(song) {
    var out = {};
    M.chorusPositions(song).forEach(function (n) {
      out[n] = true;
    });
    return out;
  }

  // ---------------------------------------------------------------- the lyric view (page and first-look preview)

  function createView(listEl, idp, compact) {
    return { el: listEl, idp: idp, compact: compact, cur: null, chorus: {}, furi: state.furi, playing: -1 };
  }

  function pieceHtml(view, piece, st, p, o) {
    var inner = S.furiganaHtml(piece, view.furi);
    if (o.reveal && o.reveal[p]) {
      return (
        '<span class="p rv"><span class="rv-t' + (st === 'learning' ? ' learn' : '') + '">' + inner + '</span>' +
        '<span class="rv-bar" aria-hidden="true"></span></span>'
      );
    }
    if (st === 'barred') {
      return (
        '<button type="button" class="ink' + (o.pulse ? ' pulse' : '') + '" data-w="' + Number(piece.wordId) +
        '" data-p="' + Number(p) + '"' + (view.compact ? ' tabindex="-1"' : '') + ' aria-label="hidden word">' +
        esc(piece.surface) + '</button>'
      );
    }
    if (st === 'learning') return '<span class="p learn">' + inner + '</span>';
    return inner;
  }

  function rowHtml(view, n, reveal, pulse) {
    var line = state.song.lines[n];
    var id = view.idp + '-' + n;
    var playing = view.playing === n ? ' playing' : '';
    var tm = fmtTime(line.t);
    var timeCell;
    if (!view.compact && tm) {
      timeCell =
        '<button type="button" class="time" data-n="' + n + '" aria-label="Play line at ' + esc(tm) + '">' + esc(tm) + '</button>';
    } else {
      timeCell = '<span class="time">' + (view.compact ? '' : esc(tm)) + '</span>';
    }
    if (line.jp === false) {
      return (
        '<div class="row plain' + playing + '" id="' + id + '" data-n="' + n + '">' + timeCell +
        '<div class="txt">' + esc(line.text) + '</div></div>'
      );
    }
    var ps = view.cur.ps[n];
    var pieces = line.pieces || [];
    var body;
    if (!pieces.length) {
      body = esc(line.text);
    } else {
      var near = view.cur.ls[n].state === 'near';
      body = pieces
        .map(function (piece, p) {
          return pieceHtml(view, piece, ps[p], p, { reveal: reveal, pulse: pulse && near });
        })
        .join('');
    }
    return (
      '<div class="row jp' + (view.chorus[n] ? ' chorus' : '') + playing + '" id="' + id + '" data-n="' + n + '">' +
      timeCell + '<div class="txt" lang="ja">' + body + '</div></div>'
    );
  }

  function renderAll(view, know, pulse) {
    view.chorus = chorusMap(state.song);
    view.cur = computeStates(state.song, know);
    view.el.innerHTML = state.song.lines
      .map(function (line, n) {
        return rowHtml(view, n, null, pulse);
      })
      .join('');
    if (pulse && canAnimate()) {
      setTimeout(function () {
        Array.prototype.forEach.call(view.el.querySelectorAll('.pulse'), function (b) {
          b.classList.remove('pulse');
        });
      }, 800);
    }
  }

  function lineSig(cur, n) {
    return cur.ps[n].join(',');
  }

  /** Re-render only the lines that changed. Returns { opened, changed, revealed } (line positions). */
  function updateView(view, know, animate) {
    var prev = view.cur;
    var next = computeStates(state.song, know);
    var opened = U.opened(prev.ls, next.ls);
    var fade = animate && opened.length > 0 && canAnimate();
    var changed = [];
    var revealed = [];
    view.cur = next;
    state.song.lines.forEach(function (line, n) {
      if (lineSig(prev, n) === lineSig(next, n)) return;
      var old = document.getElementById(view.idp + '-' + n);
      if (!old) return;
      changed.push(n);
      var reveal = null;
      if (fade) {
        prev.ps[n].forEach(function (was, p) {
          if (was === 'barred' && next.ps[n][p] !== 'barred') {
            reveal = reveal || {};
            reveal[p] = true;
          }
        });
        if (reveal) revealed.push(n);
      }
      var tpl = document.createElement('template');
      tpl.innerHTML = rowHtml(view, n, reveal, false);
      old.replaceWith(tpl.content.firstElementChild);
    });
    return { opened: opened, changed: changed, revealed: revealed };
  }

  // ---------------------------------------------------------------- the payoff: ink drops and writing in

  function revealPiece(p, delay) {
    var bar = p.querySelector('.rv-bar');
    var t = p.querySelector('.rv-t');
    if (!bar || !t) return;
    var anims = [];
    var w = p.getBoundingClientRect().width;
    var count = Math.max(3, Math.min(9, Math.round(w / 14)));
    anims.push(bar.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: delay + 80, easing: 'ease-out', fill: 'both' }));
    var drops = [];
    for (var d = 0; d < count; d++) {
      var drop = document.createElement('span');
      drop.className = 'rv-drop';
      drop.style.left = ((d + 0.5) / count) * 100 + '%';
      p.appendChild(drop);
      drops.push(drop);
      var dx = (Math.random() - 0.5) * 10;
      var dy = 22 + Math.random() * 22;
      anims.push(
        drop.animate(
          [
            { transform: 'translate(0,0) scale(1)', opacity: 1 },
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(0.3)', opacity: 0 },
          ],
          { duration: 520 + Math.random() * 160, delay: delay + 60 + d * 35, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' }
        )
      );
    }
    anims.push(
      t.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
        duration: 500,
        delay: delay + 120,
        easing: 'ease-out',
        fill: 'both',
      })
    );
    setTimeout(function () {
      anims.forEach(function (a) {
        a.cancel();
      });
      drops.forEach(function (x) {
        x.remove();
      });
      bar.remove();
      p.classList.remove('rv');
    }, delay + 1100);
  }

  function playReveals(view, opened, revealed) {
    var delays = M.cascadeDelays(opened.length);
    revealed.forEach(function (n) {
      var rank = opened.indexOf(n);
      var base = rank >= 0 ? delays[rank] : 0;
      var row = document.getElementById(view.idp + '-' + n);
      if (!row) return;
      Array.prototype.forEach.call(row.querySelectorAll('.p.rv'), function (p, k) {
        revealPiece(p, base + k * 90);
      });
    });
  }

  // ---------------------------------------------------------------- meter, banners, celebration

  var banners = [];
  var bannerBusy = false;

  function showNextBanner() {
    var text = banners.shift();
    if (!text) {
      bannerBusy = false;
      return;
    }
    bannerBusy = true;
    el.banner.textContent = text;
    el.banner.classList.add('show');
    setTimeout(function () {
      el.banner.classList.remove('show');
      setTimeout(showNextBanner, 320);
    }, 2400);
  }

  function banner(text) {
    banners.push(text);
    if (!bannerBusy) showNextBanner();
  }

  var shownNum = 0;
  var countRaf = 0;

  function countTo(target, instant) {
    if (countRaf) cancelAnimationFrame(countRaf);
    countRaf = 0;
    if (instant || !canAnimate()) {
      shownNum = target;
      el.pctNum.textContent = String(target);
      return;
    }
    var from = shownNum;
    var t0 = performance.now();
    var dur = 700;
    function step(now) {
      var k = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      shownNum = Math.round(from + (target - from) * eased);
      el.pctNum.textContent = String(shownNum);
      if (k < 1) countRaf = requestAnimationFrame(step);
      else countRaf = 0;
    }
    countRaf = requestAnimationFrame(step);
  }

  function setMeter(p, mode, instant) {
    el.meter.hidden = p.total === 0;
    el.fill.style.width = p.percent + '%';
    el.track.setAttribute('aria-valuenow', String(p.percent));
    countTo(p.percent, instant);
    if (mode === 'first') {
      el.togo.textContent = p.open + (p.open === 1 ? ' line already open' : ' lines already open');
    } else if (p.toGo === 0) {
      el.togo.textContent = 'Every line is open';
    } else {
      el.togo.textContent = p.toGo + (p.toGo === 1 ? ' line to go' : ' lines to go');
    }
    el.next.hidden = mode !== 'page';
    if (mode === 'page') {
      var best = M.nextBest(state.song, S.knowledge());
      el.next.disabled = !best;
      el.next.textContent = best ? 'Next best word' : 'No words left';
    }
  }

  function showSeal(animate) {
    el.seal.hidden = false;
    if (animate && canAnimate()) {
      el.seal.animate(
        [
          { transform: 'scale(2.6) rotate(-16deg)', opacity: 0 },
          { transform: 'scale(0.9) rotate(-8deg)', opacity: 1, offset: 0.6 },
          { transform: 'scale(1) rotate(-8deg)', opacity: 1 },
        ],
        { duration: 460, easing: 'ease-out' }
      );
    }
  }

  function celebrate() {
    Snd.chord(0);
    if (canAnimate()) {
      for (var k = 0; k < 3; k++) {
        var ring = document.createElement('div');
        ring.className = 'ring';
        el.fx.appendChild(ring);
        var a = ring.animate(
          [
            { transform: 'scale(0.1)', opacity: 0.6 },
            { transform: 'scale(5)', opacity: 0 },
          ],
          { duration: 1400, delay: k * 240, easing: 'ease-out', fill: 'both' }
        );
        a.onfinish = (function (r) {
          return function () {
            r.remove();
          };
        })(ring);
      }
    }
    showSeal(true);
  }

  // ---------------------------------------------------------------- video

  function playClipSpan(span) {
    if (!SP || !state.playerReady || state.playerFailed || !span || !state.player) return;
    var off = SP.offset(state.slug);
    state.player.playClip(SP.videoTime(span.start, off), SP.videoTime(span.end, off));
  }

  function playLine(n) {
    if (!SP) return;
    playClipSpan(SP.clipSpan(state.song, n));
  }

  function setPlaying(n) {
    if (state.playing === n) return;
    [state.view, null].forEach(function (view) {
      if (!view) return;
      var old = document.getElementById(view.idp + '-' + state.playing);
      if (old) old.classList.remove('playing');
      var next = document.getElementById(view.idp + '-' + n);
      if (next) next.classList.add('playing');
      view.playing = n;
    });
    state.playing = n;
  }

  function onVideoTime(videoSec) {
    if (!SP || !state.song) return;
    var lyric = SP.lyricTime(videoSec, SP.offset(state.slug));
    setPlaying(SP.lineAt(state.song, lyric));
  }

  function setHasPlayer() {
    document.body.classList.toggle('has-player', state.playerReady && !state.playerFailed);
  }

  function teardownVideo() {
    state.videoToken++;
    if (state.unsubTime) state.unsubTime();
    state.unsubTime = null;
    if (state.player) state.player.destroy();
    state.player = null;
    state.playerReady = false;
    state.playerFailed = false;
    setPlaying(-1);
    setHasPlayer();
    el.vbody.textContent = '';
  }

  function setupVideo(slug) {
    teardownVideo();
    if (!SP) {
      el.vid.hidden = true;
      el.panel.hidden = true;
      return;
    }
    el.vid.hidden = false;
    el.panel.hidden = false;
    var token = state.videoToken;
    el.vbody.appendChild(
      SP.linkField(slug, function () {
        setupVideo(slug);
      })
    );
    var id = SP.videoFor(slug);
    if (!id) return;
    if (!SP.available()) {
      el.vbody.appendChild(SP.notServedNote());
      return;
    }
    var holder = document.createElement('div');
    holder.className = 'vplayer';
    el.vbody.appendChild(holder);
    var failNote = null;
    SP.mount(holder, id, {
      onState: function (s) {
        if (token !== state.videoToken) return;
        if (s !== 1 && s !== 3) setPlaying(-1);
      },
      onError: function (kind) {
        if (token !== state.videoToken) return;
        state.playerFailed = true;
        setHasPlayer();
        if (!failNote) {
          failNote = document.createElement('p');
          failNote.className = 'note';
          failNote.textContent = kind === 'no-embed' ? 'This video cannot be embedded' : 'The video did not load';
          el.vbody.appendChild(failNote);
        }
      },
    }).then(
      function (player) {
        if (token !== state.videoToken) {
          player.destroy();
          return;
        }
        state.player = player;
        state.playerReady = true;
        state.unsubTime = player.onTime(onVideoTime);
        setHasPlayer();
      },
      function () {
        if (token !== state.videoToken) return;
        state.playerFailed = true;
        var n = document.createElement('p');
        n.className = 'note';
        n.textContent = 'The video did not load';
        el.vbody.appendChild(n);
      }
    );
    el.vbody.appendChild(
      SP.offsetControls(
        slug,
        function () {
          return state.player;
        },
        function () {
          return state.song;
        },
        function () {
          return state.playing >= 0 ? state.playing : state.kbIndex;
        }
      )
    );
  }

  // ---------------------------------------------------------------- the word card

  function closeCard(refocus) {
    var c = state.card;
    if (!c) return;
    state.card = null;
    c.el.remove();
    if (refocus && c.bar && document.body.contains(c.bar)) c.bar.focus({ preventScroll: true });
  }

  function div(cls, text) {
    var d = document.createElement('div');
    d.className = cls;
    if (text) d.textContent = text;
    return d;
  }

  function openCard(bar, big, viaKeyboard) {
    closeCard(false);
    var row = bar.closest('.row');
    if (!row || !state.song) return;
    var n = Number(row.getAttribute('data-n'));
    var wordId = Number(bar.getAttribute('data-w'));
    var piece = state.song.lines[n].pieces[Number(bar.getAttribute('data-p'))];
    if (!piece) return;
    var entry = U.wordScores(state.song, S.knowledge()).filter(function (w) {
      return w.wordId === wordId;
    })[0];
    var opens = M.linesOpenedBy(state.song, entry);
    var card = div('card' + (big ? ' big' : ''));
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Word');
    var reading = div('c-reading');
    reading.setAttribute('lang', 'ja');
    reading.textContent = piece.reading || piece.surface;
    card.appendChild(reading);
    if (piece.gloss) card.appendChild(div('c-gloss', piece.gloss));
    if (piece.sung && piece.sung !== piece.reading) card.appendChild(div('c-sung', 'Sung ' + piece.sung));
    if (opens > 0) {
      card.appendChild(div('c-opens', 'Opens ' + opens + (opens === 1 ? ' line' : ' lines')));
    } else if (big && entry) {
      var closer = M.linesOpenedBy(state.song, { opensNow: entry.barredIn });
      if (closer > 0) card.appendChild(div('c-opens', closer + (closer === 1 ? ' line closer' : ' lines closer')));
    }
    var btns = div('c-btns');
    var know = document.createElement('button');
    know.type = 'button';
    know.className = 'btn';
    know.textContent = 'Know it';
    var keep = document.createElement('button');
    keep.type = 'button';
    keep.className = 'btn';
    keep.textContent = 'Keep';
    know.addEventListener('click', function () {
      answer(wordId, 'known');
    });
    keep.addEventListener('click', function () {
      answer(wordId, 'learning');
    });
    btns.appendChild(know);
    btns.appendChild(keep);
    card.appendChild(btns);
    document.body.appendChild(card);
    var rect = bar.getBoundingClientRect();
    var left = Math.max(8, Math.min(rect.left, window.innerWidth - card.offsetWidth - 8));
    var top = rect.bottom + 12;
    if (top + card.offsetHeight > window.innerHeight - 8) top = Math.max(8, rect.top - 12 - card.offsetHeight);
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    state.card = { el: card, bar: bar };
    state.kbCard = !!viaKeyboard;
    know.focus({ preventScroll: true });
  }

  function answer(wordId, tapState) {
    var viaKb = state.kbCard;
    closeCard(false);
    Snd.pop(tapState === 'known');
    S.setTap(wordId, tapState); // onChange -> refresh()
    if (viaKb && state.kbIndex >= 0) focusNearFrom(state.kbIndex);
  }

  // ---------------------------------------------------------------- keyboard navigation

  function nearPositions() {
    if (!state.view || !state.song) return [];
    var out = [];
    state.song.lines.forEach(function (line, n) {
      var first = typeof line.firstIndex === 'number' ? line.firstIndex : line.i;
      var isFirst = first === line.i || typeof line.i !== 'number';
      if (isFirst && state.view.cur.ls[n].state === 'near') out.push(n);
    });
    return out;
  }

  function scrollToRow(row, instant) {
    state.ignoreScrollUntil = performance.now() + 600;
    row.scrollIntoView({ block: 'center', behavior: instant || S.prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function focusRow(n) {
    var row = document.getElementById('r-' + n);
    if (!row) return;
    var bar = row.querySelector('.ink');
    state.kbIndex = n;
    if (bar) bar.focus({ preventScroll: true });
    scrollToRow(row, false);
  }

  function jump(dir) {
    var list = nearPositions();
    if (!list.length) return;
    var at = state.kbIndex;
    var target;
    if (dir > 0) {
      target = list.filter(function (n) {
        return n > at;
      })[0];
      if (target === undefined) target = list[0];
    } else {
      target = list
        .filter(function (n) {
          return n < at;
        })
        .pop();
      if (target === undefined) target = list[list.length - 1];
    }
    focusRow(target);
  }

  function focusNearFrom(n0) {
    var list = nearPositions();
    if (!list.length) {
      state.kbIndex = -1;
      return;
    }
    var target = list.filter(function (n) {
      return n >= n0;
    })[0];
    if (target === undefined) target = list[0];
    focusRow(target);
  }

  function nextBestWord() {
    if (state.mode !== 'page') return;
    var best = M.nextBest(state.song, S.knowledge());
    if (!best) return;
    var wordSel = '.ink[data-w="' + Number(best.wordId) + '"]';
    var bar = null;
    var pos = state.iToN[best.barredIn[0]];
    var row = pos != null ? document.getElementById('r-' + pos) : null;
    if (row) bar = row.querySelector(wordSel);
    if (!bar) bar = state.view.el.querySelector(wordSel);
    if (!bar) return;
    var rowEl = bar.closest('.row');
    state.kbIndex = Number(rowEl.getAttribute('data-n'));
    scrollToRow(rowEl, true);
    requestAnimationFrame(function () {
      openCard(bar, true, true);
    });
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    var k = e.key;
    if (k === 'Escape') {
      if (state.card) {
        e.preventDefault();
        closeCard(true);
      }
      return;
    }
    var low = k.length === 1 ? k.toLowerCase() : k;
    if (low === 'f') {
      e.preventDefault();
      setFuri(!state.furi);
    } else if (low === 's') {
      e.preventDefault();
      setSound(!state.sound);
    } else if (state.mode === 'page') {
      if (low === 'j') {
        e.preventDefault();
        jump(1);
      } else if (low === 'k') {
        e.preventDefault();
        jump(-1);
      } else if (low === 'n') {
        e.preventDefault();
        nextBestWord();
      } else if (k === 'Enter' && tag !== 'BUTTON' && tag !== 'A' && state.kbIndex >= 0) {
        var row = document.getElementById('r-' + state.kbIndex);
        var bar = row && row.querySelector('.ink');
        if (bar) {
          e.preventDefault();
          openCard(bar, false, true);
        }
      }
    }
  }

  // ---------------------------------------------------------------- the page: refresh after an answer

  function inViewport(row) {
    var r = row.getBoundingClientRect();
    return r.top >= el.top.offsetHeight && r.bottom <= window.innerHeight;
  }

  function refresh() {
    if (state.mode !== 'page' || !state.view || !state.song) return;
    var know = S.knowledge();
    var upd = updateView(state.view, know, true);
    var p = M.progress(state.song, know);
    var before = state.lastPct;
    var crossed = M.milestonesCrossed(before, p.percent).filter(function (m) {
      return !state.shown[m];
    });
    if (p.percent < before) {
      state.shown = {};
      M.milestonesAtOrBelow(p.percent).forEach(function (m) {
        state.shown[m] = true;
      });
    }
    crossed.forEach(function (m) {
      state.shown[m] = true;
    });
    state.lastPct = p.percent;
    setMeter(p, 'page', false);
    if (p.percent < 100) el.seal.hidden = true;

    var chorusNow = M.chorusOpen(state.song, know);
    var chorusJust = chorusNow && !state.chorusWas;
    state.chorusWas = chorusNow;

    var delays = M.cascadeDelays(upd.opened.length);
    var tail = (delays.length ? delays[delays.length - 1] : 0) + 900;

    if (upd.revealed.length) playReveals(state.view, upd.opened, upd.revealed);

    // sound: a rising chime per opened line (at most 8 notes), a chord on a milestone or the chorus
    upd.opened.slice(0, 8).forEach(function (n, k) {
      Snd.chime(state.visitOpened + k, delays[k] / 1000);
    });
    state.visitOpened += upd.opened.length;
    if (crossed.length || chorusJust) Snd.chord(tail / 1000 - 0.3);

    crossed.forEach(function (m) {
      if (m === 100) {
        setTimeout(celebrate, tail);
      }
      setTimeout(function () {
        banner(M.milestoneLabel(m));
      }, tail);
    });
    if (chorusJust) {
      setTimeout(function () {
        banner('Chorus open');
      }, tail);
    }

    // you hear the line you just unlocked (or the chorus, when that is what opened)
    if (SP && state.playerReady && !state.playerFailed) {
      if (chorusJust) {
        var cc = M.chorusClip(state.song);
        if (cc) playClipSpan(cc);
      } else if (upd.opened.length) {
        playLine(upd.opened[0]);
      }
    }

    if (upd.opened.length) {
      var anyVisible = upd.opened.some(function (n) {
        var row = document.getElementById('r-' + n);
        return row && inViewport(row);
      });
      if (!anyVisible) {
        var first = document.getElementById('r-' + upd.opened[0]);
        if (first) scrollToRow(first, false);
      }
    }
  }

  // ---------------------------------------------------------------- the two screens

  function enterPage() {
    state.mode = 'page';
    var know = S.knowledge();
    el.stage.className = 'stage';
    el.stage.innerHTML = '<div id="list"></div>';
    state.iToN = buildIndexMap(state.song);
    state.view = createView($('list'), 'r', false);
    state.preview = null;
    renderAll(state.view, know, true);
    var p = M.progress(state.song, know);
    state.lastPct = p.percent;
    state.shown = {};
    M.milestonesAtOrBelow(p.percent).forEach(function (m) {
      state.shown[m] = true;
    });
    state.chorusWas = M.chorusOpen(state.song, know);
    state.kbIndex = -1;
    state.visitOpened = 0;
    setMeter(p, 'page', false);
    if (p.percent === 100 && p.total > 0) showSeal(false);
    else el.seal.hidden = true;
    window.scrollTo(0, 0);
  }

  function showFirstLook(words) {
    state.mode = 'first';
    el.stage.className = 'stage wide';
    var chips = words
      .map(function (w) {
        var face = S.furiganaHtml({ surface: w.surface, furigana: w.furigana }, true);
        return (
          '<button type="button" class="chip" aria-pressed="false" data-w="' + Number(w.wordId) + '">' +
          '<span class="flip"><span class="face front">' + face + '</span>' +
          '<span class="face back" aria-hidden="true">' + face + '</span></span></button>'
        );
      })
      .join('');
    el.stage.innerHTML =
      '<section class="first"><div><h2>First look</h2><p class="hint">Tap the words you know</p></div>' +
      '<div class="cols"><div class="chips" id="chips">' + chips + '</div>' +
      '<div class="preview" id="preview" aria-hidden="true"></div></div>' +
      '<div class="actions"><button type="button" class="primary" id="done">Done</button>' +
      '<button type="button" class="linkish" id="skip">Skip</button></div></section>';
    state.iToN = buildIndexMap(state.song);
    var base = S.knowledge();
    var pv = createView($('preview'), 'pv', true);
    state.preview = pv;
    state.view = null;
    renderAll(pv, base, false);
    var chosen = {};
    setMeter(M.progress(state.song, base), 'first', true);
    window.scrollTo(0, 0);

    $('chips').addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (!chip) return;
      var id = Number(chip.getAttribute('data-w'));
      chosen = FL.toggle(chosen, id);
      chip.setAttribute('aria-pressed', chosen[String(id)] ? 'true' : 'false');
      Snd.tick();
      var know = FL.previewKnowledge(base, chosen);
      var upd = updateView(pv, know, true);
      setMeter(M.progress(state.song, know), 'first', false);
      if (upd.revealed.length) playReveals(pv, upd.opened, upd.revealed);
      if (upd.opened.length) {
        var row = document.getElementById('pv-' + upd.opened[0]);
        if (row) {
          pv.el.scrollTo({
            top: Math.max(0, row.offsetTop - pv.el.clientHeight / 2),
            behavior: canAnimate() ? 'smooth' : 'auto',
          });
        }
      }
    });
    $('done').addEventListener('click', function () {
      FL.chosenIds(words, chosen).forEach(function (id) {
        S.setTap(id, 'known'); // mode is 'first': refresh() ignores it
      });
      lsSet(FL.flagKey(state.slug), '1');
      enterPage();
    });
    $('skip').addEventListener('click', function () {
      lsSet(FL.flagKey(state.slug), '1');
      enterPage();
    });
  }

  function showMessage(text) {
    state.mode = 'error';
    el.meter.hidden = true;
    el.stage.className = 'stage';
    el.stage.textContent = '';
    var p = document.createElement('p');
    p.className = 'note';
    p.textContent = text;
    el.stage.appendChild(p);
  }

  function startSong(slug) {
    var token = ++state.token;
    state.slug = slug;
    state.mode = 'loading';
    closeCard(false);
    el.seal.hidden = true;
    el.meter.hidden = true;
    var entry = state.list.filter(function (s) {
      return s.slug === slug;
    })[0];
    el.title.textContent = entry ? entry.artist + ' \u00b7 ' + entry.title : slug;
    S.loadSong(slug).then(
      function (song) {
        if (token !== state.token) return;
        state.song = song;
        setupVideo(slug);
        var words = FL.firstLookWords(song, S.knowledge());
        if (!lsGet(FL.flagKey(slug)) && words.length > 0) showFirstLook(words);
        else enterPage();
      },
      function () {
        if (token !== state.token) return;
        showMessage('This song did not load');
      }
    );
  }

  // ---------------------------------------------------------------- header controls

  function setFuri(on) {
    state.furi = on;
    lsSet(LS_FURI, on ? '1' : '0');
    el.furi.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (state.mode === 'page' && state.view) {
      state.view.furi = on;
      renderAll(state.view, S.knowledge(), false);
    }
  }

  function setSound(on) {
    state.sound = on;
    lsSet(LS_SOUND, on ? '1' : '0');
    el.snd.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) Snd.tick();
  }

  function setVideoShut(shut) {
    el.panel.classList.toggle('shut', shut);
    el.vid.setAttribute('aria-pressed', shut ? 'false' : 'true');
    lsSet(LS_VIDEO, shut ? '1' : '0');
  }

  function clearFirstLookFlags() {
    var keys = [];
    try {
      for (var i = 0; i < window.localStorage.length; i++) {
        var key = window.localStorage.key(i);
        if (key && key.indexOf(FL.FLAG_PREFIX) === 0) keys.push(key);
      }
    } catch (e) {
      /* no storage */
    }
    keys.forEach(lsRemove);
  }

  function syncTopHeight() {
    document.documentElement.style.setProperty('--top-h', el.top.offsetHeight + 'px');
  }

  function init() {
    S.injectBaseCss();
    el.furi.setAttribute('aria-pressed', state.furi ? 'true' : 'false');
    el.snd.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
    setVideoShut(lsGet(LS_VIDEO) !== '0');
    syncTopHeight();
    if (typeof ResizeObserver === 'function') new ResizeObserver(syncTopHeight).observe(el.top);
    else window.addEventListener('resize', syncTopHeight);

    el.furi.addEventListener('click', function () {
      setFuri(!state.furi);
    });
    el.snd.addEventListener('click', function () {
      setSound(!state.sound);
    });
    el.vid.addEventListener('click', function () {
      setVideoShut(!el.panel.classList.contains('shut'));
    });
    el.reset.addEventListener('click', function () {
      if (!window.confirm('Clear every answer and every first look?')) return;
      clearFirstLookFlags();
      S.reset();
      if (state.slug) startSong(state.slug);
    });
    el.next.addEventListener('click', nextBestWord);
    el.pick.addEventListener('change', function () {
      lsSet(LS_SONG, el.pick.value);
      startSong(el.pick.value);
    });

    el.stage.addEventListener('click', function (e) {
      var ink = e.target.closest('.ink');
      if (ink && state.mode === 'page') {
        var row = ink.closest('.row');
        state.kbIndex = Number(row.getAttribute('data-n'));
        openCard(ink, false, false);
        return;
      }
      var time = e.target.closest('.time');
      if (time && time.hasAttribute('data-n') && state.mode === 'page') playLine(Number(time.getAttribute('data-n')));
    });
    el.stage.addEventListener('focusin', function (e) {
      var row = e.target.closest && e.target.closest('.row');
      if (row && state.mode === 'page') state.kbIndex = Number(row.getAttribute('data-n'));
    });
    document.addEventListener('mousedown', function (e) {
      if (state.card && !state.card.el.contains(e.target) && !(e.target.closest && e.target.closest('.ink'))) closeCard(false);
    });
    window.addEventListener('scroll', function () {
      if (state.card && performance.now() > state.ignoreScrollUntil) closeCard(false);
    });
    document.addEventListener('keydown', onKey);
    S.onChange(refresh);

    S.loadList().then(
      function (list) {
        state.list = list || [];
        if (!state.list.length) {
          showMessage('No songs yet. Run npm run proto:songs-data first');
          return;
        }
        state.list.forEach(function (s) {
          var opt = document.createElement('option');
          opt.value = s.slug;
          opt.textContent = s.artist + ' \u00b7 ' + s.title;
          el.pick.appendChild(opt);
        });
        var saved = lsGet(LS_SONG);
        var slug = state.list.some(function (s) {
          return s.slug === saved;
        })
          ? saved
          : state.list[0].slug;
        el.pick.value = slug;
        startSong(slug);
      },
      function () {
        showMessage('No songs yet. Run npm run proto:songs-data first');
      }
    );
  }

  init();
})();
