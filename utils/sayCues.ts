import { OMIT, type Exercise } from '@/utils/grammarWorkbook';

/**
 * The cues of Say it for the patterns of lessons 1-12, picked by hand (docs/guided-session.md): corpus sentences by
 * their `sentences` id, and workbook items whose instruction says what to say.
 */
export const SAY_SENTENCES: Readonly<Record<string, readonly number[]>> = {
  'wa-topic': [145793, 171533, 80407, 171486, 218316, 10547019, 8090423, 11171012],
  'ga-subject': [226693, 2739599, 122999, 84184, 11005080],
  'wo-object': [2043887, 158334, 10903708, 10899641, 10990484, 10723441, 211995],
  'ni-target': [5988107, 157385, 164890, 152723, 9445823, 10899641, 10899751],
  'de-place': [10899740, 10931378, 174062, 150316, 10899704, 2043887, 158334, 6828186],
  'he-direction': [152388, 227615, 10903698, 10982399],
  'to-and': [157385, 122999, 10903708, 164891],
  'no-possessive': [218316, 4659110, 10901827, 171822, 218582, 218312],
  'kara-made': [184388, 184382, 211350],
  'ka-question': [145793, 2196408, 9866103, 230611, 218582, 223030, 173813, 8728239],
  'ne-yo': [172247, 10303545],
  desu: [80407, 171533, 2670479, 8576106, 10570974, 229736, 162262],
  janai: [9958554, 158753, 2988140],
  masu: [10547019, 10903676, 9866103, 10985081, 84184, 11005182],
  masenka: [10550167, 228961, 164135, 164890, 211995, 174062, 198378],
  adjectives: [171486, 685947, 10901824, 2196408, 8090423, 173813],
  'kore-sore': [218316, 4659110, 10901827, 218582, 223030, 223401, 410765, 2198283],
  'koko-soko': [145793, 3549611, 4593679, 10181629, 211350],
  'aru-iru': [1561542, 10954021, 188910, 183447, 10587977, 10918353, 196278],
  'ya-nado': [10982419, 10984940],
  dake: [11038986],
  'yori-comparison': [2790379, 1550971, 154662, 159076, 10986144],
  superlative: [200336, 2790210, 8657948, 8729353, 200388],
  'kara-node': [10990467, 10587764, 10901839, 10918426, 10925591, 10996883],
  kedo: [11994061],
  'totemo-amari': [685947, 10901824, 5132411, 10901867, 11005182, 11005080],
  'yoku-zenzen': [10990484],
  'position-words': [183447, 188910, 1937757, 10918549, 10931363, 10984940, 164139, 84174],
  'mou-mada': [79059],
  'counter-placement': [220540, 222845],
  duration: [10953996, 10899618],
};

/** By pattern, as the workbook has them. */
export const SAY_WORKBOOK: Readonly<Record<string, readonly string[]>> = {
  'wa-topic': ['w:x-wa-teacher'],
  'ga-subject': ['w:x-ga-dance'],
  'wo-object': ['w:x-wo-cd'],
  'ni-target': ['w:x-ni-slept'],
  'de-place': ['w:x-de-cafe'],
  'to-and': ['w:x-to-family'],
  'kara-made': ['w:x-kara-bank'],
  'qword-mo': ['w:x-qmo-nowhere', 'w:x-qmo-sunday', 'w:x-qmo-nobody', 'w:x-qmo-nothing', 'w:nothing'],
  desu: ['w:x-desu-cloudy', 'w:x-desu-birthday', 'w:x-desu-tasty'],
  janai: ['w:x-janai-teacher', 'w:x-janai-umbrella', 'w:x-janai-past', 'w:x-janai-quiet'],
  masu: ['w:x-masu-tomorrow'],
  'kore-sore': ['w:x-kore-dictionary'],
  'aru-iru': ['w:x-aru-key'],
  dake: ['w:x-dake-bread', 'w:water', 'w:monday-class'],
  'yori-comparison': ['w:x-yori-cities'],
  superlative: ['w:x-super-soccer', 'w:x-super-fruit'],
  kedo: ['w:x-kedo-dorm', 'w:cars'],
  giving: ['w:x-giving-flowers'],
  'totemo-amari': ['w:x-totemo-china', 'w:bread'],
  'yoku-zenzen': ['w:x-yoku-english', 'w:x-zenzen-money', 'w:kanji'],
  'position-words': ['w:x-pos-bookshop'],
  'period-ni-kai': ['w:x-period-tennis'],
  'gurai-goro': ['w:get-up'],
  'wo-suru': ['w:soccer'],
};

/** Where the item's instruction leaves out something its sentence says (there it is on the page), the whole of it. */
const SAY_TASKS: Readonly<Record<string, string>> = {
  'w:x-ni-slept': 'Say you went to bed at half past ten last night.',
  'w:x-to-family': 'Say you went to Kyoto with your family yesterday.',
  'w:x-qmo-nowhere': 'Say you went nowhere yesterday.',
  'w:get-up': 'Say you get up at around seven every morning.',
  'w:soccer': 'Say you played soccer with a friend yesterday.',
  'w:cars': 'Say Japanese cars are expensive but good.',
  'w:bread': 'Say this bread is very good.',
};

/** What a workbook item asks the learner to say. */
export const sayTask = (exercise: Exercise): string => SAY_TASKS[exercise.key] ?? exercise.instruction;

/** A workbook item with its blanks filled by the right answers, furigana kept. */
export function filledAnswer(exercise: Exercise): string {
  return exercise.prompt.replace(/\{([^{}]+)\}/g, (_, body: string) => {
    if (exercise.skill === 'build') return body.split('+').join('');
    const answer = body.split('/')[0].split('=')[0];
    return answer === OMIT ? '' : answer;
  });
}
