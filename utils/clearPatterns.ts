import type { SongPiece } from './reelsFeed';

/**
 * Which finds of a grammar pattern in a song really are what its lesson teaches (docs/songs.md 13.9). The finder
 * (`findPattern`) goes by the look of the words, and songs are full of look-alikes: いつと聞けない is not と "and", どんな私でも
 * not でも "or something", 知って欲しい not が欲しい. Every pattern here was read over the learner's 74 songs; one that is not in the
 * table is not shown, and neither is an unclear find: better no line than a wrong one.
 */

/** One find: the pieces next to each other that the pattern is in, and the pieces before and after (undefined at an end). */
export interface Find {
  at: readonly SongPiece[];
  before: SongPiece | undefined;
  after: SongPiece | undefined;
}

type Clear = (find: Find) => boolean;

const text = (p: SongPiece | undefined): string => p?.surface ?? '';
const all = (f: Find): string => f.at.map(text).join('');
const base = (p: SongPiece | undefined): string => p?.base?.map((b) => b.text).join('') ?? '';
/** A word that is no verb or adjective, right beside the find. */
const noun = (p: SongPiece | undefined): boolean => p?.kind === 'word' && !p.predicate && !p.adverb && !p.form;
const verb = (p: SongPiece | undefined): boolean => !!p?.predicate && /[うくぐすつぬぶむる]$/.test(base(p) || text(p));
const COUNTED = /^[一二三四五六七八九十百千何0-9０-９]/;

const yes: Clear = () => true;
/** Two pieces that belong together (わかる + はず), not cut by the end of a line. */
const joined: Clear = (f) => f.at.length > 1;
const ends =
  (pattern: RegExp): Clear =>
  (f) =>
    pattern.test(all(f));

const CLEAR: Readonly<Record<string, Clear>> = {
  'wa-topic': (f) => all(f) === 'は' && noun(f.before),
  'mo-also': (f) => all(f) === 'も' && noun(f.before) && !COUNTED.test(text(f.before)),
  'no-possessive': (f) => all(f) === 'の' && noun(f.before) && f.after?.kind === 'word' && !f.after.predicate, // 偽りのない: the の of が
  'ka-question': (f) => (verb(f.before) || /ます$|です$/.test(text(f.before))) && (!f.after || f.after.kind === 'punct'),
  desu: (f) => noun(f.before),
  janai: (f) => noun(f.before),
  'kore-sore': (f) => !/^(?:以上|なり)/.test(text(f.after)),
  'koko-soko': yes,
  'ni-target': (f) => all(f) === 'に' && noun(f.before) && f.after?.kind === 'word',
  'to-and': (f) => all(f) === 'と' && noun(f.before) && noun(f.after),
  'kara-made': (f) => joined(f) && /(?:から|まで)$/.test(all(f)) && noun(f.at[0]),
  'ne-yo': (f) => f.before !== undefined && f.before.kind !== 'punct',
  masu: yes,
  'he-direction': (f) => all(f) === 'へ' && noun(f.before) && text(f.after) !== 'の',
  'qword-mo': joined,
  'wo-object': (f) => all(f) === 'を' && noun(f.before),
  'de-place': (f) => all(f) === 'で' && noun(f.before) && f.after?.kind === 'word' && !/^(?:い|居)/.test(text(f.after)) && !/(?:人|り|みんな|まま|自分)$/.test(text(f.before)),
  masenka: yes,
  'wo-suru': joined,
  giving: ends(/^(?:あげ|くれ|もら)/),
  'mou-mada': (f) => f.after?.kind === 'word' && !/^(?:一|1|１|少し|すこし|ちょっと)/.test(text(f.after)),
  adjectives: (f) => f.at.length === 1 && !f.at[0].form && /[いな]$/.test(all(f)) && noun(f.after),
  kedo: (f) => f.before !== undefined && f.before.kind !== 'punct',
  'ga-subject': (f) => all(f) === 'が' && noun(f.before),
  'kara-node': joined,
  doushite: yes,
  'yoku-zenzen': yes,
  'aru-iru': (f) => /^(?:いる|いた|いない|ある|あった|あります|います)$/.test(all(f)) && /^[がにも]$/.test(text(f.before)),
  'ya-nado': (f) => (noun(f.before) && noun(f.after)) || text(f.at[0]) === 'など',
  'position-words': (f) => joined(f) && noun(f.before),
  dake: (f) => noun(f.before) || verb(f.before),
  duration: joined,
  'yori-comparison': (f) => noun(f.before),
  superlative: joined,
  'qword-ka': yes,
  'doko-ka': yes,
  tai: yes,
  hoshii: (f) => text(f.before) === 'が',
  'te-form': (f) => /[てで]$/.test(all(f)) && verb(f.at[0]),
  'te-iru': (f) => verb(f.at[0]),
  'te-mo-ii': yes,
  'dou-yatte': yes,
  nakereba: yes,
  nakanaka: yes,
  naru: yes,
  tari: yes,
  'nai-ta': (f) => /(?:た|だ|ない)$/.test(all(f)) && verb(f.at[0]),
  'no-question': yes,
  deshou: yes,
  'to-omou': joined,
  'to-iu': joined,
  'nai-to': joined,
  'noun-modification': (f) => f.at.length === 2 && noun(f.at[1]) && verb(f.at[0]) && !f.at[1].patterns?.includes('kore-sore') && !/^(?:よう|もう|ため|為|わけ|はず)/.test(text(f.at[1])),
  toki: joined,
  'to-conditional': (f) => joined(f) && /[うくぐすつぬぶむる]$/.test(text(f.at[0])),
  'te-giving': yes,
  tara: yes,
  temo: yes,
  moshi: yes,
  'n-desu': (f) => f.before !== undefined && f.before.kind !== 'punct',
  // いられない, 伝えられる: can or is done? Only the ones with one meaning.
  potential: (f) => !f.at.some((p) => p.patterns?.includes('passive')),
  passive: (f) => !/られ/.test(all(f)),
  nagara: yes,
  'te-shimau': yes,
  'te-oku': yes,
  'te-aru': yes,
  volitional: yes,
  kamoshirenai: yes,
  command: (f) => !/(?:ちゃえ|じゃえ|わせ)$/.test(all(f)),
  'to-iu-called': joined,
  ba: ends(/ば$/),
  nara: yes,
  // "so that": after can and not. ほぐすように is "as if".
  'you-ni': (f) => joined(f) && /Negative|Potential/.test(f.at[0].form ?? ''),
  'you-ni-naru': yes,
  'no-nominal': (f) => verb(f.before) || verb(f.at[0]),
  'te-miru': yes,
  'tame-ni': ends(/に$/),
  'sou-looks': yes,
  'te-kuru': yes,
  sugiru: yes,
  noni: (f) => !/いい$/.test(text(f.before)) && !/^いい/.test(all(f)),
  bakari: yes,
  hazu: joined,
  causative: (f) => !/合わせ/.test(all(f)),
};

/** The clear finds of a pattern in a line, as the places (from, to) of their pieces. */
export function clearFinds(patternId: string, pieces: readonly SongPiece[]): { from: number; to: number }[] {
  const clear = CLEAR[patternId];
  if (!clear) return [];
  const out: { from: number; to: number }[] = [];
  for (let i = 0; i < pieces.length; i++) {
    if (!pieces[i].patterns?.includes(patternId)) continue;
    const from = i;
    while (pieces[i + 1]?.patterns?.includes(patternId)) i++;
    if (clear({ at: pieces.slice(from, i + 1), before: pieces[from - 1], after: pieces[i + 1] })) out.push({ from, to: i });
  }
  return out;
}
