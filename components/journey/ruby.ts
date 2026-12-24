/**
 * Furigana for the journey's names (docs/journey.md): stations carry their reading (`utils/tokaido.ts`); the
 * souvenirs' and the road's are written here, since only the phone draws them with readings.
 */
import type { Gift, GiftInfo } from '@/utils/gifts';
import type { Station } from '@/utils/tokaido';

/** A station's name as ruby bracket text (`|原[はら]`). */
export const stationRuby = (station: Station): string => `|${station.name}[${station.reading}]`;

/** Each souvenir's name as ruby bracket text. */
export const GIFT_RUBY: Record<Gift, string> = {
  daruma: 'だるま',
  yuki: 'ユキ',
  furin: '|風鈴[ふうりん]',
  chochin: '|提灯[ちょうちん]',
  yosegi: '|寄木細工[よせぎざいく]',
  toro: '|灯籠[とうろう]',
  yunomi: '|湯呑[ゆのみ]',
  maneki: '|招[まね]き|猫[ねこ]',
  noren: '|有松[ありまつ]|絞[しぼ]り',
  tanuki: '|信楽[しがらき]|焼[やき]の|狸[たぬき]',
  sensu: '|扇子[せんす]',
};

/** A souvenir's story with a reading over the one kanji it quotes. */
export const giftStory = (gift: GiftInfo): string => gift.story.replace('庭', '|庭[にわ]');

/** A line about the journey (`tamaStatus`) with readings over the station and souvenir names it mentions. */
export function withReadings(text: string, stations: Station[], gift?: GiftInfo | null): string {
  const named = stations.reduce((out, station) => out.replace(station.name, stationRuby(station)), text);
  return gift ? named.replace(gift.name, GIFT_RUBY[gift.gift]) : named;
}
