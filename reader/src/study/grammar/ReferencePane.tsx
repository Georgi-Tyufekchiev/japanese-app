import { useEffect, useState } from 'react';

import {
  getGrammarSettings,
  getPatternExamples,
  getPatternInSavedLines,
  getProbeExamples,
  getProbeInSavedLines,
  type PatternExample,
} from '@/services/db/grammar';
import { getPattern } from '@/utils/grammarPatterns';
import { itemLesson } from '@/utils/referenceLesson';
import { stripRuby } from '@/utils/ruby';
import type { TextProbe } from '@/utils/referenceProbe';

import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import { ExampleList, readingText } from './ExampleList';
import './referenceLesson.css';

/** Corpus sentences and the learner's saved lines for an item of a reference page (Making questions, Connectors). */
export interface Sentences {
  corpus: PatternExample[];
  saved: PatternExample[];
}

export const forProbe = async (probe: TextProbe): Promise<Sentences> => {
  const [corpus, saved] = await Promise.all([getProbeExamples(probe, 6), getProbeInSavedLines(probe, 5)]);
  return { corpus, saved };
};

/** `search`: only sentences containing one of these spellings (one verb of a pattern that finds several, utils/giving.ts). */
export const forPattern = async (patternId: string, search?: string[]): Promise<Sentences> => {
  const found = getPattern(patternId);
  if (!found) return { corpus: [], saved: [] };
  const pattern = search ? { ...found, search, searchRoles: undefined } : found;
  const [corpus, saved] = await Promise.all([getPatternExamples(pattern, 6), getPatternInSavedLines(pattern, 5)]);
  return { corpus, saved };
};

// One read for the rows that mount together, dropped once it settles so the next page reads the lesson afresh.
let pendingLesson: Promise<number | null> | null = null;

/** The learner's lesson (the `grammar` setting `lesson`), or null when none is set or until it is read. */
function useMyLesson(): number | null {
  const [lesson, setLesson] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    pendingLesson ??= getGrammarSettings()
      .then((s) => s.lesson)
      .catch(() => null)
      .finally(() => {
        pendingLesson = null;
      });
    void pendingLesson.then((l) => active && setLesson(l));
    return () => {
      active = false;
    };
  }, []);
  return lesson;
}

/**
 * A row of a reference page's list: the word large, its meaning under it; with `patternId`, the pattern's lesson at
 * the right, and the row dimmed (never hidden) when that lesson is after the learner's.
 */
export function ReferenceRow({
  active,
  onPick,
  title,
  meaning,
  patternId,
}: {
  active: boolean;
  onPick: () => void;
  title: string;
  meaning: string;
  patternId?: string;
}) {
  const { lesson, later } = itemLesson(patternId, useMyLesson());
  return (
    <button className={`grammar-row${active ? ' active' : ''}${later ? ' reference-later' : ''}`} onClick={onPick}>
      <span className="grammar-row-top">
        <span lang="ja" className="grammar-row-title">
          {title}
        </span>
        {lesson !== null && <span className="muted grammar-row-counts">MNN {lesson}</span>}
      </span>
      <span className="muted reference-row-meaning">
        <RubyText text={meaning} />
      </span>
    </button>
  );
}

/**
 * The chosen item of a reference page: its note and example, the grammar point it belongs to, the lines the learner
 * saved and the corpus sentences found by `load` (fetched when the item is chosen).
 */
export function ReferencePane({
  head,
  reading,
  meaning,
  note,
  example,
  patternId,
  load,
}: {
  head: string;
  reading?: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  patternId?: string;
  /** None: the item has no real sentences (やる, utils/giving.ts). */
  load?: () => Promise<Sentences>;
}) {
  const [sentences, setSentences] = useState<Sentences | null>(null);
  useEffect(() => {
    if (!load) return;
    let active = true;
    // The pane is remounted for each item (key), so `load` is fixed for its life.
    void load()
      .then((found) => active && setSentences(found))
      .catch(() => active && setSentences({ corpus: [], saved: [] }));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pattern = patternId ? getPattern(patternId) : undefined;
  return (
    <article className="card grammar-pane">
      <h2 className="grammar-title" lang="ja">
        {head}
        {reading && reading !== head && <span className="muted"> {reading}</span>}
      </h2>
      <p className="grammar-meaning">
        <RubyText text={meaning} />
      </p>
      <p className="muted">
        <RubyText text={note} />
      </p>
      <div className="grammar-example">
        <p className="grammar-example-ja" lang="ja">
          <RubyText text={example.ja} />
          <SpeakButton text={readingText(example.ja)} />
        </p>
        <p className="muted">{example.en}</p>
      </div>
      {pattern && (
        <p>
          <button className="link" onClick={() => navigate({ section: 'grammar', patternId: pattern.id })}>
            The grammar point: {stripRuby(pattern.title)} →
          </button>
        </p>
      )}
      {sentences && sentences.saved.length > 0 && <ExampleList title="In your saved lines" examples={sentences.saved} empty="" />}
      {load && <ExampleList title="In the example sentences" examples={sentences?.corpus ?? null} empty="No checked example in the corpus yet." />}
    </article>
  );
}
