import { getPattern } from './grammarPatterns';
import type { SongPiece } from './reelsFeed';

/**
 * The small labels under a phrase of the breakdown (docs/songs.md 11.10): one for each particle and each ending, in the
 * order they are sung, always the same word or two for the same thing ("は topic", "た past", "に where"). What a label
 * leads to is the grammar behind it. Pure.
 */
export interface Tag {
  /** The particle or the ending: "に", "ない". */
  text: string;
  says: string;
  /** The pattern a tap opens; null: only named here. */
  patternId: string | null;
}

/** Every step of `utils/deinflect.ts` a song's word has, by its name before the colon; null: nothing to say. */
const STEPS: Readonly<Record<string, readonly [text: string, says: string, patternId: string | null] | null>> = {
  Negative: ['ない', 'not', 'nai-ta'],
  'Polite negative': ['ません', 'not', 'masu'],
  'Polite past negative': ['ませんでした', 'was not', 'masu'],
  Past: ['た', 'past', 'nai-ta'],
  'Polite past': ['ました', 'past', 'masu'],
  Polite: ['ます', 'polite', 'masu'],
  'Want to': ['たい', 'want to', 'tai'],
  'Potential (can)': ['〜える', 'can', 'potential'],
  'Potential (can, ら dropped)': ['〜れる', 'can', 'potential'],
  'Potential / passive': ['〜られる', 'can', 'potential'],
  Passive: ['〜れる', 'is done to', 'passive'],
  'Causative (make / let)': ['〜せる', 'make / let', 'causative'],
  'Made to (causative passive)': ['〜せられる', 'is made to', 'causative-passive'],
  Command: ['〜え / 〜ろ', 'do it', 'command'],
  "Let's / I'll": ['〜よう', "let's / I'll", 'volitional'],
  "Let's / I'll, う dropped (casual)": ['〜よ', "let's / I'll", 'volitional'],
  "Let's (polite)": ['ましょう', "let's", 'masenka'],
  Becomes: ['〜になる', 'become', 'naru'],
  'Adverb (く)': ['く', 'how', 'adjectives'],
  'て-form': ['て', 'and', 'te-form'],
  // 思い出し: no ending to name
  'ます-stem': null,
  ている: ['ている', 'ongoing', 'te-iru'],
  てる: ['てる', 'ongoing', 'te-iru'],
  てある: ['てある', 'left so', 'te-aru'],
  てしまう: ['てしまう', 'end up', 'te-shimau'],
  ちゃう: ['ちゃう', 'end up', 'te-shimau'],
  ちまう: ['ちまう', 'end up', 'te-shimau'],
  ておく: ['ておく', 'in advance', 'te-oku'],
  とく: ['とく', 'in advance', 'te-oku'],
  てみる: ['てみる', 'try', 'te-miru'],
  てくる: ['てくる', 'comes', 'te-kuru'],
  ていく: ['ていく', 'goes on', 'te-iku'],
  てく: ['てく', 'goes on', 'te-iku'],
  てもらう: ['てもらう', 'have someone', 'te-giving'],
  てくれる: ['てくれる', 'for me', 'te-giving'],
  てあげる: ['てあげる', 'for someone', 'te-giving'],
  てほしい: ['てほしい', 'want someone to', 'te-hoshii'],
  てください: ['てください', 'please', 'te-kudasai'],
  てもいい: ['てもいい', 'may', 'te-mo-ii'],
  てはいけない: ['てはいけない', 'must not', 'te-wa-ikenai'],
  ても: ['ても', 'even if', 'temo'],
  たって: ['たって', 'even if', 'temo'],
  ちゃ: ['ちゃ', 'if', null],
  たら: ['たら', 'if / when', 'tara'],
  ば: ['ば', 'if', 'ba'],
  なら: ['なら', 'if', 'nara'],
  たり: ['たり', 'and such', 'tari'],
  ながら: ['ながら', 'while', 'nagara'],
  なければならない: ['なければならない', 'must', 'nakereba'],
  なきゃ: ['なきゃ', 'must', 'nakereba'],
  なくちゃ: ['なくちゃ', 'must', 'nakereba'],
  なさい: ['なさい', 'do it', 'command'],
  ずに: ['ずに', 'without', 'zuni'],
  ず: ['ず', 'without', 'zuni'],
  ぬ: ['ぬ', 'not', 'nu-negative'],
  ん: ['ん', 'not', 'nai-ta'],
  ねえ: ['ねえ', 'not', 'nai-ta'],
  すぎる: ['すぎる', 'too much', 'sugiru'],
  やすい: ['やすい', 'easy to', 'yasui-nikui'],
  にくい: ['にくい', 'hard to', 'yasui-nikui'],
  そう: ['そう', 'looks like', 'sou-looks'],
  さ: ['さ', '-ness', 'adjectives'],
  くって: ['くって', 'and', 'te-form'],
  で: ['で', 'and', 'adjectives'],
  に: ['に', 'how', 'adjectives'],
  だ: ['だ', 'is', 'desu'],
  // 素直な心: な belongs to the word.
  な: null,
  // Casual, old and Kansai forms: the same words as for the plain ones.
  りゃ: ['りゃ', 'if', 'ba'],
  りゃあ: ['りゃあ', 'if', 'ba'],
  や: ['や', 'if', 'ba'],
  やあ: ['やあ', 'if', 'ba'],
  てっ: ['てっ', 'ongoing', 'te-iru'],
  てらっしゃる: ['てらっしゃる', 'ongoing', 'te-iru'],
  てはる: ['てはる', 'ongoing', 'te-iru'],
  とる: ['とる', 'ongoing', 'te-iru'],
  とう: ['とう', 'ongoing', 'te-iru'],
  よる: ['よる', 'ongoing', 'te-iru'],
  んない: ['んない', 'not', 'nai-ta'],
  へん: ['へん', 'not', 'nai-ta'],
  ざる: ['ざる', 'not', null],
  ざるを得ない: ['ざるを得ない', "can't help but", null],
  す: ['す', 'make / let', 'causative'],
  たろう: ['たろう', 'probably', 'deshou'],
  かろう: ['かろう', 'probably', 'deshou'],
  かってん: ['かってん', 'past', null],
  といで: ['といで', 'come', null],
  みてえ: ['みてえ', 'seems like', 'mitai'],
  みてー: ['みてー', 'seems like', 'mitai'],
  みてぇ: ['みてぇ', 'seems like', 'mitai'],
  やがる: ['やがる', 'rough', null],
  はる: ['はる', 'respect', null],
  う: ['う', 'how', 'adjectives'],
  っ: ['っ', 'how …', null],
  き: null,
};
/** 痛え: a rough い-adjective, nothing it adds. */
const ROUGH_ADJECTIVE = /: an い-adjective \(/;

const known = (patternId: string | null): string | null => (patternId !== null && getPattern(patternId) ? patternId : null);
export const tag = (text: string, says: string, patternId: string | null = null): Tag => ({ text, says, patternId: known(patternId) });

export const stepsOf = (form: string | undefined): string[] => (form ? form.split(' · ') : []);
const nameOf = (step: string): string => (Object.hasOwn(STEPS, step) ? step : step.split(':')[0]);
/** Has the breakdown a label for this step, or a reason to have none? A test asks it of every step there is. */
export const knowsStep = (step: string): boolean => Object.hasOwn(STEPS, nameOf(step)) || ROUGH_ADJECTIVE.test(step);

/** The endings of a word. て, で count only at its end: before いる or しまう they are part of that. */
export function formTags(form: string | undefined): Tag[] {
  const steps = stepsOf(form);
  return steps.flatMap((step, n) => {
    const found = ROUGH_ADJECTIVE.test(step) ? null : STEPS[nameOf(step)];
    if (!found || (n < steps.length - 1 && /^(?:て-form|で)$/.test(nameOf(step)))) return [];
    return [tag(...found)];
  });
}

/** What に, で, と and the rest tell about the verb (`particleSays`), as a label: always the question the phrase answers. */
const TELLS: Readonly<Record<string, string>> = {
  'says who does it': 'by whom',
  'says what with': 'with what',
  'what it becomes': 'becomes',
  'what it turns or goes into': 'into what',
  'what it is full of': 'full of what',
  'what it sounds like': 'sounds like',
  'what it looks like': 'looks like',
  'says what is fine': 'fine with',
};
export const tellsLabel = (tells: string): string => TELLS[tells] ?? tells.replace(/^says /, '');

/** Particles and little words after a word, with the pattern they are (`patterns` of the piece says it when it has one). */
const AFTER: Readonly<Record<string, readonly [says: string, patternId: string | null]>> = {
  は: ['topic', 'wa-topic'],
  が: ['subject', 'ga-subject'],
  を: ['object', 'wo-object'],
  に: ['to / at', 'ni-target'],
  で: ['at / with', 'de-place'],
  へ: ['where to', 'he-direction'],
  と: ['with / and', 'to-and'],
  も: ['too', 'mo-also'],
  の: ['of', 'no-possessive'],
  や: ['and', 'ya-nado'],
  から: ['from', 'kara-made'],
  まで: ['until', 'kara-made'],
  より: ['than', 'yori-comparison'],
  よりも: ['than', 'yori-comparison'],
  だけ: ['only', 'dake'],
  ばかり: ['nothing but', 'bakari'],
  ほど: ['so much that', null],
  くらい: ['about as', null],
  ぐらい: ['about as', null],
  かも: ['might', 'kamoshirenai'],
  ずつ: ['each', null],
  さえ: ['even', null],
  でさえ: ['even', null],
  すら: ['even', null],
  でも: ['even', 'temo'],
  だって: ['even', 'temo'],
  なら: ['if', 'nara'],
  とか: ['and such', null],
  など: ['and such', 'ya-nado'],
  なんて: ['such a thing as', 'nante'],
  か: ['question', 'ka-question'],
  かな: ['I wonder', null],
  ね: ['right?', 'ne-yo'],
  よね: ['right?', 'ne-yo'],
  じゃん: ['right?', null],
  よ: ['emphasis', 'ne-yo'],
  わ: ['emphasis', null],
  さ: ['emphasis', null],
  な: ['emphasis', null],
  だ: ['is', 'desu'],
  だった: ['was', 'desu'],
  です: ['is', 'desu'],
  じゃない: ['is not', 'janai'],
  // では
  じゃ: ['at / with', 'de-place'],
  だろう: ['probably', 'deshou'],
  でしょう: ['right? / probably', 'deshou'],
  んでしょ: ['right?', 'deshou'],
  んでしょう: ['right?', 'deshou'],
  んだ: ['explains', 'n-desu'],
  なんだ: ['explains', 'n-desu'],
  なのだ: ['explains', 'n-desu'],
  もん: ['because', null],
  だから: ['because', 'kara-node'],
  ので: ['because', 'kara-node'],
  のに: ['although', 'noni'],
  けど: ['but', 'kedo'],
  し: ['and so', 'shi'],
  って: ['quote', 'tte'],
  て: ['quote', 'tte'],
  みたい: ['seems like', 'mitai'],
  らしい: ['true to', 'rashii'],
  のように: ['like', 'no-you-ni'],
  まま: ['as it is', 'mama'],
  はず: ['should', 'hazu'],
  つもり: ['plan to', 'tsumori'],
  かもしれない: ['might', 'kamoshirenai'],
  ほしい: ['want', 'hoshii'],
  欲しい: ['want', 'te-hoshii'],
};
/** The particles among the labels: the ones above also hold the copula and whole expressions. */
const PARTICLES: ReadonlySet<string> = new Set('は が を に で へ と も の や か ね よ わ さ な ぞ ぜ し って じゃ から まで より よりも だけ しか こそ ばかり ほど くらい ぐらい ずつ さえ でさえ すら でも だって なら とか など なんて かな よね のに ので けど けれど けれども'.split(' '));
export const isParticle = (text: string): boolean => PARTICLES.has(text);

/** Two particles in one piece: each has its own label. */
const TWO: Readonly<Record<string, readonly [string, string]>> = { には: ['に', 'は'], では: ['で', 'は'], とは: ['と', 'は'], にも: ['に', 'も'], へと: ['へ', 'と'] };

export interface AfterPlace {
  /** The piece before it. */
  before: SongPiece | undefined;
  /** It stands right after a noun. */
  noun: boolean;
  /** What ように says here: "so that", "as if". */
  manner: string | null;
  /** A question word before it: "no matter what". */
  matter: string | null;
  /** お茶でも飲もう */
  offers: boolean;
  /** The clause has a verb after it. */
  goesOn: boolean;
  /** 君の帰る場所: the の stands for が. */
  does?: boolean;
  /** The little word after it. */
  next?: string;
  /** The clause ends with it. */
  ends?: boolean;
}

/** The labels of one particle or little word after a word. */
export function afterTags(piece: SongPiece, place: AfterPlace): Tag[] {
  const { surface } = piece;
  const { before, noun } = place;
  const ids = piece.patterns ?? [];
  const steps = stepsOf(before?.form);
  const last = steps.at(-1) ?? '';
  if (place.matter) return [tag(surface, place.matter, 'temo')];
  if (surface === 'の') {
    // 明日への, 私だけの
    if (/^(?:と|へ|から|まで|だけ|まま|ばかり)$/.test(before?.surface ?? '') && !place.next) return one('の');
    if (ids.includes('no-question')) return [tag('の', 'question', 'no-question')];
    if (ids.includes('no-nominal')) return [tag('の', 'makes a noun', 'no-nominal')];
    // 進むの: after a verb it is no "of"
    if (ids.includes('n-desu') || (!noun && !place.does)) return place.next && /^(?:は|が|を|も|に)$/.test(place.next) ? [tag('の', 'makes a noun', 'no-nominal')] : [tag('の', 'explains', 'n-desu')];
    return place.does ? [tag('の', 'subject', 'no-possessive')] : one('の');
  }
  // どこへと: the と adds nothing
  if (surface === 'と' && before?.surface === 'へ') return [];
  if (surface === 'な' && /^(?:みたい|ばかり)$/.test(before?.surface ?? '') && place.next !== 'のに') return [];
  if (surface === 'に' && /(?:通り|みたい)$/.test(before?.surface ?? '')) return [tag('に', 'how', 'adjectives')];
  // 遠くまで
  if (surface === 'まで' && last.startsWith('Adverb')) return [tag('まで', 'how far', 'kara-made')];
  if (surface === 'ばかり' && last === 'Past') return [tag('ばかり', 'just now', 'bakari')];
  if (surface === 'から' && !noun) return /^て-form/.test(last) ? [tag('から', 'after', 'te-kara')] : [tag('から', 'because', 'kara-node')];
  if (surface === 'と' && ids.some((id) => id === 'to-conditional')) return [tag('と', 'if / when', 'to-conditional')];
  if (surface === 'と' && !noun) return [tag('と', 'quote', ids.find((id) => id.startsWith('to-') && id !== 'to-and') ?? null)];
  // 躍るくらい
  if (/^[くぐ]らい$/.test(surface) && !noun) return [tag(surface, 'so much that')];
  // ドキドキって
  if (surface === 'って' && /^(..+)\1$/.test(before?.surface ?? '')) return [tag('って', 'like', 'tte')];
  if (surface === 'って' && noun) return [tag('って', 'topic', 'tte')];
  // 見ないで: one thing with the ない before it
  if (surface === 'で' && last === 'Negative') return [tag('で', place.goesOn ? 'without' : "don't", place.goesOn ? 'naide' : 'naide-kudasai')];
  // 誰も, 何も with a "not": "not anyone"
  if (/^に?も$/.test(surface) && (ids.includes('qword-mo') || /^(?:誰|だれ|何|なに|どこ)$/.test(before?.surface ?? ''))) return [...(surface === 'にも' ? one('に') : []), tag('も', 'any', 'qword-mo')];
  if (Object.hasOwn(TWO, surface) && !place.manner) return TWO[surface].flatMap((s, n) => (surface === 'へと' && n === 1 ? [] : one(s)));
  // こんなにも
  if (surface === 'も' && /^[こそあ]んなに$/.test(before?.surface ?? '')) return [tag('も', 'emphasis')];
  if (surface === 'でも' && place.offers) return [tag('でも', 'or something', 'demo-example')];
  if (surface === 'な' && !place.ends && (noun || /^(?:のに|の|んだ)$/.test(place.next ?? ''))) return [tag('な', 'is', null)];
  if (surface === 'ように') return [tag('ように', place.manner ?? 'like', 'you-ni')];
  if (surface === 'かもしれない') return one(surface);
  if (piece.kind === 'word' && !Object.hasOwn(AFTER, surface)) {
    // らしく, みたいな: the word, then its own form.
    const base = (piece.base ?? []).map((p) => p.text).join('');
    if (Object.hasOwn(AFTER, base)) return [...one(base), ...formTags(piece.form)];
  }
  if (Object.hasOwn(AFTER, surface)) return one(surface);
  const says = piece.gloss?.split(/ \/ |; /)[0];
  return says ? [tag(surface, says, ids[0] ?? null)] : [];

  function one(text: string): Tag[] {
    return [tag(text, ...AFTER[text])];
  }
}
