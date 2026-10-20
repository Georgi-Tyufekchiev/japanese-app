'use strict';

/** Strips a UTF-8 BOM and normalizes Windows/Mac line endings to \n. */
function normalizeText(text) {
  return text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

function katakanaToHiragana(text) {
  return text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

function isKanji(ch) {
  return /[㐀-䶿一-鿿豈-﫿\u{20000}-\u{2FA1F}]/u.test(ch);
}

function isHiragana(ch) {
  return /^[ぁ-ゖ]/.test(ch);
}

// Rendaku (sequential voicing) pairs: unvoiced -> voiced forms.
const VOICING = {
  か: ['が'], き: ['ぎ'], く: ['ぐ'], け: ['げ'], こ: ['ご'],
  さ: ['ざ'], し: ['じ'], す: ['ず'], せ: ['ぜ'], そ: ['ぞ'],
  た: ['だ'], ち: ['ぢ', 'じ'], つ: ['づ', 'ず'], て: ['で'], と: ['ど'],
  は: ['ば', 'ぱ'], ひ: ['び', 'ぴ'], ふ: ['ぶ', 'ぷ'], へ: ['べ', 'ぺ'], ほ: ['ぼ', 'ぽ'],
};
const GEMINATING_FINALS = new Set(['つ', 'く', 'ち', 'き']);

/**
 * All surface forms a reading can take inside a word:
 * the base form, rendaku (voiced first mora) and gemination (final mora -> っ).
 */
function readingSurfaceForms(base) {
  const forms = new Set([base]);
  const voiced = VOICING[base[0]] || [];
  for (const v of voiced) forms.add(v + base.slice(1));
  if (base.length > 1 && GEMINATING_FINALS.has(base[base.length - 1])) {
    const stem = base.slice(0, -1);
    forms.add(`${stem}っ`);
    for (const v of voiced) forms.add(`${v}${stem.slice(1)}っ`);
  }
  return forms;
}

// The 214 Kangxi radicals, indexed by classical radical number - 1.
const KANGXI_RADICALS = Array.from(
  '一丨丶丿乙亅二亠人儿入八冂冖冫几凵刀力勹匕匚匸十卜卩厂厶又口囗土士夂夊夕大女子宀寸小尢尸屮山巛工己巾干幺广廴廾弋弓彐彡彳' +
    '心戈戶手支攴文斗斤方无日曰月木欠止歹殳毋比毛氏气水火爪父爻爿片牙牛犬玄玉瓜瓦甘生用田疋疒癶白皮皿目矛矢石示禸禾穴立' +
    '竹米糸缶网羊羽老而耒耳聿肉臣自至臼舌舛舟艮色艸虍虫血行衣襾見角言谷豆豕豸貝赤走足身車辛辰辵邑酉釆里金長門阜隶隹雨青非' +
    '面革韋韭音頁風飛食首香馬骨高髟鬥鬯鬲鬼魚鳥鹵鹿麥麻黃黍黑黹黽鼎鼓鼠鼻齊齒龍龜龠',
);
if (KANGXI_RADICALS.length !== 214) {
  throw new Error(`Kangxi radical table has ${KANGXI_RADICALS.length} entries, expected 214`);
}

module.exports = {
  normalizeText,
  katakanaToHiragana,
  isKanji,
  isHiragana,
  readingSurfaceForms,
  KANGXI_RADICALS,
};
