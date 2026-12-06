import { useEffect, useState } from 'react';

import { getPatternExamples, getPatternInSavedLines, getProbeExamples, getProbeInSavedLines, type PatternExample } from '@/services/db/grammar';
import { getPattern } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import type { TextProbe } from '@/utils/referenceProbe';

import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import { ExampleList, readingText } from './ExampleList';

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

/** A row of a reference page's list: the word large, its meaning under it. */
export function ReferenceRow({ active, onPick, title, meaning }: { active: boolean; onPick: () => void; title: string; meaning: string }) {
  return (
    <button className={`grammar-row${active ? ' active' : ''}`} onClick={onPick}>
      <span lang="ja" className="grammar-row-title">
        {title}
      </span>
      <span className="muted">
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
