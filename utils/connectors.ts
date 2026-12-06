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
 * (けれども was already a particle there, and では is one: で + は, "as for at …".) The starters added later (じゃあ, では,
 * それなら, それとも, 例えば, まず) are page-only too: their probe must open the sentence, so では the particle
 * mid-sentence is not counted. Each group of clause endings can end with a "Which one?" table (`Comparison`).
 */

export interface SentenceStarter {
  text: string;
  /** The kana of a starter written with kanji (例えば → たとえば). */
  reading?: string;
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

const starter = (
  text: string,
  meaning: string,
  note: string,
  example: { ja: string; en: string },
  forms: string[] = [text],
  reading?: string,
): SentenceStarter => ({
  text,
  ...(reading ? { reading } : {}),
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
    title: 'Or',
    starters: [
      starter('それとも', 'or', 'Offers the other choice in a question: this one, or that one?', {
        ja: 'コーヒーにしますか。それとも、紅茶[こうちゃ]にしますか。',
        en: 'Will you have coffee? Or tea?',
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
    title: 'In that case',
    starters: [
      starter('じゃあ', 'well then, so', 'Moves on from what was just said: a decision or the next step. Casual.', {
        ja: 'もう六時[ろくじ]です。じゃあ、帰[かえ]りましょう。',
        en: 'It is already six. Well then, let’s go home.',
      }),
      starter('では', 'well then (polite)', 'じゃあ made polite: in a class, a meeting or an announcement.', {
        ja: '皆[みな]さん、集[あつ]まりましたね。では、始[はじ]めましょう。',
        en: 'Everyone is here. Well then, let’s begin.',
      }),
      starter('それなら', 'in that case, if so', 'Takes up what the other person just said, often with a suggestion.', {
        ja: '明日[あした]は忙[いそが]しいです。それなら、あさってはどうですか。',
        en: 'I am busy tomorrow. In that case, how about the day after?',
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
    ],
  },
  {
    title: 'Explaining',
    starters: [
      starter('つまり', 'in other words, that is', 'Says the same thing again, plainer, or sums up.', {
        ja: '彼[かれ]は母[はは]の弟[おとうと]です。つまり、私[わたし]のおじです。',
        en: 'He is my mother’s younger brother. In other words, my uncle.',
      }),
      starter(
        '例えば',
        'for example',
        'Gives an example of what was just said.',
        {
          ja: '日本[にほん]の料理[りょうり]が好[す]きです。例[たと]えば、すしや天[てん]ぷらです。',
          en: 'I like Japanese food. For example, sushi and tempura.',
        },
        ['例えば', 'たとえば'],
        'たとえば',
      ),
    ],
  },
  {
    title: 'Steps',
    starters: [
      starter('まず', 'first', 'The first step. The next ones open with 次[つぎ]に (next) and 最後[さいご]に (finally).', {
        ja: 'カレーを作[つく]ります。まず、野菜[やさい]を切[き]ります。次[つぎ]に、肉[にく]を焼[や]きます。',
        en: 'Let’s make curry. First, cut the vegetables. Next, cook the meat.',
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
  /** The kana of a head written with kanji (前に → まえに). */
  reading?: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  patternId: string;
}

/**
 * "Which one?": near neighbours side by side, one column each (`heads`), one row per point (`rows`, a cell per head),
 * and an example per head. Cells are short; they may carry ruby.
 */
export interface Comparison {
  /** The heads joined (から・ので), for the row that opens it. */
  title: string;
  heads: readonly string[];
  rows: readonly { label: string; cells: readonly string[] }[];
  /** One per head, in the same order. */
  examples: readonly { ja: string; en: string }[];
}

/** Endings that do the same job, in Minna no Nihongo order, and the comparison shown at the end of the group. */
export interface ConnectorGroup {
  title: string;
  connectors: readonly ClauseConnector[];
  compare?: Comparison;
}

export const CONNECTOR_GROUPS: readonly ConnectorGroup[] = [
  {
    title: 'Time',
    connectors: [
      {
        head: 'て',
        meaning: 'and (then), and so',
        note: 'The て-form links actions in order and gives a reason or means. The tense is on the last verb only.',
        example: { ja: '朝[あさ]起[お]きて、顔[かお]を洗[あら]います。', en: 'I get up and wash my face.' },
        patternId: 'te-form',
      },
      {
        head: 'てから',
        meaning: 'after …ing',
        note: 'The first action is finished before the second starts; てから stresses the order.',
        example: { ja: '手[て]を洗[あら]ってから、食[た]べます。', en: 'I eat after washing my hands.' },
        patternId: 'te-kara',
      },
      {
        head: '前に',
        reading: 'まえに',
        meaning: 'before',
        note: 'Dictionary form + 前[まえ]に, even for the past. Noun + の前[まえ]に: 食事[しょくじ]の前[まえ]に.',
        example: { ja: '出[で]かける前[まえ]に、窓[まど]を閉[し]めました。', en: 'I closed the windows before going out.' },
        patternId: 'mae-ni',
      },
      {
        head: 'とき',
        meaning: 'when',
        note: 'Plain form, or noun + の, before とき. 行[い]くとき is before you go; 行[い]ったとき, once you are there.',
        example: { ja: '日本[にほん]へ行[い]ったとき、カメラを買[か]いました。', en: 'I bought a camera when I was in Japan.' },
        patternId: 'toki',
      },
      {
        head: 'ながら',
        meaning: 'while',
        note: 'Two actions by the same person at once; the main one comes last.',
        example: { ja: '音楽[おんがく]を聞[き]きながら、勉強[べんきょう]します。', en: 'I study while listening to music.' },
        patternId: 'nagara',
      },
      {
        head: '後で',
        reading: 'あとで',
        meaning: 'after',
        note: 'た-form + 後[あと]で, even for the future. Noun + の後[あと]で: 授業[じゅぎょう]の後[あと]で.',
        example: { ja: '晩[ばん]ご飯[はん]を食[た]べた後[あと]で、散歩[さんぽ]します。', en: 'I take a walk after dinner.' },
        patternId: 'ato-de',
      },
    ],
  },
  {
    title: 'Reason',
    connectors: [
      {
        head: 'から／ので',
        meaning: 'because, so',
        note: 'The reason comes first. から is direct and can end a sentence; ので is softer, for a polite explanation. A noun or な-adjective takes な before ので: 休[やす]みなので.',
        example: { ja: '疲[つか]れましたから、寝[ね]ます。', en: 'I am tired, so I will sleep.' },
        patternId: 'kara-node',
      },
      {
        head: 'し',
        meaning: 'and what is more',
        note: 'Lists reasons, each one adding to the case: 安[やす]いし、おいしいし…',
        example: { ja: '安[やす]いし、おいしいし、よく行[い]きます。', en: 'It is cheap and good, so I go often.' },
        patternId: 'shi',
      },
    ],
    compare: {
      title: 'から・ので',
      heads: ['から', 'ので'],
      rows: [
        { label: 'Sounds', cells: ['Direct: your own reason', 'Softer, more polite'] },
        { label: 'After a noun or な-adjective', cells: ['だから: 休[やす]みだから', 'なので: 休[やす]みなので'] },
        { label: 'Good for', cells: ['Opinions, orders, invitations', 'Excuses, polite requests'] },
      ],
      examples: [
        { ja: '寒[さむ]いから、窓[まど]を閉[し]めて。', en: 'It’s cold, so shut the window.' },
        { ja: '用事[ようじ]があるので、お先[さき]に失礼[しつれい]します。', en: 'I have something on, so I’ll leave first.' },
      ],
    },
  },
  {
    title: 'Contrast',
    connectors: [
      {
        head: 'けど',
        meaning: 'but, and',
        note: 'けど / けれど / が: a contrast, or a soft lead-in (すみませんけど…). Casual to polite in that order.',
        example: { ja: '行[い]きたいけど、時間[じかん]がありません。', en: 'I want to go, but I have no time.' },
        patternId: 'kedo',
      },
      {
        head: 'ても',
        meaning: 'even if',
        note: 'て-form + も: it does not change the result. い-adjective: 高[たか]くても; noun or な-adjective: 雨[あめ]でも, 静[しず]かでも. With a question word: 何[なに]を言[い]っても (whatever I say).',
        example: { ja: '雨[あめ]が降[ふ]っても、行[い]きます。', en: 'I will go even if it rains.' },
        patternId: 'temo',
      },
      {
        head: 'のに',
        meaning: 'although, even though',
        note: 'The second part is not what you would expect from the first; no commands or invitations after it. A noun or な-adjective takes な: 休[やす]みなのに.',
        example: { ja: '勉強[べんきょう]したのに、わかりませんでした。', en: 'Even though I studied, I did not understand.' },
        patternId: 'noni',
      },
    ],
    compare: {
      title: 'けど・のに',
      heads: ['けど', 'のに'],
      rows: [
        { label: 'Means', cells: ['But: a plain contrast', 'Even though: not what you expected'] },
        { label: 'Feeling', cells: ['Neutral', 'Surprise, regret or a complaint'] },
        { label: 'Request or wish after it', cells: ['Yes', 'No'] },
      ],
      examples: [
        { ja: '高[たか]いけど、買[か]います。', en: 'It’s expensive, but I’ll buy it.' },
        { ja: '約束[やくそく]したのに、来[こ]なかった。', en: 'Even though he promised, he didn’t come.' },
      ],
    },
  },
  {
    title: 'Condition',
    connectors: [
      {
        head: 'と',
        meaning: 'if, whenever',
        note: 'What always follows: a result, a habit or a discovery. No requests or wishes in the second part.',
        example: { ja: 'ボタンを押[お]すと、ドアが開[あ]きます。', en: 'If you press the button, the door opens.' },
        patternId: 'to-conditional',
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
        head: 'なら',
        meaning: 'if (that is the case)',
        note: 'Takes up what someone just said, then gives advice or a view. A noun or な-adjective goes straight before it: 暇[ひま]なら.',
        example: { ja: 'カメラを買[か]うなら、この店[みせ]がいいですよ。', en: 'If you are buying a camera, this shop is good.' },
        patternId: 'nara',
      },
    ],
    compare: {
      title: 'たら・ば・と・なら',
      heads: ['たら', 'ば', 'と', 'なら'],
      rows: [
        {
          label: 'Used for',
          cells: ['One occasion: when or once it happens', 'The condition the result needs', 'What always follows: rules, habits, machines', 'Advice on what someone just said'],
        },
        { label: 'Request or wish after it', cells: ['Yes', 'Not after an action by the same person', 'No', 'Yes'] },
      ],
      examples: [
        { ja: '駅[えき]に着[つ]いたら、電話[でんわ]して。', en: 'Call me when you get to the station.' },
        { ja: '安[やす]ければ、買[か]います。', en: 'If it’s cheap, I’ll buy it.' },
        { ja: '春[はる]になると、桜[さくら]が咲[さ]きます。', en: 'When spring comes, the cherry trees bloom.' },
        { ja: '京都[きょうと]へ行[い]くなら、秋[あき]がいいですよ。', en: 'If you’re going to Kyoto, autumn is best.' },
      ],
    },
  },
  {
    title: 'Purpose',
    connectors: [
      {
        head: 'ように',
        meaning: 'so that',
        note: 'An aim you cannot simply decide: often after a potential or a ない-form.',
        example: { ja: '風邪[かぜ]をひかないように、早[はや]く寝[ね]ます。', en: 'I go to bed early so that I don’t catch a cold.' },
        patternId: 'you-ni',
      },
      {
        head: 'ために',
        meaning: 'in order to, for',
        note: 'An aim you act on yourself: dictionary form + ために. Noun + のために: for someone or something.',
        example: { ja: '家[いえ]を買[か]うために、貯金[ちょきん]しています。', en: 'I am saving up to buy a house.' },
        patternId: 'tame-ni',
      },
    ],
  },
  {
    title: 'Without',
    connectors: [
      {
        head: 'ないで',
        meaning: 'without …ing, instead of',
        note: 'ない-form + で, then the main action. Also “not this, but that”: 行[い]かないで、寝[ね]ました.',
        example: { ja: '傘[かさ]を持[も]たないで、出[で]かけました。', en: 'I went out without an umbrella.' },
        patternId: 'naide',
      },
      {
        head: 'ずに',
        meaning: 'without …ing (written)',
        note: 'The written, more formal ないで. する becomes せずに.',
        example: { ja: '辞書[じしょ]を使[つか]わずに、読[よ]みました。', en: 'I read it without using a dictionary.' },
        patternId: 'zuni',
      },
    ],
  },
  {
    title: 'Listing',
    connectors: [
      {
        head: 'たり〜たり',
        meaning: 'things like … and …',
        note: 'Examples of actions, not a full list. Ends with する: 〜たり〜たりする.',
        example: { ja: '日曜日[にちようび]は掃除[そうじ]をしたり、買[か]い物[もの]に行[い]ったりします。', en: 'On Sundays I do things like cleaning and shopping.' },
        patternId: 'tari',
      },
    ],
  },
];

/** Every clause ending, in page order. */
export const CLAUSE_CONNECTORS: readonly ClauseConnector[] = CONNECTOR_GROUPS.flatMap((group) => group.connectors);

/** The "Which one?" tables, in page order. */
export const CONNECTOR_COMPARISONS: readonly Comparison[] = CONNECTOR_GROUPS.flatMap((group) => (group.compare ? [group.compare] : []));

/** Every pattern the page points to (the pattern's sheet links back to the page). */
export const CONNECTOR_PATTERN_IDS: readonly string[] = CLAUSE_CONNECTORS.map((c) => c.patternId);
