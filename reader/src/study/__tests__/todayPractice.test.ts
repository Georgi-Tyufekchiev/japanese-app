// Today and Practice as drawn (docs/pc-next/README.md D2), and the front of a flashcard: static markup, no DOM.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Flashcard } from '@/types/review';

import type { CardDetails } from '../review/cardDetails';
import { SplitCard } from '../review/FlashcardSession';
import { PracticeBoard } from '../review/PracticeView';
import { useRounds, type Hub } from '../review/rounds';
import { TodayBoard, type Today } from '../TodayView';

const LONG = 'A very long list name that the learner typed in one go and never shortened at all';

function hub(over: Partial<Hub> = {}): Hub {
  return {
    source: { kind: 'all' },
    lists: Array.from({ length: 34 }, (_, i) => ({ id: i + 1, name: i === 0 ? LONG : `List ${i + 1}`, kanjiCount: 1, wordCount: 1 }) as Hub['lists'][number]),
    counts: { writing: { due: 2, fresh: 1 }, main: { due: 5, fresh: 0 }, mine: { due: 0, fresh: 0 } },
    dueElsewhere: 0,
    waiting: 8,
    canPractise: { writing: true, main: true, mine: false },
    canPractiseProduction: true,
    canLearnNew: { writing: false, main: false, mine: false },
    practiceCount: 10,
    tricky: [],
    slipping: 0,
    mix: { kanji: 5, verbs: 5, adjectives: 5, verbListId: null, adjectiveListId: null, extraLists: [] },
    mixCounts: { kanji: 5, verbs: 0, adjectives: 0, extras: [] },
    started: 20,
    drillSource: { kind: 'started' } as Hub['drillSource'],
    ...over,
  };
}

function today(h: Hub): Today {
  return {
    now: new Date('2026-10-06T09:00:00'),
    plan: { streak: { days: 0, activeToday: false }, done: { writing: 0, flashcards: 0 } } as Today['plan'],
    kanji: null,
    source: { kind: 'all' },
    lists: h.lists,
    tama: { title: 'At home', detail: 'Resting', note: { ja: 'ねている', en: 'Sleeping' }, atGate: false },
    words: { known: 3, mine: 4 },
    calendar: [],
    tricky: [],
    dailySolved: 0,
    hub: h,
  };
}

/** A board with the rounds it would have on the page. */
function draw(board: (rounds: ReturnType<typeof useRounds>) => ReactElement, h: Hub): string {
  const Page = () => board(useRounds(() => undefined, { state: 'ready', value: h } as Parameters<typeof useRounds>[1]));
  return renderToStaticMarkup(createElement(Page));
}

const todayHtml = (h: Hub) => draw((rounds) => createElement(TodayBoard, { today: today(h), hub: h, rounds }), h);
const practiceHtml = (h: Hub) => draw((rounds) => createElement(PracticeBoard, { hub: h, rounds }), h);

describe('Today', () => {
  it('has one filled Start (START_ORDER), Writing first in the table, and the four count columns', () => {
    const html = todayHtml(hub());
    expect(html).toContain('8 to review');
    expect(html).toContain('8 more later');
    expect(html).toContain('Start Kanji →');
    expect(html.match(/class="button"/g)).toHaveLength(1);
    expect(html).toMatch(/<th>Queue<\/th><th>Due<\/th><th>New<\/th><th>Left<\/th>/);
    expect(html.indexOf('With the pen')).toBeLessThan(html.indexOf('Started kanji and their words'));
    expect(html).toContain(LONG);
  });

  it('hides the art from screen readers', () => {
    expect(todayHtml(hub())).toMatch(/<svg class="td-art"[^>]*aria-hidden="true"/);
  });

  it('with nothing left has no Start, and still offers the kanji due outside the source', () => {
    const empty = { due: 0, fresh: 0 };
    const html = todayHtml(hub({ counts: { writing: empty, main: empty, mine: empty }, waiting: 0, dueElsewhere: 2 }));
    expect(html).not.toContain('Start ');
    expect(html).not.toContain('class="button"');
    expect(html).toContain('2 kanji are due outside');
    expect(html).toContain('All done for today');
  });
});

describe('Practice', () => {
  it('keeps an activity that cannot start, with the reason', () => {
    const html = practiceHtml(hub({ started: 0, canPractiseProduction: false, mixCounts: { kanji: 0, verbs: 0, adjectives: 0, extras: [] } }));
    for (const title of ['Mixed review', 'English → Japanese', 'A list’s words', 'Compounds', 'Readings', 'Listening', 'Fill the gap', 'Tricky kanji']) {
      expect(html).toContain(title);
    }
    expect(html).toContain('Nothing ready');
    expect(html).toContain('None ready yet');
    expect(html).toContain('Write a few kanji first.');
    expect(html).toContain('No tricky kanji right now');
    expect(html).not.toContain('Keeps slipping');
  });
});

describe('the front of a card', () => {
  const card: Flashcard = { kind: 'word', refId: 1, label: '橋', reading: 'はし', conjugation: null, furigana: [], meaning: 'bridge', memory: null, isNew: false };
  const loaded = { kind: 'word', word: { meanings: ['bridge'], sentences: [{ japanese: 'あの橋です。', english: 'That bridge.' }] }, example: null } as unknown as CardDetails;

  it('holds nothing of the answer, even once it is loaded', () => {
    const html = renderToStaticMarkup(
      createElement(SplitCard, {
        id: '1',
        card,
        style: 'read',
        spoken: 'はし',
        showBack: false,
        loaded,
        failed: false,
        politeVerbs: false,
        frontReading: false,
        hint: false,
        onHint: () => undefined,
        onReveal: () => undefined,
      }),
    );
    expect(html).toContain('橋');
    expect(html).toContain('show the answer');
    expect(html).not.toMatch(/bridge|はし|あの/);
  });
});
