import { parseRubyText, stripRuby } from '../ruby';
import { hasRuby, noteAtoms, noteGroups } from '../rubyNote';

/** The groups as text, one string per group: "|" joins the atoms of a group, a trailing "_" marks a space after it. */
const shape = (text: string) =>
  noteGroups(text).map((g) => g.atoms.map((a) => (a.reading ? `${a.text}/${a.reading}` : a.text)).join('|') + (g.space ? '_' : ''));

describe('noteAtoms', () => {
  it('keeps an English word whole and marks the space after it', () => {
    expect(noteAtoms(parseRubyText('as for me'))).toEqual([
      { text: 'as', space: true, japanese: false },
      { text: 'for', space: true, japanese: false },
      { text: 'me', space: false, japanese: false },
    ]);
  });

  it('cuts Japanese into single characters', () => {
    expect(noteAtoms(parseRubyText('食べる')).map((a) => a.text)).toEqual(['食', 'べ', 'る']);
    expect(noteAtoms(parseRubyText('食べる')).every((a) => a.japanese)).toBe(true);
  });

  it('keeps an annotated base as one atom with its reading', () => {
    expect(noteAtoms(parseRubyText('日本語[にほんご]を話[はな]す'))).toEqual([
      { text: '日本語', reading: 'にほんご', space: false, japanese: true },
      { text: 'を', space: false, japanese: true },
      { text: '話', reading: 'はな', space: false, japanese: true },
      { text: 'す', space: false, japanese: true },
    ]);
  });

  it('mixes English and Japanese in one line', () => {
    expect(noteAtoms(parseRubyText('Say 何[なに]も: nothing')).map((a) => a.text)).toEqual(['Say', '何', 'も', ':', 'nothing']);
  });

  it('does not turn an English word beside a kanji into a ruby base', () => {
    expect(hasRuby(parseRubyText('verb [plain form] + 食べる'))).toBe(false);
  });

  it('collapses runs of white space and ignores leading space', () => {
    expect(noteAtoms(parseRubyText('  a   b  ')).map((a) => [a.text, a.space])).toEqual([
      ['a', true],
      ['b', true],
    ]);
  });
});

describe('noteGroups', () => {
  it('has one group per English word and per Japanese character', () => {
    expect(shape('as for 私は')).toEqual(['as_', 'for_', '私', 'は']);
  });

  it('puts the reading on the ruby base', () => {
    expect(shape('何[なに]も')).toEqual(['何/なに', 'も']);
  });

  it('keeps a closing mark with what it closes', () => {
    expect(shape('食べる。')).toEqual(['食', 'べ', 'る|。']);
    expect(shape('何[なに]、どこ')).toEqual(['何/なに|、', 'ど', 'こ']);
    expect(shape('「行く」と')).toEqual(['「|行', 'く|」', 'と']);
  });

  it('keeps an opening bracket with what it opens', () => {
    expect(shape('本[ほん]（私[わたし]の）')).toEqual(['本/ほん', '（|私/わたし', 'の|）']);
  });

  it('leaves literal parentheses untouched and keeps them with their letters', () => {
    expect(shape('日曜日(に)行きます')).toEqual(['日', '曜', '日', '(|に|)', '行', 'き', 'ま', 'す']);
    // …and the text itself is not changed by the markup parser.
    expect(stripRuby('日曜日(に)行きます')).toBe('日曜日(に)行きます');
    expect(stripRuby('日曜日[にちようび](に)行[い]きます')).toBe('日曜日(に)行きます');
  });

  it('does not break before an English closing mark that follows a space-free word', () => {
    expect(shape('(not 高い)')).toEqual(['(not_', '高', 'い|)']);
  });

  it('takes a text with no brackets as it is', () => {
    const text = 'Marks what you are talking about, not who does it';
    expect(hasRuby(parseRubyText(text))).toBe(false);
    expect(noteGroups(text).map((g) => g.atoms.map((a) => a.text).join(''))).toEqual(text.split(' '));
  });

  it('accepts segments as well as text', () => {
    expect(noteGroups(parseRubyText('私[わたし]は'))).toEqual(noteGroups('私[わたし]は'));
  });

  it('gives no group for an empty text', () => {
    expect(noteGroups('')).toEqual([]);
  });
});

describe('hasRuby', () => {
  it('is true only when a reading is present', () => {
    expect(hasRuby(parseRubyText('私[わたし]'))).toBe(true);
    expect(hasRuby(parseRubyText('私'))).toBe(false);
    // A bracket with no kanji before it is not an annotation.
    expect(hasRuby(parseRubyText('の[note]'))).toBe(false);
  });
});

describe('stripRuby', () => {
  it('returns text without brackets untouched, even with a literal bar', () => {
    expect(stripRuby('noun | adjective')).toBe('noun | adjective');
    expect(stripRuby('')).toBe('');
  });

  it('removes the readings and keeps the rest', () => {
    expect(stripRuby('私[わたし]は学生[がくせい]です')).toBe('私は学生です');
    expect(stripRuby('|お茶[おちゃ]を飲[の]む')).toBe('お茶を飲む');
    expect(stripRuby('私［わたし］')).toBe('私');
  });

  it('keeps a bracket that is not an annotation', () => {
    expect(stripRuby('verb [plain form]')).toBe('verb [plain form]');
  });
});
