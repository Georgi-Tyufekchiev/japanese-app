import { miscLabels } from '@/utils/miscLabels';

describe('JMdict usage codes', () => {
  it('are said in plain words', () => {
    expect(miscLabels(['uk', 'on-mim', 'pol', 'hon', 'hum', 'col'])).toEqual([
      'usually in kana',
      'onomatopoeia',
      'polite',
      'honorific',
      'humble',
      'colloquial',
    ]);
  });

  it('leave out a code with no words', () => {
    expect(miscLabels(['zzz', 'arch', 'toString'])).toEqual(['archaic']);
  });
});
