/**
 * Nouns that are also な-adjectives, for which the dictionary gives only the noun: 安全な is "safe", 安全が "safety".
 * The English follows the use (utils/wordContext.ts).
 */
export const NA_ENGLISH: Readonly<Record<string, string>> = {
  幸せ: 'happy', 安全: 'safe', 危険: 'dangerous', 自由: 'free', 不便: 'inconvenient', 不安: 'worried', 冷静: 'calm', ケチ: 'stingy', 満足: 'satisfied',
  本当: 'true', 無駄: 'useless', 健康: 'healthy', 困難: 'difficult', 馬鹿: 'stupid', 得意: 'good at', 苦手: 'bad at', 上手: 'good at', 失礼: 'rude', 大好き: 'love',
};
