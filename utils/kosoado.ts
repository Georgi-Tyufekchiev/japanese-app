/**
 * The こ・そ・あ・ど words and personal pronouns, for the table in the Words tab. Hand-written: the
 * system is a pattern (こ near me, そ near you, あ far from both, ど which?) that a word list doesn't show.
 */

export interface KosoadoForm {
  /** As written (all kana). */
  text: string;
  meaning: string;
}

export interface KosoadoRow {
  label: string;
  note: string;
  /** こ, そ, あ, ど in that order. */
  forms: [KosoadoForm, KosoadoForm, KosoadoForm, KosoadoForm];
}

export const KOSOADO_COLUMNS = [
  { head: 'こ', meaning: 'near me' },
  { head: 'そ', meaning: 'near you' },
  { head: 'あ', meaning: 'over there' },
  { head: 'ど', meaning: 'which?' },
] as const;

const f = (text: string, meaning: string): KosoadoForm => ({ text, meaning });

export const KOSOADO: readonly KosoadoRow[] = [
  {
    label: 'Thing',
    note: 'Stands alone: これは何[なん]ですか (what is this?). Side by side, こ is near you both, そ a bit far, あ far. それ and そこ can also point to what was just said.',
    forms: [f('これ', 'this one'), f('それ', 'that one'), f('あれ', 'that one over there'), f('どれ', 'which one')],
  },
  {
    label: '+ noun',
    note: 'Always before a noun: この本[ほん] (this book), どの人[ひと] (which person).',
    forms: [f('この', 'this …'), f('その', 'that …'), f('あの', 'that … over there'), f('どの', 'which …')],
  },
  {
    label: 'Place',
    note: 'ここ is where I am; そこ where you are; あそこ away from us both.',
    forms: [f('ここ', 'here'), f('そこ', 'there'), f('あそこ', 'over there'), f('どこ', 'where')],
  },
  {
    label: 'Direction (polite)',
    note: 'Also a polite way to say this place or this person: こちらは田[た]中[なか]さんです (this is Mr Tanaka). どちら: which of two.',
    forms: [f('こちら', 'this way'), f('そちら', 'that way'), f('あちら', 'that way over there'), f('どちら', 'which way / which of two')],
  },
  {
    label: 'Direction (casual)',
    note: 'Casual versions of こちら etc.: どっちがいい? (which one is better?).',
    forms: [f('こっち', 'this way'), f('そっち', 'that way'), f('あっち', 'over there'), f('どっち', 'which way / which')],
  },
  {
    label: 'Kind',
    note: 'Before a noun: こんな本[ほん] (this kind of book), どんな人[ひと] (what kind of person).',
    forms: [f('こんな', 'this kind of'), f('そんな', 'that kind of'), f('あんな', 'that kind of (over there)'), f('どんな', 'what kind of')],
  },
  {
    label: 'Manner',
    note: 'With verbs: こう書[か]く (write it like this), どうしますか (what will you do?).',
    forms: [f('こう', 'like this'), f('そう', 'like that'), f('ああ', 'like that (over there)'), f('どう', 'how')],
  },
];

export interface Pronoun {
  /** As usually written. */
  text: string;
  reading: string;
  meaning: string;
  note: string;
}

export const PRONOUNS: readonly Pronoun[] = [
  { text: '私', reading: 'わたし', meaning: 'I', note: 'Neutral and polite; anyone can use it.' },
  { text: '私', reading: 'わたくし', meaning: 'I (formal)', note: 'Very polite: business and ceremonies.' },
  { text: '僕', reading: 'ぼく', meaning: 'I (boys, men)', note: 'Casual and soft.' },
  { text: '俺', reading: 'おれ', meaning: 'I (men, rough)', note: 'Very casual, with friends.' },
  { text: 'あなた', reading: 'あなた', meaning: 'you', note: 'Often sounds distant; Japanese prefers the name + さん.' },
  { text: '君', reading: 'きみ', meaning: 'you (to a junior)', note: 'To someone younger or close; can sound condescending.' },
  { text: '彼', reading: 'かれ', meaning: 'he; boyfriend', note: 'Also "my boyfriend".' },
  { text: '彼女', reading: 'かのじょ', meaning: 'she; girlfriend', note: 'Also "my girlfriend".' },
  { text: '私たち', reading: 'わたしたち', meaning: 'we', note: 'たち makes a plural of people: 子供[こども]たち (children).' },
  { text: '彼ら', reading: 'かれら', meaning: 'they', note: 'A group of people (mixed or men).' },
  { text: '自分', reading: 'じぶん', meaning: 'oneself', note: '自分[じぶん]で: by oneself.' },
  { text: '誰', reading: 'だれ', meaning: 'who', note: 'Polite: どなた.' },
];
