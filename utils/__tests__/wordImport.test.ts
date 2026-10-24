import { listNameFromFile, parseWordExport } from '../wordImport';

describe('parseWordExport', () => {
  it('reads Shirabe Jisho TSV: quoted fields, kana words without a spelling, several readings', () => {
    const text = [
      '"教室"\t"きょうしつ"\t"classroom, lecture room"',
      '""\t"トイレ"\t"toilet, restroom"',
      '"鞄"\t"かばん, カバン"\t"bag, satchel"',
      '',
    ].join('\r\n');
    expect(parseWordExport(text)).toEqual([
      { line: 1, spelling: '教室', readings: ['きょうしつ'], meaning: 'classroom, lecture room' },
      { line: 2, spelling: '', readings: ['トイレ'], meaning: 'toilet, restroom' },
      { line: 3, spelling: '鞄', readings: ['かばん', 'カバン'], meaning: 'bag, satchel' },
    ]);
  });

  it('reads CSV with quoted commas and doubled quotes, and skips empty rows', () => {
    const text = '﻿"方","かた","side (e.g. ""on my mother\'s side""), way"\n,,\n本,ほん,book';
    expect(parseWordExport(text)).toEqual([
      { line: 1, spelling: '方', readings: ['かた'], meaning: 'side (e.g. "on my mother\'s side"), way' },
      { line: 3, spelling: '本', readings: ['ほん'], meaning: 'book' },
    ]);
  });
});

describe('listNameFromFile', () => {
  it('drops the extension', () => {
    expect(listNameFromFile('agora1-1.txt')).toBe('agora1-1');
    expect(listNameFromFile('Lesson 3.tsv')).toBe('Lesson 3');
    expect(listNameFromFile('.csv')).toBe('Imported words');
  });
});
