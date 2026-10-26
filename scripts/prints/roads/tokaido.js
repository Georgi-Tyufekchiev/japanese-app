/**
 * The Tōkaidō's prints: Hiroshige's Fifty-three Stations of the Tōkaidō (Hōeidō edition, 1833–34), 55 sheets from
 * 日本橋 to 京都. The National Diet Library's set (NDL Digital Collections, public domain) covers 54; 原 Hara is the
 * Met's (CC0). Both through Wikimedia Commons. Stations are matched by NDL id, never by the file title: two NDL files
 * on Commons are titled 吉田, and 1309881 is really 御油.
 *
 * Each station: [NDL id or a Commons file title, the spelling the file title is checked against].
 */
'use strict';

module.exports = {
  id: 'tokaido',
  category: 'Category:The Fifty-three Stations of the Tōkaidō (Hoeidō Edition) original prints-variants',
  ndlSource: 'National Diet Library, NDL Digital Collections',
  otherSources: {
    'File:東海道五十三次之内 原 朝の富士-Hara; Asa no Fuji MET DP122187.jpg': 'The Metropolitan Museum of Art, DP122187',
  },
  stations: [
    [1309914, '日本橋'],
    [1309862, '品川'],
    [1309887, '川崎'],
    [1309883, '神奈川'],
    [1309872, '保土ケ谷'],
    [1309894, '戸塚'],
    [1309892, '藤沢'],
    [1309895, '平塚'],
    [1309893, '大礒'],
    [1309890, '小田原'],
    [1309898, '箱根'],
    [1309897, '三島'],
    [1309896, '沼津'],
    ['File:東海道五十三次之内 原 朝の富士-Hara; Asa no Fuji MET DP122187.jpg', '原'],
    [1309891, '吉原'],
    [1309876, '蒲原'],
    [1309899, '由井'],
    [1309902, '興津'],
    [1309901, '江尻'],
    [1309900, '府中'],
    [1309875, '鞠子'],
    [1309861, '岡部'],
    [1309907, '藤枝'],
    [1309905, '嶋田'],
    [1309908, '金谷'],
    [1309906, '日坂'],
    [1309904, '掛川'],
    [1309909, '袋井'],
    [1309910, '見附'],
    [1309903, '浜松'],
    [1309874, '舞坂'],
    [1309878, '荒井'],
    [1309865, '白須賀'],
    [1309880, '二川'],
    [1309866, '吉田'],
    // Titled 吉田 on Commons, but its cartouche reads 御油 (women stopping travellers).
    [1309881, '吉田'],
    [1309867, '赤阪'],
    [1309879, '藤川'],
    [1309911, '岡崎'],
    [1309877, '池鯉鮒'],
    [1309868, '鳴海'],
    [1309873, '宮'],
    [1309863, '桑名'],
    [1309885, '四日市'],
    [1309864, '石薬師'],
    [1309884, '庄野'],
    [1309913, '亀山'],
    [1309882, '関'],
    [1309869, '阪之下'],
    [1309886, '土山'],
    [1309870, '水口'],
    [1309889, '石部'],
    [1309871, '草津'],
    [1309888, '大津'],
    [1309912, '京師'],
  ],
};
