import { useEffect, useState } from 'react';

import { getPatternExamples, getPatternInSavedLines, getProbeExamples, getProbeInSavedLines, type PatternExample } from '@/services/db/grammar';
import { getPattern } from '@/utils/grammarPatterns';
import { QUESTION_WORDS, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import type { TextProbe } from '@/utils/referenceProbe';

import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import { ExampleList, readingText } from './ExampleList';

/** What the pane shows: a question word, a way to ask, or the statement → question pairs. */
type Pick = `word:${string}` | `way:${string}` | 'pairs';

interface Sentences {
  corpus: PatternExample[];
  saved: PatternExample[];
}

/**
 * Making questions (KanjiApp's reference page, docs/track-t.md): the question words and the ways to ask in a list, the
 * chosen one beside it with its note, an example, its grammar point and real sentences (the corpus, then the lines the
 * learner saved), and a table of statements turned into questions.
 */
export function Questions() {
  const [picked, setPicked] = useState<Pick>(`word:${QUESTION_WORDS[0].text}`);
  return (
    <div className="grammar-layout">
      <aside className="card grammar-index">
        <div className="grammar-list">
          <div>
            <p className="section-title grammar-group">Question words</p>
            {QUESTION_WORDS.map((word) => (
              <Row key={word.text} id={`word:${word.text}`} picked={picked} onPick={setPicked} title={word.text} meaning={word.meaning} />
            ))}
          </div>
          <div>
            <p className="section-title grammar-group">Ways to ask</p>
            {WAYS_TO_ASK.map((way) => (
              <Row key={way.head} id={`way:${way.head}`} picked={picked} onPick={setPicked} title={way.head} meaning={way.meaning} />
            ))}
          </div>
          <div>
            <p className="section-title grammar-group">From a statement</p>
            <Row id="pairs" picked={picked} onPick={setPicked} title="Statement → question" meaning="How each is made" />
          </div>
        </div>
      </aside>
      {picked === 'pairs' ? <Pairs /> : <ItemPane key={picked} picked={picked} />}
    </div>
  );
}

function Row({ id, picked, onPick, title, meaning }: { id: Pick; picked: Pick; onPick: (id: Pick) => void; title: string; meaning: string }) {
  return (
    <button className={`grammar-row${id === picked ? ' active' : ''}`} onClick={() => onPick(id)}>
      <span lang="ja" className="grammar-row-title">
        {title}
      </span>
      <span className="muted">{meaning}</span>
    </button>
  );
}

const forProbe = async (probe: TextProbe): Promise<Sentences> => {
  const [corpus, saved] = await Promise.all([getProbeExamples(probe, 6), getProbeInSavedLines(probe, 5)]);
  return { corpus, saved };
};

const forPattern = async (patternId: string): Promise<Sentences> => {
  const pattern = getPattern(patternId);
  if (!pattern) return { corpus: [], saved: [] };
  const [corpus, saved] = await Promise.all([getPatternExamples(pattern, 6), getPatternInSavedLines(pattern, 5)]);
  return { corpus, saved };
};

function ItemPane({ picked }: { picked: Pick }) {
  const word = picked.startsWith('word:') ? QUESTION_WORDS.find((w) => `word:${w.text}` === picked) : undefined;
  const way = picked.startsWith('way:') ? WAYS_TO_ASK.find((w) => `way:${w.head}` === picked) : undefined;
  const [sentences, setSentences] = useState<Sentences | null>(null);

  useEffect(() => {
    let active = true;
    const load = word ? forProbe(word.probe) : way ? forPattern(way.patternId) : Promise.resolve({ corpus: [], saved: [] });
    void load.then((found) => active && setSentences(found)).catch(() => active && setSentences({ corpus: [], saved: [] }));
    return () => {
      active = false;
    };
  }, [word, way]);

  const item = word ?? way;
  if (!item) return null;
  const pattern = way ? getPattern(way.patternId) : undefined;
  return (
    <article className="card grammar-pane">
      <h2 className="grammar-title" lang="ja">
        {word ? word.text : way?.head}
        {word && word.reading !== word.text && <span className="muted"> {word.reading}</span>}
      </h2>
      <p className="grammar-meaning">{item.meaning}</p>
      <p className="muted">{item.note}</p>
      <div className="grammar-example">
        <p className="grammar-example-ja" lang="ja">
          <RubyText text={item.example.ja} />
          <SpeakButton text={readingText(item.example.ja)} />
        </p>
        <p className="muted">{item.example.en}</p>
      </div>
      {pattern && (
        <p>
          <button className="link" onClick={() => navigate({ section: 'grammar', patternId: pattern.id })}>
            The grammar point: {pattern.title} →
          </button>
        </p>
      )}
      {sentences && sentences.saved.length > 0 && <ExampleList title="In your saved lines" examples={sentences.saved} empty="" />}
      <ExampleList title="In the example sentences" examples={sentences?.corpus ?? null} empty="No checked example in the corpus yet." />
    </article>
  );
}

function Pairs() {
  return (
    <article className="card grammar-pane">
      <h2 className="grammar-title">A statement into a question</h2>
      <p className="muted">Put a question word where the answer would be, or finish with か (or a rising の in casual speech).</p>
      <ul className="grammar-pairs">
        {STATEMENT_TO_QUESTION.map((pair) => (
          <li key={pair.question}>
            <p className="grammar-pair-statement" lang="ja">
              <RubyText text={pair.statement} />
            </p>
            <p className="grammar-example-ja" lang="ja">
              → <RubyText text={pair.question} />
              <SpeakButton text={readingText(pair.question)} />
            </p>
            <p className="muted">
              {pair.how}{' '}
              <button className="link" onClick={() => navigate({ section: 'grammar', patternId: pair.patternId })}>
                {getPattern(pair.patternId)?.title ?? pair.patternId}
              </button>
            </p>
          </li>
        ))}
      </ul>
    </article>
  );
}
