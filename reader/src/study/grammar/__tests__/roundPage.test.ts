// While a round is open the whole page must not say the answer: the real Grammar and Mined markup. Static, no DOM.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));
vi.mock('@/services/db/connection', () => ({ getDatabase: () => ({}) }));

const loads = vi.hoisted(() => vi.fn(() => ({ found: null, retry: () => {}, more: () => {} })));
vi.mock('../useFamiliar', () => ({ useFamiliar: loads }));

import { getPattern } from '@/utils/grammarPatterns';
import type { SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';
import { stripRuby } from '@/utils/ruby';

import { MinedLine } from '../../MinedView';
import { SentenceStudy, type RowExtra } from '../../SentenceStudy';
import { trail, type Origin } from '../../trail';
import { SavedLineStudy } from '../../words/SavedLineStudy';
import { originId, type Example } from '../familiar';
import { arrowStep, GrammarView } from '../GrammarView';
import { startRound } from '../round';

const pattern = getPattern('te-mo-ii')!;
const ENGLISH = 'SECRETENGLISH';

const pieces = [{ kind: 'punctuation', text: '。', start: 0 } as Piece];
const example: Example = {
  key: '窓',
  breakdown: { text: '窓', pieces, kanji: {} },
  highlight: [],
  english: ENGLISH,
  englishAi: false,
  source: 'A video',
  sourceId: 'youtube:a',
  clipKey: null,
  keys: [],
  url: null,
  occurrences: [],
  uncertain: false,
};

/** Just enough of a tab for the app's own trail. */
function openTab(hash: string) {
  let state: unknown = null;
  vi.stubGlobal('window', {
    location: { hash },
    history: {
      get state() {
        return state;
      },
      pushState: (next: unknown) => (state = next),
      replaceState: (next: unknown) => (state = next),
      go: () => {},
    },
  });
  trail.arrive();
}

const round = (from?: Origin) => trail.keepPractice({ from: originId(from), round: startRound(pattern.id, [{ example }]) });

/** What is read on the page: tags and furigana taken out. */
const read = (html: string) => html.replace(/<rt>.*?<\/rt>|<rp>.*?<\/rp>/g, '').replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'");
const answers = [pattern.meaning, pattern.formation, pattern.note, pattern.group, pattern.title].map(stripRuby);

describe('the Grammar page during a round', () => {
  beforeEach(() => openTab('#/grammar'));

  const page = () => renderToStaticMarkup(createElement(GrammarView));
  const line: Origin = { kind: 'line', lineKey: 'L', source: 'all' };

  it('says all of it without one', () => {
    trail.keepPlace('grammar', { tab: 'patterns', pattern: pattern.id, from: undefined, practice: undefined });
    const text = read(page());
    for (const answer of answers) expect(text).toContain(answer);
  });

  it('reads the pattern’s examples once for the list and the practice, with or without a round', () => {
    trail.keepPlace('grammar', { tab: 'patterns', pattern: pattern.id, from: line, practice: undefined });
    for (const start of [() => {}, () => round(line)]) {
      start();
      loads.mockClear();
      page();
      expect(loads).toHaveBeenCalledTimes(1);
      expect(loads).toHaveBeenCalledWith(pattern, line);
    }
  });

  it('draws the round, the tabs and the way back, and nothing that answers it', () => {
    trail.keepPlace('grammar', { tab: 'patterns', pattern: pattern.id, from: line });
    round(line);
    const html = page();
    for (const part of ['class="practice open"', '>Reveal<', 'Particles', 'Back to line']) expect(html).toContain(part);
    for (const gone of ['grammar-index', 'grammar-pane-head', 'grammar-row']) expect(html).not.toContain(gone);
    for (const answer of [...answers, ENGLISH]) {
      expect(read(html)).not.toContain(answer);
      expect(html).not.toContain(answer);
    }
  });

  it('has the one way back on every tab', () => {
    trail.keepPlace('grammar', { tab: 'numbers', pattern: pattern.id, from: line });
    expect(page().match(/Back to line/g)).toHaveLength(1);
  });

  it('does not move to another pattern by the arrows', () => {
    const ids = ['a', 'b', 'c'];
    expect([arrowStep('ArrowDown', ids, 'b', false), arrowStep('ArrowUp', ids, 'b', false)]).toEqual(['c', 'a']);
    expect(arrowStep('ArrowDown', ids, 'b', true)).toBeNull();
    expect(arrowStep('ArrowDown', ids, 'c', false)).toBeNull();
  });
});

describe('a mined line during a round', () => {
  const line = { key: 'L', text: '窓を開けてもいいですか。', translation: ENGLISH, translationBy: null, sourceKind: 'youtube', sourceRef: 'a', sourceTitle: 'A video', startMs: 0 } as SavedLine;

  it('gives its pane to the round, and comes back to it by the trail', () => {
    openTab('#/mined');
    trail.keepPlace('mined', { source: 'all', line: 'L' });
    round({ kind: 'line', lineKey: 'L', source: 'all' });
    const html = renderToStaticMarkup(
      createElement(SavedLineStudy, { line, source: 'all', onOpenWord: () => {}, practising: pattern.id, onPractising: () => {} }),
    );
    expect(html).toContain('>Reveal<');
    for (const answer of [...answers, ENGLISH, line.text]) expect(read(html)).not.toContain(answer);
  });

  it('has its English put away in the list', () => {
    const row = (hideEnglish: boolean) =>
      renderToStaticMarkup(createElement(MinedLine, { line, word: null, showSource: false, selected: true, hideEnglish, onSelect: () => {}, onOpenWord: () => {}, onDelete: () => {} }));
    expect(row(false)).toContain(ENGLISH);
    expect(row(true)).not.toContain(ENGLISH);
  });

  it('is kept by each visit for itself, and dropped with another line', () => {
    openTab('#/mined');
    trail.keepPlace('mined', { line: 'A' });
    trail.keepPractice({ mark: 1 });
    trail.step();
    trail.keepPlace('mined', { line: 'B' });
    expect(trail.readPractice()).toBeUndefined();
    trail.keepPractice({ mark: 2 });
    expect(trail.readPractice()).toEqual({ mark: 2 });
    trail.keepPlace('mined', { line: 'B' });
    expect(trail.readPractice()).toEqual({ mark: 2 });
    trail.keepPlace('mined', { line: 'C' });
    expect(trail.readPractice()).toBeUndefined();
  });
});

describe('the grammar rows of a mined line', () => {
  it('read examples for the opened one only', () => {
    const text = '撮ってもいい';
    const taken = { word: { id: 1, word: '撮る', reading: 'とる', meaning: 'take', conjugation: 'v5r', furigana: [{ text: '撮る' }], senses: [] }, steps: ['て-form', 'てもいい: may …'] };
    const breakdown = { text, pieces: [{ kind: 'word', text, start: 0, match: taken, furigana: [{ text }], alternatives: [] } as unknown as Piece], kanji: {} };
    const render = vi.fn(() => 'EXTRA');
    const html = (open: string[]) => {
      const rowExtra: RowExtra = { open: new Set(open), onToggle: () => {}, render };
      return renderToStaticMarkup(createElement(SentenceStudy, { breakdown, knowledge: new Map(), onOpenWord: () => {}, rowExtra }));
    };
    expect(html([])).not.toContain('EXTRA');
    expect(render).not.toHaveBeenCalled();
    expect(html([pattern.id])).toContain('EXTRA');
    expect(render).toHaveBeenCalledTimes(1);
  });
});
