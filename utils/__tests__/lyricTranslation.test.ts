import {
  alignTranslation,
  artistNextPage,
  artistSongLinks,
  bigramDice,
  cleanSongTitle,
  decodeEntities,
  looksLikeRomaji,
  matchCclPost,
  matchSongTitles,
  normaliseForMatch,
  pairsFromColumns,
  pairStanzas,
  parseCclContent,
  originalPageLink,
  parseLyricsTranslatePage,
  parsePastedTranslation,
  parseTranslationUrl,
  translationLinks,
} from '../lyricTranslation';

// Every line below is invented for these tests; no real lyric or translation is used anywhere.

const spans = (lines: string[]) => lines.map((l) => `<span>${l}</span>`).join('<br />\n');
const paras = (stanzas: string[][]) => stanzas.map((s) => `<p>${spans(s)}</p>`).join('\n');

const ROMA = [['tsuki ga deta', 'umi e ikou'], ['kaze no uta', 'asa made odorou', 'hoshi wo kazoete']];
const JAPA = [['月が出た', '海へ行こう'], ['風の歌', '朝まで踊ろう', '星を数えて']];
const TRANS = [['The moon came out', 'Let&#8217;s go to the sea'], ['A song of the wind', 'Dance until morning &amp; beyond', 'Counting the stars&nbsp;']];

describe('Color Coded Lyrics, table layout', () => {
  const credits = `<table><tbody><tr><td><h2>Blue Moon Road</h2><p><span>Test Band</span><br />Invented</p></td><td><img class="alignright" src="x.jpg"></td></tr>
    <tr><td><strong>Lyrics:</strong> A. Writer<br /><strong>Music:</strong> B. Composer</td></tr></tbody></table>`;
  const lyrics = (extraCells: string, translation = paras(TRANS)) => `<table border="0"><tbody>
    <tr><th><strong>Romanization</strong></th><th><strong>Japanese</strong></th><th><strong>Translation</strong></th></tr>
    <tr>${extraCells}<td>${paras(ROMA)}</td>
    <td>${paras(JAPA)}</td>
    <td>${translation}</td></tr></tbody></table>`;

  it('reads the three columns as stanzas of lines, with entities decoded', () => {
    const { columns } = parseCclContent(credits + lyrics(''));
    expect(columns.romanization).toEqual(ROMA);
    expect(columns.japanese).toEqual(JAPA);
    expect(columns.translation?.[0]).toEqual(['The moon came out', 'Let’s go to the sea']);
    expect(columns.translation?.[1]).toEqual(['A song of the wind', 'Dance until morning & beyond', 'Counting the stars']);
  });

  it('takes the last cells when the row has extra cells before the columns', () => {
    const { columns } = parseCclContent(lyrics('<td>credit</td><td><small>1</small></td><td>x<br>y</td><td></td>'));
    expect(columns.japanese).toEqual(JAPA);
    expect(columns.translation).toHaveLength(2);
  });

  it('copes with a cell whose paragraph tags are stray, and with a cell of plain lines', () => {
    const messy = `<table><tr><th>Romanization</th><th>Japanese</th><th>Translation</th></tr><tr>
      <td><span>tsuki ga deta<br />umi e ikou</span></p><p><span>kaze no uta</span></td>
      <td><span>月が出た<br />海へ行こう</span></p><p><span>風の歌</span></td>
      <td><span>The moon came out<br />To the sea</span></p><p><span>Song of wind</span></td></tr></table>`;
    const pairs = pairsFromColumns(parseCclContent(messy).columns);
    expect(pairs).toEqual([
      { jp: '月が出た', en: 'The moon came out' },
      { jp: '海へ行こう', en: 'To the sea' },
      { jp: '風の歌', en: 'Song of wind' },
    ]);
  });

  it('has no pairs when the translation column is empty', () => {
    expect(pairsFromColumns(parseCclContent(lyrics('', '')).columns)).toEqual([]);
  });
});

describe('Color Coded Lyrics, block columns layout', () => {
  const heading = (text: string) => `<p class="wp-block-paragraph"><strong><span class="has-inline-color">${text}</span></strong></p>
    <div aria-hidden="true" class="wp-block-spacer"></div>`;
  const column = (name: string, body: string) =>
    `<div class="wp-block-column is-vertically-aligned-top">${heading(name)}<div class="wp-block-group"><div class="wp-block-group__inner-container"><div class="wp-block-group">${body}</div></div></div></div>`;
  const page = (translationExtra = '') => `<div class="wp-block-group"><div class="wp-block-columns">
      <div class="wp-block-column"><figure class="wp-block-embed"><div class="wp-block-embed__wrapper"><iframe src="x"></iframe></div></figure></div>
      <div class="wp-block-column"><p><strong>Artist</strong>: Test Band<br><strong>Lyrics</strong>: A. Writer</p></div></div></div>
    <div class="wp-block-columns are-vertically-aligned-top">
      ${column('Romanization', paras(ROMA))}${column('Japanese', paras(JAPA))}${column('Translation', paras(TRANS) + translationExtra)}
    </div>
    <p><strong>Translation</strong> credit<br><span>Someone</span></p>`;

  it('reads the columns by their heading paragraph, ignoring the credit columns above', () => {
    const { columns } = parseCclContent(page());
    expect(columns.romanization).toEqual(ROMA);
    expect(columns.japanese).toEqual(JAPA);
    expect(columns.translation?.[1][1]).toBe('Dance until morning & beyond');
  });

  it('ignores extra trailing paragraphs in the translation column', () => {
    const { columns } = parseCclContent(page('<p>Translated by Someone<br>Edited by Someone else</p><p>Thanks</p>'));
    expect(columns.translation).toHaveLength(4);
    expect(pairsFromColumns(columns)).toHaveLength(5);
    expect(pairsFromColumns(columns)[2]).toEqual({ jp: '風の歌', en: 'A song of the wind' });
  });

  it('finds nothing in a page without the columns', () => {
    expect(parseCclContent('<p>just text</p>').columns).toEqual({});
  });
});

describe('pairing columns', () => {
  it('pairs stanza by stanza and drops the rest of an uneven stanza', () => {
    const { pairs, dropped } = pairStanzas([['a', 'b', 'c'], ['d']], [['A', 'B'], ['D', 'E']]);
    expect(pairs).toEqual([{ jp: 'a', en: 'A' }, { jp: 'b', en: 'B' }, { jp: 'd', en: 'D' }]);
    expect(dropped).toBe(2);
  });

  it('pairs straight through when the stanza counts differ but the lines are as many', () => {
    const { pairs } = pairStanzas([['a'], ['b'], ['c']], [['A', 'B'], ['C']]);
    expect(pairs.map((p) => p.en)).toEqual(['A', 'B', 'C']);
  });

  it('ignores stanzas past the shorter column', () => {
    expect(pairStanzas([['a'], ['b']], [['A']]).pairs).toEqual([{ jp: 'a', en: 'A' }]);
  });
});

describe('entities', () => {
  it('decodes named, decimal and hex entities and leaves unknown ones', () => {
    expect(decodeEntities('A &#8211; B &amp; C &#x2019;d &nbsp;&unknown;')).toBe('A – B & C ’d  &unknown;');
  });
});

describe('LyricsTranslate pages', () => {
  const row = (key: string, text: string) => `<div class="ll-${key} lyrics-line" id="x">${text}</div>`;
  const page = `<html><body><p>Translated by Invented Person on a day</p><div class="song-node">
    <div class="ll-1-1">月が出た</div><div class="ll-1-2"><span>海へ行こう</span></div><div class="ll-1-3">oh yeah</div>
    <div class="ll-2-1">風の<a href="/x">歌</a></div>
    <div class="ll-1-1">The moon came out</div>${row('1-2', 'Let&#039;s go &amp; see the sea')}${row('1-3', 'oh yeah')}
    ${row('2-1', 'A song <em>of</em> the wind')}${row('2-2', 'only a translation')}</div></body></html>`;

  it('pairs the first and second occurrence of each key', () => {
    const { pairs, translator } = parseLyricsTranslatePage(page);
    expect(pairs).toEqual([
      { jp: '月が出た', en: 'The moon came out' },
      { jp: '海へ行こう', en: "Let's go & see the sea" },
      { jp: 'oh yeah', en: 'oh yeah' },
      { jp: '風の歌', en: 'A song of the wind' },
    ]);
    expect(translator).toBe('Invented Person');
  });

  it('has no pairs and no translator for a page without ll- lines', () => {
    expect(parseLyricsTranslatePage('<div class="x">a</div>')).toEqual({ pairs: [], translator: null, original: 'here' });
  });

  it('takes the Japanese from the song page when the translation page leaves it out', () => {
    const song = `<div class="ll-0-1">月が出た</div><div class="ll-0-2">海へ行こう</div><div class="ll-1-1">風の歌</div><div class="ll-1-2">朝まで</div><div class="ll-2-1">星を数えて</div>`;
    const english = `<div id="original-lyrics"><!-- later --></div><div class="ll-0-1">The moon came out</div><div class="ll-0-2">To the sea</div><div class="ll-1-1">A song of the wind until morning</div><div class="ll-2-1">Counting the stars</div>`;
    expect(parseLyricsTranslatePage(english)).toEqual({ pairs: [], translator: null, original: 'missing' });
    // the second stanza has other lines on the two pages: no guess
    expect(parseLyricsTranslatePage(english, song).pairs).toEqual([
      { jp: '月が出た', en: 'The moon came out' },
      { jp: '海へ行こう', en: 'To the sea' },
      { jp: '星を数えて', en: 'Counting the stars' },
    ]);
  });

  it("finds a translation page's own song page, not the artist's or another song", () => {
    const page = `<a href="/en/lyrics">Lyrics</a><a href="/en/test-band-lyrics.html">Test Band</a><a href="/en/other-tune-lyrics">x</a><a href="/en/test-band-blue-moon-road-lyrics">Blue Moon Road</a><a href="/en/test-band-next-lyrics">Next</a>`;
    expect(originalPageLink(page)).toBe('https://lyricstranslate.com/en/test-band-blue-moon-road-lyrics');
    expect(originalPageLink('<a href="/en/test-band-lyrics.html">Test Band</a>')).toBeNull();
  });

  const songPage = `<nav><a href="/en/lang">English</a></nav>
    <ul><li><a href="/en/blue-moon-road-test-band.html-1">English</a><a href="/en/blue-moon-road-test-band.html-2">#2</a><a href="/en/blue-moon-road-test-band.html-3">#3</a></li>
    <li><a href="/en/blue-moon-road-test-band-francais.html">Français</a><a href="/en/blue-moon-road-test-band-francais.html-2">#2</a></li>
    <li><a href="https://lyricstranslate.com/en/blue-moon-road-test-band-deutsch.html">German</a></li></ul>`;

  it('lists the English translation links, the default first, ignoring other languages', () => {
    expect(translationLinks(songPage)).toEqual([
      { url: 'https://lyricstranslate.com/en/blue-moon-road-test-band.html-1', label: 'English' },
      { url: 'https://lyricstranslate.com/en/blue-moon-road-test-band.html-2', label: 'English #2' },
      { url: 'https://lyricstranslate.com/en/blue-moon-road-test-band.html-3', label: 'English #3' },
    ]);
    expect(translationLinks('<p>none</p>')).toEqual([]);
  });

  const artistPage = `<a href="/en/test-band-lyrics.html">Test Band</a>
    <a href="/en/test-band-blue-moon-road-lyrics.html">Blue Moon Road</a>
    <a href="/en/test-band-don%27t-stop-lyrics.html">Don&#039;t Stop</a>
    <a href="/en/other-artist-song-lyrics.html">Elsewhere</a>
    <a href="/en/test-band-blue-moon-road-lyrics.html">Blue Moon Road</a>
    <a href="/en/test-band-lyrics.html?page=1" rel="next">next</a>`;

  it('lists an artist\'s songs once each, and the next page', () => {
    expect(artistSongLinks(artistPage, 'test-band')).toEqual([
      { title: 'Blue Moon Road', url: 'https://lyricstranslate.com/en/test-band-blue-moon-road-lyrics.html' },
      { title: "Don't Stop", url: "https://lyricstranslate.com/en/test-band-don%27t-stop-lyrics.html" },
    ]);
    expect(artistNextPage(artistPage)).toBe('https://lyricstranslate.com/en/test-band-lyrics.html?page=1');
    expect(artistNextPage('<a href="/en/test-band-lyrics.html?page=2">Next ›</a>')).toBe('https://lyricstranslate.com/en/test-band-lyrics.html?page=2');
    expect(artistNextPage('<a href="/en/x-lyrics.html">Test Band</a>')).toBeNull();
  });
});

describe('pasted translations', () => {
  it('a Japanese block, then an English block, stanza by stanza', () => {
    const text = '月が出た\n海へ行こう\n\n風の歌\n朝まで踊ろう\n\nThe moon came out\nLet us go to the sea\n\nA song of the wind\nDance until morning\n';
    const { pairs, shape } = parsePastedTranslation(text);
    expect(shape).toBe('blocks');
    expect(pairs).toEqual([
      { jp: '月が出た', en: 'The moon came out' },
      { jp: '海へ行こう', en: 'Let us go to the sea' },
      { jp: '風の歌', en: 'A song of the wind' },
      { jp: '朝まで踊ろう', en: 'Dance until morning' },
    ]);
  });

  it('alternating Japanese and English lines, with a romaji line between', () => {
    const text = '[Verse 1]\r\n月が出た\r\ntsuki ga deta\r\nThe moon came out\r\n海へ行こう\r\numi e ikou\r\nLet us go to the sea\r\n';
    const { pairs, shape } = parsePastedTranslation(text);
    expect(shape).toBe('alternating');
    expect(pairs).toEqual([
      { jp: '月が出た', en: 'The moon came out' },
      { jp: '海へ行こう', en: 'Let us go to the sea' },
    ]);
  });

  it('alternating without romaji', () => {
    const { pairs, shape } = parsePastedTranslation('月が出た\nThe moon came out\n海へ行こう\nTo the sea');
    expect(shape).toBe('alternating');
    expect(pairs).toHaveLength(2);
  });

  it('three blocks: romaji, Japanese, English', () => {
    const text = 'tsuki ga deta\numi e ikou\n\n月が出た\n海へ行こう\n\nThe moon came out\nTo the sea\n';
    const { pairs, shape } = parsePastedTranslation(text);
    expect(shape).toBe('three-blocks');
    expect(pairs.map((p) => p.en)).toEqual(['The moon came out', 'To the sea']);
  });

  it('a Japanese stanza then its English stanza, repeated', () => {
    const text = '月が出た\n海へ行こう\n\nThe moon came out\nTo the sea\n\n風の歌\n\nA song of the wind\n';
    const { pairs, shape } = parsePastedTranslation(text);
    expect(shape).toBe('stanzas');
    expect(pairs).toHaveLength(3);
    expect(pairs[2]).toEqual({ jp: '風の歌', en: 'A song of the wind' });
  });

  it('finds nothing in text without Japanese', () => {
    expect(parsePastedTranslation('just english\nmore english')).toEqual({ pairs: [], shape: 'unknown' });
    expect(parsePastedTranslation('')).toEqual({ pairs: [], shape: 'unknown' });
  });

  it('tells romaji from English', () => {
    expect(looksLikeRomaji('tsuki ga deta')).toBe(true);
    expect(looksLikeRomaji('asa made odorou')).toBe(true);
    expect(looksLikeRomaji('The moon came out')).toBe(false);
    expect(looksLikeRomaji('I love you so much')).toBe(false);
    expect(looksLikeRomaji("Let's go to the sea")).toBe(false);
  });
});

describe('alignment', () => {
  const song = [
    { i: 0, text: '月が出た', jp: true, firstIndex: 0 },
    { i: 1, text: '海へ行こう', jp: true, firstIndex: 1 },
    { i: 2, text: '風の歌を', jp: true, firstIndex: 2 },
    { i: 3, text: '月が出た', jp: true, firstIndex: 0 },
    { i: 4, text: 'oh yeah', jp: false, firstIndex: 4 },
    { i: 5, text: '朝まで　踊ろう！', jp: true, firstIndex: 5 },
    { i: 6, text: '星を数えて', jp: true, firstIndex: 6 },
  ];
  const pairs = [
    { jp: '月が出た', en: 'The moon came out' },
    { jp: '海へ行こう', en: 'To the sea' },
    { jp: '空を見上げて', en: 'Looking up at the sky' },
    { jp: '風の歌', en: 'A song of the wind' },
    { jp: '月が出た', en: 'The moon came out (again)' },
    { jp: '朝まで踊ろう', en: 'Dance until morning' },
  ];

  it('fits pairs in order, skips a page line the song lacks, leaves a song line the page lacks, and ignores non-Japanese lines', () => {
    const result = alignTranslation(song, pairs);
    expect(result.total).toBe(6);
    expect(result.matched).toBe(5);
    expect(result.byLine.get(0)).toBe('The moon came out');
    expect(result.byLine.get(1)).toBe('To the sea');
    expect(result.byLine.get(2)).toBe('A song of the wind');
    expect(result.byLine.get(3)).toBe('The moon came out (again)');
    expect(result.byLine.get(5)).toBe('Dance until morning');
    expect(result.byLine.has(4)).toBe(false);
    expect(result.byLine.has(6)).toBe(false);
  });

  it('gives a repeated line the translation of its first time when the page has the line once', () => {
    const result = alignTranslation(song, pairs.filter((_, n) => n !== 4));
    expect(result.byLine.get(3)).toBe('The moon came out');
    expect(result.matched).toBe(5);
  });

  it('fits a line the page has out of order when it is near-identical', () => {
    const result = alignTranslation(
      [
        { i: 0, text: '海へ行こう', jp: true, firstIndex: 0 },
        { i: 1, text: '月が出た', jp: true, firstIndex: 1 },
      ],
      [pairs[0], pairs[1]],
    );
    expect(result.matched).toBe(2);
    expect(result.byLine.get(0)).toBe('To the sea');
    expect(result.byLine.get(1)).toBe('The moon came out');
  });

  it('treats katakana and hiragana alike and counts nothing for unrelated pages', () => {
    const kana = alignTranslation([{ i: 0, text: 'ヒカリの道', jp: true, firstIndex: 0 }], [{ jp: 'ひかりの道', en: 'Path of light' }]);
    expect(kana.byLine.get(0)).toBe('Path of light');
    expect(alignTranslation(song, [{ jp: '全然違う言葉', en: 'Something else' }]).matched).toBe(0);
    expect(alignTranslation([], pairs)).toEqual({ byLine: new Map(), matched: 0, total: 0 });
  });

  const lined = (texts: string[]) => texts.map((text, i) => ({ i, text, jp: /[ぁ-んァ-ン一-龯]/.test(text), firstIndex: i }));

  it('a line written another way between two sure ones takes the page line left over there', () => {
    const { byLine } = alignTranslation(lined(['月が出た夜の町', 'きみとふたり歩いた', '海へ行こう朝まで']), [
      { jp: '月が出た夜の町', en: 'A town under the moon' },
      { jp: '君と二人歩いてた', en: 'The two of us walked' },
      { jp: '海へ行こう朝まで', en: 'To the sea until morning' },
    ]);
    expect(byLine.get(1)).toBe('The two of us walked');
  });

  it('but a line the page does not have stays without English, and moves no other line', () => {
    const { byLine } = alignTranslation(lined(['月が出た夜の町', 'らららららら', '海へ行こう朝まで', '星を数えて眠る']), [
      { jp: '月が出た夜の町', en: 'A town under the moon' },
      { jp: '海へ行こう朝まで', en: 'To the sea until morning' },
      { jp: '星を数えて眠る', en: 'Asleep, counting stars' },
    ]);
    expect(byLine.has(1)).toBe(false);
    expect(byLine.get(2)).toBe('To the sea until morning');
    expect(byLine.get(3)).toBe('Asleep, counting stars');
  });

  it('backing vocals in brackets do not matter', () => {
    const { byLine } = alignTranslation(lined(['月が出た (yeah yeah yeah)']), [{ jp: '月が出た', en: 'The moon came out' }]);
    expect(byLine.get(0)).toBe('The moon came out');
  });

  it('normalises width, case, spaces and punctuation', () => {
    expect(normaliseForMatch('ＡＢＣ、 だ！ カナ')).toBe('abcだかな');
    expect(bigramDice('abcd', 'abcd')).toBe(1);
    expect(bigramDice('abcd', 'wxyz')).toBe(0);
    expect(bigramDice('a', 'b')).toBe(0);
  });
});

describe('matching a song to a title', () => {
  const posts = [
    { id: 1, title: 'TWICE &#8211; Fanfare' },
    { id: 2, title: 'TWICE &#8211; Blue Moon Road' },
    { id: 3, title: 'TWICE &#8211; Blue Moon Road (Japanese Ver.)' },
    { id: 4, title: 'TWICE &#8211; Blue Moon Road (Korean Ver.)' },
    { id: 5, title: 'TWICE &#8211; Don&#8217;t Stop &amp; Go' },
  ];

  it('cleans a title', () => {
    expect(cleanSongTitle('TWICE &#8211; Blue Moon Road (Japanese Ver.)', 'TWICE')).toEqual({ title: 'Blue Moon Road', japanese: true });
    expect(cleanSongTitle('Blue Moon Road - Part 2', 'TWICE')).toEqual({ title: 'Blue Moon Road - Part 2', japanese: false });
  });

  it('prefers the Japanese version for a Japanese song, and the original otherwise', () => {
    expect(matchCclPost(posts, 'TWICE', 'Blue Moon Road', true).map((c) => c.item.id)).toEqual([3, 2, 4]);
    expect(matchCclPost(posts, 'TWICE', 'Blue Moon Road', false).map((c) => c.item.id)).toEqual([2, 4, 3]);
    expect(matchCclPost(posts, 'TWICE', 'Blue Moon Road (Japanese ver.)', false)[0].item.id).toBe(3);
  });

  it('matches through entities and punctuation, and finds nothing for an unknown song', () => {
    expect(matchCclPost(posts, 'TWICE', "Don't Stop & Go", false).map((c) => c.item.id)).toEqual([5]);
    expect(matchCclPost(posts, 'TWICE', 'Something Else', false)).toEqual([]);
    expect(matchCclPost(posts, 'TWICE', '', false)).toEqual([]);
  });
});

describe('title forms that should still match', () => {
  const ids = (items: { title: string; alias?: string }[], title: string) =>
    matchSongTitles(items, 'Test Band', title, true).map((c) => c.item.title);

  it('full-width letters, a tilde version note, feat. outside brackets and "and"', () => {
    expect(cleanSongTitle('Ｂｌｕｅ Ｍｏｏｎ　～Japanese ver.～', 'Test Band')).toEqual({ title: 'Blue Moon', japanese: true });
    expect(cleanSongTitle('Blue Moon feat. Somebody', 'Test Band').title).toBe('Blue Moon');
    expect(cleanSongTitle('Blue Moon -JPN ver.-', 'Test Band')).toEqual({ title: 'Blue Moon', japanese: true });
    expect(ids([{ title: 'Sun & Rain' }], 'Sun and Rain')).toEqual(['Sun & Rain']);
  });

  it('a katakana title through its brackets or its address words', () => {
    expect(ids([{ title: 'ブルームーン (Blue Moon)' }], 'Blue Moon')).toHaveLength(1);
    expect(ids([{ title: 'ブルームーン', alias: 'blue moon' }, { title: 'ソーダ', alias: 'green soda' }], 'Blue Moon')).toEqual(['ブルームーン']);
  });
});

describe('newer LyricsTranslate addresses without .html', () => {
  it('lists songs and English translations', () => {
    expect(artistSongLinks('<a href="/en/test-band-blue-moon-lyrics">Blue Moon</a>', 'test-band')).toEqual([
      { title: 'Blue Moon', url: 'https://lyricstranslate.com/en/test-band-blue-moon-lyrics' },
    ]);
    const page = '<a href="/en/test-band-blue-moon-lyrics">English</a><a href="/en/blue-moon-blue-moon">English</a><a href="/en/translations">English</a>';
    expect(translationLinks(page)).toEqual([{ url: 'https://lyricstranslate.com/en/blue-moon-blue-moon', label: 'English' }]);
    // an older link of another song beside it does not hide it
    expect(translationLinks(`${page}<a href="/en/other-song-other.html">English</a>`).map((l) => l.url)).toEqual([
      'https://lyricstranslate.com/en/other-song-other.html',
      'https://lyricstranslate.com/en/blue-moon-blue-moon',
    ]);
  });
});

describe('lines split or joined differently from the page', () => {
  const lines = (...texts: string[]) => texts.map((text, i) => ({ i, text, jp: true, firstIndex: texts.indexOf(text) }));
  const shown = (songLines: ReturnType<typeof lines>, pairs: { jp: string; en: string }[]) => [...alignTranslation(songLines, pairs).byLine].sort((a, b) => a[0] - b[0]);

  it('one page line over two or three song lines is the translation of each', () => {
    const pairs = [{ jp: '青い傘の形をした影がある', en: 'There is a shadow shaped like a blue umbrella' }, { jp: '窓を開ける', en: 'I open the window' }];
    expect(shown(lines('青い傘の形をした', '影がある', '窓を開ける'), pairs)).toEqual([
      [0, pairs[0].en],
      [1, pairs[0].en],
      [2, pairs[1].en],
    ]);
    expect(shown(lines('青い傘の', '形をした', '影がある', '窓を開ける'), pairs)).toEqual([
      [0, pairs[0].en],
      [1, pairs[0].en],
      [2, pairs[0].en],
      [3, pairs[1].en],
    ]);
  });

  it('two page lines in one song line show both', () => {
    const pairs = [{ jp: '青い傘の形をした', en: 'Shaped like a blue umbrella' }, { jp: '影がある', en: 'there is a shadow' }];
    expect(shown(lines('青い傘の形をした影がある'), pairs)).toEqual([[0, 'Shaped like a blue umbrella there is a shadow']]);
  });

  it('three page lines in one song line show all', () => {
    const pairs = [{ jp: '青い傘の', en: 'A blue' }, { jp: '形をした', en: 'umbrella-shaped' }, { jp: '影がある', en: 'shadow' }];
    expect(shown(lines('青い傘の形をした影がある'), pairs)).toEqual([[0, 'A blue umbrella-shaped shadow']]);
  });

  it('a repeat of the two lines takes it again, and neither half takes it alone', () => {
    const pairs = [{ jp: '青い傘の形をした影がある', en: 'A shadow' }];
    const song = lines('青い傘の形をした', '影がある', '青い傘の形をした', '影がある', '青い傘の形をした');
    expect(shown(song, pairs)).toEqual([
      [0, 'A shadow'],
      [1, 'A shadow'],
      [2, 'A shadow'],
      [3, 'A shadow'],
    ]);
  });

  it('shows nothing for a part of a page line it cannot join', () => {
    expect(shown(lines('青い傘の形をした', '遠い町へ行く'), [{ jp: '青い傘の形をした影がある', en: 'A shadow' }])).toEqual([]);
  });

  it('does not join lines with an English line between them', () => {
    const song = [
      { i: 0, text: '青い傘の形をした', jp: true, firstIndex: 0 },
      { i: 1, text: 'la la', jp: false, firstIndex: 1 },
      { i: 2, text: '影がある', jp: true, firstIndex: 2 },
    ];
    expect(alignTranslation(song, [{ jp: '青い傘の形をした影がある', en: 'A shadow' }]).matched).toBe(0);
  });

  it('a stanza with unequal line counts gives no pairs; the others do', () => {
    expect(pairsFromColumns({ japanese: [['あ', 'い'], ['う']], translation: [['A'], ['C']] })).toEqual([{ jp: 'う', en: 'C' }]);
    expect(pairsFromColumns({ japanese: [['あ'], ['い', 'う'], ['え']], translation: [['A'], ['B']] })).toEqual([{ jp: 'あ', en: 'A' }]);
  });
});

describe('a pasted link', () => {
  it('takes https pages of the two sites only', () => {
    expect(parseTranslationUrl(' https://www.lyricstranslate.com/en/blue-moon-test-band.html#x ')).toEqual({
      source: 'lyricstranslate',
      url: 'https://lyricstranslate.com/en/blue-moon-test-band.html',
    });
    expect(parseTranslationUrl('https://colorcodedlyrics.com/2023/05/19/test-band-blue-moon/')).toEqual({ source: 'ccl', slug: 'test-band-blue-moon' });
    expect(parseTranslationUrl('https://colorcodedlyrics.com/?p=123')).toEqual({ source: 'ccl', postId: 123 });
  });

  it.each([
    'http://lyricstranslate.com/en/x',
    'https://lyricstranslate.com.example.test/en/x',
    'https://example.test/https://lyricstranslate.com/en/x',
    'https://user@lyricstranslate.com/en/x',
    'https://lyricstranslate.com:8443/en/x',
    'https://lyricstranslate.com/',
    'https://colorcodedlyrics.com/2023/05/',
    'lyricstranslate.com/en/x',
    'see https://lyricstranslate.com/en/x',
  ])('refuses %s', (link) => {
    expect(parseTranslationUrl(link)).toBeNull();
  });
});
