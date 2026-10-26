/**
 * The 東海道: Hiroshige's Fifty-three Stations (Hōeidō edition, 1833–34), 55 prints from 日本橋 to 京都.
 * Tama walks it one study day at a time (utils/journey.ts); each station is a postcard with its print and one
 * kanji from its name or title. Index = station number: 0 is home (日本橋), 54 is the end (京都).
 */
export interface Station {
  index: number;
  name: string;
  reading: string;
  romaji: string;
  /** The print's title, as on the print (old forms like 阪 kept). */
  printTitle: string;
  printTitleEnglish: string;
  /** What the print shows, one line. */
  note: string;
  /** The kanji the postcard features: in `name` or `printTitle`. */
  kanji: string;
}

type Row = [name: string, reading: string, romaji: string, printTitle: string, english: string, note: string, kanji: string];

const ROWS: Row[] = [
  ['日本橋', 'にほんばし', 'Nihonbashi', '朝之景', 'Morning View', 'A daimyō procession sets out over the bridge at dawn: the start of the road.', '朝'],
  ['品川', 'しながわ', 'Shinagawa', '日之出', 'Sunrise', 'The end of the procession passes teahouses by the bay at sunrise.', '川'],
  ['川崎', 'かわさき', 'Kawasaki', '六郷渡舟', 'Rokugō Ferry', 'A ferry crosses the Rokugō River towards Mount Fuji.', '六'],
  ['神奈川', 'かながわ', 'Kanagawa', '台之景', 'View of the Embankment', 'Teahouse women call travellers in, on a slope above the bay.', '神'],
  ['保土ヶ谷', 'ほどがや', 'Hodogaya', '新町橋', 'Shinmachi Bridge', 'Travellers cross the Shinmachi Bridge into town.', '橋'],
  ['戸塚', 'とつか', 'Totsuka', '元町別道', 'Motomachi Fork', 'A traveller hops off his horse at a teahouse.', '道'],
  ['藤沢', 'ふじさわ', 'Fujisawa', '遊行寺', 'Yugyō Temple', 'A torii and a bridge below Yugyō Temple on the hill.', '寺'],
  ['平塚', 'ひらつか', 'Hiratsuka', '縄手道', 'The Raised Path', 'A courier runs along a raised path below round Mount Kōrai.', '平'],
  ['大磯', 'おおいそ', 'Ōiso', '虎ヶ雨', 'Tora’s Rain', 'Rain falls on the travellers: Tora’s tears, says the legend.', '雨'],
  ['小田原', 'おだわら', 'Odawara', '酒匂川', 'The Sakawa River', 'Porters carry travellers across the Sakawa River.', '小'],
  ['箱根', 'はこね', 'Hakone', '湖水図', 'The Lake', 'Steep, many-coloured peaks above the lake: the hardest pass.', '湖'],
  ['三島', 'みしま', 'Mishima', '朝霧', 'Morning Mist', 'Travellers pass a shrine gate in the grey morning mist.', '島'],
  ['沼津', 'ぬまづ', 'Numazu', '黄昏図', 'Twilight', 'A full moon over the river at dusk; a pilgrim carries a tengu mask.', '黄'],
  ['原', 'はら', 'Hara', '朝之富士', 'Mount Fuji in the Morning', 'Mount Fuji rises so high it breaks out of the frame.', '原'],
  ['吉原', 'よしわら', 'Yoshiwara', '左富士', 'Fuji on the Left', 'Children ride a horse along the road; here Fuji appears on the left.', '左'],
  ['蒲原', 'かんばら', 'Kanbara', '夜之雪', 'Night Snow', 'Deep snow and silence at night, though Kanbara rarely sees snow.', '雪'],
  ['由比', 'ゆい', 'Yui', '薩埵嶺', 'Satta Pass', 'Travellers peer over the Satta cliffs at Fuji and the sea.', '由'],
  ['興津', 'おきつ', 'Okitsu', '興津川', 'The Okitsu River', 'Two sumo wrestlers are carried across the river, one by horse, one by palanquin.', '興'],
  ['江尻', 'えじり', 'Ejiri', '三保遠望', 'Distant View of Miho', 'Sails in the bay, and the pine beach of Miho far away.', '遠'],
  ['府中', 'ふちゅう', 'Fuchū', '安倍川', 'The Abe River', 'Travellers ford the Abe River on porters’ shoulders.', '中'],
  ['鞠子', 'まりこ', 'Mariko', '名物茶店', 'The Famous Teahouse', 'A teahouse famous for its grated-yam soup, tororo-jiru.', '茶'],
  ['岡部', 'おかべ', 'Okabe', '宇津之山', 'Mount Utsu', 'A narrow path along a mountain stream.', '山'],
  ['藤枝', 'ふじえだ', 'Fujieda', '人馬継立', 'Changing Porters and Horses', 'Porters and horses change over at the post station.', '馬'],
  ['島田', 'しまだ', 'Shimada', '大井川駿岸', 'The Ōi River, Suruga Bank', 'A crowd waits on the bank of the wide Ōi River.', '田'],
  ['金谷', 'かなや', 'Kanaya', '大井川遠岸', 'The Ōi River, Far Bank', 'A daimyō’s party reaches the far bank of the Ōi River.', '金'],
  ['日坂', 'にっさか', 'Nissaka', '佐夜ノ中山', 'Sayo no Nakayama', 'Travellers gather round the legendary Night-Weeping Stone.', '坂'],
  ['掛川', 'かけがわ', 'Kakegawa', '秋葉山遠望', 'Distant View of Mount Akiba', 'A boy’s kite flies away over the bridge; Mount Akiba is far off.', '秋'],
  ['袋井', 'ふくろい', 'Fukuroi', '出茶屋ノ図', 'Roadside Teahouse', 'A kettle hangs from a tree at a little roadside teahouse.', '出'],
  ['見附', 'みつけ', 'Mitsuke', '天竜川図', 'The Tenryū River', 'Boats wait on the sandbanks of the Tenryū River.', '見'],
  ['浜松', 'はままつ', 'Hamamatsu', '冬枯ノ図', 'Winter Scene', 'Travellers warm themselves at a fire under a bare tree.', '冬'],
  ['舞阪', 'まいさか', 'Maisaka', '今切真景', 'True View of Imagiri', 'The Imagiri inlet, with a steep mountain behind it.', '今'],
  ['荒井', 'あらい', 'Arai', '渡舟ノ図', 'The Ferry', 'A daimyō’s boat crosses the bay to the Arai checkpoint.', '渡'],
  ['白須賀', 'しらすか', 'Shirasuka', '汐見阪図', 'The Shiomi Slope', 'A procession on the Shiomi slope above the sea.', '白'],
  ['二川', 'ふたがわ', 'Futakawa', '猿ヶ馬場', 'Monkey Plateau', 'Travelling musicians pass a lonely teahouse on the plateau.', '二'],
  ['吉田', 'よしだ', 'Yoshida', '豊川橋', 'The Toyokawa Bridge', 'Workers on scaffolding repair the castle above the Toyokawa Bridge.', '吉'],
  ['御油', 'ごゆ', 'Goyu', '旅人留女', 'Women Stopping Travellers', 'Inn women grab travellers to pull them inside for the night.', '旅'],
  ['赤坂', 'あかさか', 'Akasaka', '旅舎招婦ノ図', 'Inn with Serving Maids', 'Inside an inn: guests rest around a garden with a sago palm.', '赤'],
  ['藤川', 'ふじかわ', 'Fujikawa', '棒鼻ノ図', 'Scene at the Border', 'A procession arrives at the town’s border post.', '鼻'],
  ['岡崎', 'おかざき', 'Okazaki', '矢矧之橋', 'The Yahagi Bridge', 'A procession crosses the long Yahagi Bridge below the castle.', '矢'],
  ['池鯉鮒', 'ちりゅう', 'Chiryū', '首夏馬市', 'Horse Fair in Early Summer', 'A horse fair in early summer, in a field of tall grass.', '夏'],
  ['鳴海', 'なるみ', 'Narumi', '名物有松絞', 'Famous Arimatsu Tie-Dye', 'Shops selling the town’s famous tie-dyed cloth.', '海'],
  ['宮', 'みや', 'Miya', '熱田神事', 'The Atsuta Festival', 'Horses race at the Atsuta Shrine festival.', '宮'],
  ['桑名', 'くわな', 'Kuwana', '七里渡口', 'The Seven-Ri Ferry', 'Boats come in after the seven-ri crossing by sea.', '七'],
  ['四日市', 'よっかいち', 'Yokkaichi', '三重川', 'The Mie River', 'A man chases his hat in the wind by a bridge.', '市'],
  ['石薬師', 'いしやくし', 'Ishiyakushi', '石薬師寺', 'Ishiyakushi Temple', 'The village and its temple at the foot of the hills.', '薬'],
  ['庄野', 'しょうの', 'Shōno', '白雨', 'Sudden Shower', 'Travellers rush up a slope in a sudden downpour.', '野'],
  ['亀山', 'かめやま', 'Kameyama', '雪晴', 'Clear Weather after Snow', 'A procession climbs to the castle on a clear morning after snow.', '晴'],
  ['関', 'せき', 'Seki', '本陣早立', 'Early Departure', 'A daimyō’s party leaves the inn before dawn.', '早'],
  ['坂下', 'さかのした', 'Sakanoshita', '筆捨嶺', 'Fudesute Peak', 'Travellers admire the peak where a painter threw away his brush.', '下'],
  ['土山', 'つちやま', 'Tsuchiyama', '春之雨', 'Spring Rain', 'A procession crosses a bridge in heavy spring rain.', '春'],
  ['水口', 'みなくち', 'Minakuchi', '名物干瓢', 'Famous Dried Gourd', 'Women dry strips of gourd, the town’s famous product.', '水'],
  ['石部', 'いしべ', 'Ishibe', '目川ノ里', 'Megawa Village', 'Travellers at a busy inn in Megawa village.', '目'],
  ['草津', 'くさつ', 'Kusatsu', '名物立場', 'The Famous Rest Stop', 'A rest stop famous for its rice cakes.', '草'],
  ['大津', 'おおつ', 'Ōtsu', '走井茶店', 'The Hashirii Teahouse', 'Ox carts pass the Hashirii spring and its teahouse.', '走'],
  ['京都', 'きょうと', 'Kyōto', '三条大橋', 'The Sanjō Great Bridge', 'The road ends at the Sanjō Great Bridge.', '京'],
];

export const TOKAIDO: Station[] = ROWS.map(([name, reading, romaji, printTitle, printTitleEnglish, note, kanji], index) => ({
  index,
  name,
  reading,
  romaji,
  printTitle,
  printTitleEnglish,
  note,
  kanji,
}));

/** The last station, 京都. */
export const LAST_STATION = TOKAIDO.length - 1;
