import type { TextProbe } from '@/utils/referenceProbe';

/**
 * Connectors: a reference page in the Lessons tab (reminders, not lessons), beside Making questions. Sentence starters
 * (そして, それで, ところで…) and the endings that join clauses (て, から／ので, けど…), which point to their grammar
 * patterns. Hand-written, in ruby bracket syntax (utils/ruby.ts); real sentences come from the corpus and the learner's
 * saved lines (services/db/grammar.ts).
 *
 * Of the starters, ところで and つまり are new entries in the breakdown's grammar table (utils/grammar.ts), so it labels them
 * connectors. A table entry wins over the dictionary word wherever its text appears, so the others stay out of it:
 * また ("again"), それに / それで (それ + に / で), ですから (です + から) and なのに (な + のに) would be mislabelled
 * mid-sentence, and it would hide what the から／ので and のに patterns detect. They are found by their `probe`.
 * (けれども was already a particle there.)
 */

export interface SentenceStarter {
  text: string;
  meaning: string;
  note: string;
  /** Two short sentences: the starter opens the second. */
  example: { ja: string; en: string };
  probe: TextProbe;
}

/** A group of starters that do the same job. */
export interface StarterGroup {
  title: string;
  starters: readonly SentenceStarter[];
}

const starter = (text: string, meaning: string, note: string, example: { ja: string; en: string }, forms: string[] = [text]): SentenceStarter => ({
  text,
  meaning,
  note,
  example,
  probe: { search: forms, forms, at: 'start' },
});

export const STARTER_GROUPS: readonly StarterGroup[] = [
  {
    title: 'Adding on',
    starters: [
      starter('そして', 'and, and then', 'A neutral “and”: the next thing in a sequence, or one more point.', {
        ja: '朝[あさ]ご飯[はん]を食[た]べました。そして、学校[がっこう]へ行[い]きました。',
        en: 'I ate breakfast. And then I went to school.',
      }),
      starter('それから', 'after that, and then', 'Time order, or “and what else”: the next item in a list.', {
        ja: '宿題[しゅくだい]をします。それから、寝[ね]ます。',
        en: 'I will do my homework. After that, I will sleep.',
      }),
      starter('それに', 'besides, on top of that', 'Adds another reason in the same direction as the first.', {
        ja: 'この店[みせ]は安[やす]いです。それに、おいしいです。',
        en: 'This shop is cheap. And besides, it is good.',
      }),
      starter('また', 'also, again', 'Adds a point (また、…) or repeats: また明日[あした].', {
        ja: '私[わたし]は英語[えいご]を勉強[べんきょう]しています。また、日本語[にほんご]も勉強[べんきょう]しています。',
        en: 'I am studying English. I am also studying Japanese.',
      }),
    ],
  },
  {
    title: 'So, because',
    starters: [
      starter('だから', 'so, that is why', 'The reason comes in the sentence before. Plain and direct.', {
        ja: '雨[あめ]でした。だから、行[い]きませんでした。',
        en: 'It rained. So I did not go.',
      }),
      starter('ですから', 'so, that is why (polite)', 'だから made polite.', {
        ja: '今日[きょう]は休[やす]みです。ですから、会社[かいしゃ]は開[あ]いていません。',
        en: 'Today is a holiday. So the office is not open.',
      }),
      starter('それで', 'so, and then', 'What came of the last sentence. Spoken, それで? asks “and then what?”.', {
        ja: '道[みち]が込[こ]んでいました。それで、遅[おく]れました。',
        en: 'The road was crowded. So I was late.',
      }),
      starter('だって', 'but, because (casual)', 'An excuse or a protest, among friends: だって、眠[ねむ]いんだもん.', {
        ja: 'どうして来[こ]なかったの？ だって、忙[いそが]しかったんだもん。',
        en: 'Why didn’t you come? Because I was busy!',
      }),
    ],
  },
  {
    title: 'But',
    starters: [
      starter('しかし', 'however', 'The formal, written “but”.', {
        ja: '日本語[にほんご]は難[むずか]しいです。しかし、おもしろいです。',
        en: 'Japanese is difficult. However, it is interesting.',
      }),
      starter('でも', 'but', 'The everyday, spoken “but”. Also after a noun, as another choice: 木曜日[もくようび]でもいいですか (would Thursday do?).', {
        ja: '疲[つか]れました。でも、楽[たの]しかったです。',
        en: 'I was tired. But it was fun.',
      }),
      starter('けれども', 'but, however', 'Softer than しかし. Shortened to けれど, けど in speech, where it usually ends the first clause.', {
        ja: '行[い]きたいです。けれども、時間[じかん]がありません。',
        en: 'I want to go. But I have no time.',
      }, ['けれども', 'けれど']),
      starter('なのに', 'even so, and yet', 'The result is not what you would expect; often surprise or a complaint.', {
        ja: '一生懸命[いっしょうけんめい]勉強[べんきょう]しました。なのに、試験[しけん]に落[お]ちました。',
        en: 'I studied hard. And yet I failed the exam.',
      }),
    ],
  },
  {
    title: 'Changing course',
    starters: [
      starter('ところで', 'by the way', 'Changes the subject, often to something that has just come to mind.', {
        ja: '今日[きょう]は寒[さむ]いですね。ところで、お兄[にい]さんは元気[げんき]ですか。',
        en: 'It is cold today. By the way, how is your brother?',
      }),
      starter('つまり', 'in other words, that is', 'Says the same thing again, plainer, or sums up.', {
        ja: '彼[かれ]は母[はは]の弟[おとうと]です。つまり、私[わたし]のおじです。',
        en: 'He is my mother’s younger brother. In other words, my uncle.',
      }),
    ],
  },
];

/** Every starter, in page order. */
export const STARTERS: readonly SentenceStarter[] = STARTER_GROUPS.flatMap((group) => group.starters);

/** The starters that are also entries of the breakdown's grammar table (utils/grammar.ts); the rest are found by probe only. */
export const STARTERS_IN_GRAMMAR_TABLE: readonly string[] = ['そして', 'それから', 'しかし', 'だから', 'でも', 'だって', 'ところで', 'つまり'];

/** An ending or particle that joins two clauses, with the grammar pattern that teaches it. */
export interface ClauseConnector {
  head: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  patternId: string;
}

export const CLAUSE_CONNECTORS: readonly ClauseConnector[] = [
  {
    head: 'て',
    meaning: 'and (then), and so',
    note: 'The て-form links actions in order and gives a reason or means. The tense is on the last verb only.',
    example: { ja: '朝[あさ]起[お]きて、顔[かお]を洗[あら]います。', en: 'I get up and wash my face.' },
    patternId: 'te-form',
  },
  {
    head: 'ながら',
    meaning: 'while',
    note: 'Two actions by the same person at once; the main one comes last.',
    example: { ja: '音楽[おんがく]を聞[き]きながら、勉強[べんきょう]します。', en: 'I study while listening to music.' },
    patternId: 'nagara',
  },
  {
    head: 'し',
    meaning: 'and what is more',
    note: 'Lists reasons, each one adding to the case: 安[やす]いし、おいしいし…',
    example: { ja: '安[やす]いし、おいしいし、よく行[い]きます。', en: 'It is cheap and good, so I go often.' },
    patternId: 'shi',
  },
  {
    head: 'から／ので',
    meaning: 'because, so',
    note: 'The reason comes first. から is direct and can end a sentence; ので is softer, for a polite explanation. A noun or な-adjective takes な before ので: 休[やす]みなので.',
    example: { ja: '疲[つか]れましたから、寝[ね]ます。', en: 'I am tired, so I will sleep.' },
    patternId: 'kara-node',
  },
  {
    head: 'けど',
    meaning: 'but, and',
    note: 'けど / けれど / が: a contrast, or a soft lead-in (すみませんけど…). Casual to polite in that order.',
    example: { ja: '行[い]きたいけど、時間[じかん]がありません。', en: 'I want to go, but I have no time.' },
    patternId: 'kedo',
  },
  {
    head: 'のに',
    meaning: 'although, even though',
    note: 'The second part is not what you would expect from the first; no commands or invitations after it. A noun or な-adjective takes な: 休[やす]みなのに.',
    example: { ja: '勉強[べんきょう]したのに、わかりませんでした。', en: 'Even though I studied, I did not understand.' },
    patternId: 'noni',
  },
  {
    head: 'ても',
    meaning: 'even if',
    note: 'て-form + も: it does not change the result. い-adjective: 高[たか]くても; noun or な-adjective: 雨[あめ]でも, 静[しず]かでも. With a question word: 何[なに]を言[い]っても (whatever I say).',
    example: { ja: '雨[あめ]が降[ふ]っても、行[い]きます。', en: 'I will go even if it rains.' },
    patternId: 'temo',
  },
  {
    head: 'たら',
    meaning: 'if, when',
    note: 'After something is done, or if it happens. The most flexible “if”; also for a single occasion in the past.',
    example: { ja: '雨[あめ]が降[ふ]ったら、行[い]きません。', en: 'If it rains, I will not go.' },
    patternId: 'tara',
  },
  {
    head: 'ば',
    meaning: 'if',
    note: 'A condition for a general result: 安[やす]ければ買[か]う. Often with いい (行[い]けばいい).',
    example: { ja: '安[やす]ければ、買[か]います。', en: 'If it is cheap, I will buy it.' },
    patternId: 'ba',
  },
  {
    head: 'と',
    meaning: 'if, whenever',
    note: 'What always follows: a result, a habit or a discovery. No requests or wishes in the second part.',
    example: { ja: 'ボタンを押[お]すと、ドアが開[あ]きます。', en: 'If you press the button, the door opens.' },
    patternId: 'to-conditional',
  },
];

/** Every pattern the page points to (the pattern's sheet links back to the page). */
export const CONNECTOR_PATTERN_IDS: readonly string[] = CLAUSE_CONNECTORS.map((c) => c.patternId);
