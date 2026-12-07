import {
  CERTAINTY_DIAGRAM_TEXTS,
  CERTAINTY_DIAGRAMS,
  CERTAINTY_ENDINGS_GROUP,
  CERTAINTY_NOTE,
  CERTAINTY_SCALE,
  EVIDENCE_NOTE,
  EVIDENCE_SOURCES,
} from '@/utils/diagrams/certainty';
import { diagramById, diagramFor } from '@/utils/grammarDiagrams';
import { getPattern } from '@/utils/grammarPatterns';
import { REFRESHERS } from '@/utils/grammarRefreshers';
import { ENDING_COMPARISONS, ENDING_GROUPS, SENTENCE_ENDINGS } from '@/utils/sentenceEndings';

const EVIDENCE_ENDINGS = EVIDENCE_SOURCES.flatMap((source) => source.endings);
const comparison = (title: string) => ENDING_COMPARISONS.find((c) => c.title === title);
const endingOf = (patternId: string) => SENTENCE_ENDINGS.find((e) => e.patternId === patternId);

describe('certainty diagrams', () => {
  it('are How sure and Based on, for the guessing endings', () => {
    expect(CERTAINTY_DIAGRAMS.map((d) => [d.kind, d.id, d.title, d.patternIds])).toEqual([
      ['certainty', 'certainty', 'How sure', ['hazu', 'deshou', 'kamoshirenai']],
      ['certainty', 'evidence', 'Based on', ['sou-looks', 'you-da', 'mitai', 'sou-hearsay', 'rashii']],
    ]);
    for (const d of CERTAINTY_DIAGRAMS) {
      expect(diagramById(d.id)).toBe(d);
      for (const id of d.patternIds) {
        expect([id, getPattern(id)?.id]).toEqual([id, id]);
        expect(diagramFor(id)?.id).toBe(d.id);
      }
    }
  });

  it('draws a part for every pattern it names, and nothing else', () => {
    const [scale, evidence] = CERTAINTY_DIAGRAMS;
    expect(CERTAINTY_SCALE.map((s) => s.patternId)).toEqual(scale.patternIds);
    expect(EVIDENCE_ENDINGS.map((e) => e.patternId)).toEqual(evidence.patternIds);
  });

  it('draws the endings the Sentence endings page lists for those patterns', () => {
    for (const item of [...CERTAINTY_SCALE, ...EVIDENCE_ENDINGS]) {
      expect([item.patternId, item.ending]).toEqual([item.patternId, endingOf(item.patternId)?.head]);
    }
  });

  it('orders How sure from the surest, as the page’s table does', () => {
    expect(CERTAINTY_SCALE.map((s) => [s.ending, s.label])).toEqual([
      ['はず', 'Sure'],
      ['でしょう', 'Fairly sure'],
      ['かもしれない', 'Not sure'],
    ]);
    const table = comparison('はず・でしょう・かもしれない');
    expect(table?.heads).toEqual(CERTAINTY_SCALE.map((s) => s.ending));
    const sure = table?.rows.find((row) => row.label === 'How sure')?.cells ?? [];
    expect(sure).toEqual(['Sure, from what you know', 'Fairly sure', 'Not sure']);
    CERTAINTY_SCALE.forEach((s, i) => expect(sure[i].startsWith(s.label)).toBe(true));
    expect(CERTAINTY_NOTE).toBe('はず: from what you know');
    expect(REFRESHERS.kamoshirenai.points).toContain('Less sure than でしょう');
  });

  it('puts each ending under the source the page’s table gives it', () => {
    expect(EVIDENCE_SOURCES.map((s) => [s.key, s.label, s.endings.map((e) => [e.ending, e.label])])).toEqual([
      ['see', 'What you see', [['そう', 'Looks …']]],
      [
        'notice',
        'What you notice',
        [
          ['ようだ', 'More formal'],
          ['みたい', 'Casual'],
        ],
      ],
      [
        'hear',
        'What you heard',
        [
          ['そうだ', 'Passes it on'],
          ['らしい', 'Adds your judgment'],
        ],
      ],
    ]);
    const table = comparison('そう・そうだ・らしい・みたい');
    const basedOn = table?.rows.find((row) => row.label === 'Based on')?.cells ?? [];
    const cell = (head: string) => basedOn[table?.heads.indexOf(head) ?? -1];
    expect([cell('そう'), cell('みたい'), cell('そうだ'), cell('らしい')]).toEqual([
      'What you see',
      'What you notice',
      'What you were told',
      'What you heard or read',
    ]);
    // The sources' own words: ようだ from what you notice, らしい from what you heard, and how the pairs differ.
    expect(REFRESHERS['you-da'].points[0]).toBe('It seems, from what you notice');
    expect(REFRESHERS['you-da'].notes).toContain('More formal than みたい, as in a report');
    expect(endingOf('mitai')?.note.startsWith('The casual ようだ.')).toBe(true);
    expect(REFRESHERS.rashii.points[0]).toBe('I hear / it seems, from what you heard');
    expect(REFRESHERS.rashii.notes).toContain('Adds your own judgment; そうだ and って just pass on what you heard');
    expect(endingOf('sou-looks')?.meaning.startsWith('looks …')).toBe(true);
  });

  it('keeps the two そう apart in its note, as sou-hearsay’s points do', () => {
    expect(EVIDENCE_NOTE).toBe('ます-stem + そう, plain form + そうだ');
    expect(REFRESHERS['sou-hearsay'].points.slice(0, 2)).toEqual(['Plain form + そうだ: I hear that', 'vs ます-stem + そう: looks like']);
  });

  it('sits by the Sentence endings group whose endings it draws', () => {
    const group = ENDING_GROUPS.find((g) => g.title === CERTAINTY_ENDINGS_GROUP);
    const patterns = group?.endings.map((e) => e.patternId) ?? [];
    expect(patterns).toEqual(expect.arrayContaining(CERTAINTY_DIAGRAMS.flatMap((d) => d.patternIds)));
  });

  it('lists every label for the furigana check', () => {
    const texts = CERTAINTY_DIAGRAM_TEXTS.map((t) => t.text);
    for (const item of [...CERTAINTY_SCALE, ...EVIDENCE_ENDINGS]) expect(texts).toEqual(expect.arrayContaining([item.ending, item.label]));
    expect(texts).toEqual(expect.arrayContaining([CERTAINTY_NOTE, EVIDENCE_NOTE, ...EVIDENCE_SOURCES.map((s) => s.label)]));
    expect(new Set(CERTAINTY_DIAGRAM_TEXTS.map((t) => t.where)).size).toBe(CERTAINTY_DIAGRAM_TEXTS.length);
  });
});
