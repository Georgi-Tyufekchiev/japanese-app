/* Songs hub (docs/songs.md section 9): the prototype cards, notes, your songs, reset. */
(function () {
  'use strict';

  var PREFIX = 'songsproto.v1.';
  var NOTE_PREFIX = PREFIX + 'notes.';
  var KEEP = [PREFIX + 'video.', PREFIX + 'offset.', PREFIX + 'notes.'];
  var NAMES = { b: 'B - Scroll', c: 'C - Gap game' };

  Shared.injectBaseCss();

  function esc(s) {
    return Shared.escapeHtml(s);
  }

  function ls() {
    try {
      return window.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  // ---- notes ----

  function readNote(key) {
    var st = ls();
    try {
      return (st && st.getItem(NOTE_PREFIX + key)) || '';
    } catch (e) {
      return '';
    }
  }

  function writeNote(key, text) {
    var st = ls();
    try {
      if (st) st.setItem(NOTE_PREFIX + key, text);
    } catch (e) {
      /* storage full or blocked: the box still works for copying */
    }
  }

  var boxes = Array.prototype.slice.call(document.querySelectorAll('textarea.note'));
  boxes.forEach(function (box) {
    var key = box.getAttribute('data-key');
    box.value = readNote(key);
    box.addEventListener('input', function () {
      writeNote(key, box.value);
    });
  });

  function notesText() {
    return ['b', 'c']
      .map(function (key) {
        var box = document.getElementById('note-' + key);
        var text = (box ? box.value : readNote(key)).trim();
        return NAMES[key] + '\n' + (text || '(nothing)');
      })
      .join('\n\n');
  }

  var status = document.getElementById('copy-status');
  function say(text) {
    status.textContent = text;
    window.clearTimeout(say.t);
    say.t = window.setTimeout(function () {
      status.textContent = '';
    }, 3000);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  document.getElementById('copy-notes').addEventListener('click', function () {
    var text = notesText();
    function done(ok) {
      say(ok ? 'Copied' : 'Could not copy');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () {
          done(true);
        },
        function () {
          done(fallbackCopy(text));
        }
      );
    } else {
      done(fallbackCopy(text));
    }
  });

  // ---- your songs ----

  var body = document.getElementById('songs-body');
  var loaded = []; // { entry, song | null, shareEl, barEl }

  function share(song) {
    var know = Shared.knowledge();
    var total = 0;
    var open = 0;
    (song.lines || []).forEach(function (line) {
      var st = Unlock.lineState(line, know).state;
      if (st === 'plain') return;
      total++;
      if (st === 'open') open++;
    });
    return { open: open, total: total };
  }

  function paintShares() {
    loaded.forEach(function (row) {
      if (!row.song) {
        row.shareEl.textContent = 'Song data missing';
        return;
      }
      var s = share(row.song);
      row.shareEl.textContent = s.open + ' of ' + s.total + ' lines open';
      row.barEl.style.width = (s.total ? Math.round((100 * s.open) / s.total) : 0) + '%';
    });
  }

  function renderSongs(list) {
    if (!list.length) {
      body.innerHTML = '<p class="quiet">Run <code>npm run proto:songs-data -- "TWICE Candy Pop"</code></p>';
      return;
    }
    body.innerHTML = '';
    var served = SongPlayer.available();
    if (!served) body.appendChild(SongPlayer.notServedNote());
    list.forEach(function (entry) {
      var row = document.createElement('div');
      row.className = 'song-row';
      row.innerHTML =
        '<div><div class="song-name jp" lang="ja">' + esc(entry.title) + '</div>' +
        '<div class="song-artist">' + esc(entry.artist) + '</div>' +
        '<div class="song-share"></div>' +
        '<div class="song-bar"><span style="width:0%"></span></div></div>' +
        '<div class="song-video"></div>';
      var rec = {
        entry: entry,
        song: null,
        shareEl: row.querySelector('.song-share'),
        barEl: row.querySelector('.song-bar > span'),
      };
      loaded.push(rec);
      rec.shareEl.textContent = 'Loading';
      if (served) row.querySelector('.song-video').appendChild(SongPlayer.linkField(entry.slug));
      body.appendChild(row);
      Shared.loadSong(entry.slug).then(
        function (song) {
          rec.song = song;
          paintShares();
        },
        function () {
          rec.song = null;
          paintShares();
        }
      );
    });
  }

  Shared.onChange(paintShares);

  Shared.loadList().then(renderSongs, function () {
    body.innerHTML = '<p class="quiet">Run <code>npm run proto:songs-data -- "TWICE Candy Pop"</code></p>';
  });

  // ---- reset ----

  document.getElementById('reset').addEventListener('click', function () {
    if (!window.confirm('Forget every word you tapped and each game record? Video links, offsets and notes stay.')) return;
    Shared.reset();
    var st = ls();
    if (st) {
      var doomed = [];
      for (var i = 0; i < st.length; i++) {
        var k = st.key(i);
        if (k && k.indexOf(PREFIX) === 0 && !KEEP.some(function (p) { return k.indexOf(p) === 0; })) doomed.push(k);
      }
      doomed.forEach(function (k) {
        st.removeItem(k);
      });
    }
    paintShares();
    say('Reset');
  });
})();
