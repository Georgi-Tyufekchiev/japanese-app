import { useState } from 'react';

import { getPattern } from '@/utils/grammarPatterns';
import { QUESTION_WORDS, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import { stripRuby } from '@/utils/ruby';

import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import { readingText } from './ExampleList';
import { forPattern, forProbe, ReferencePane, ReferenceRow } from './ReferencePane';

/** What the pane shows: a question word, a way to ask, or the statement → question pairs. */
type Pick = `word:${string}` | `way:${string}` | 'pairs';

/**
 * Making questions (KanjiApp's reference page, CLAUDE.md item 12): the question words and the ways to ask in a list, the
 * chosen one beside it with its note, an example, its grammar point and real sentences (the corpus, then the lines the
 * learner saved), and a table of statements turned into questions.
 */
export function Questions() {
  const [picked, setPicked] = useState<Pick>(`word:${QUESTION_WORDS[0].text}`);
  const word = QUESTION_WORDS.find((w) => `word:${w.text}` === picked);
  const way = WAYS_TO_ASK.find((w) => `way:${w.head}` === picked);
  return (
    <div className="grammar-layout">
      <aside className="card grammar-index questions-index">
        <div className="grammar-list">
          <div>
            <p className="section-title grammar-group">Question words</p>
            {QUESTION_WORDS.map((w) => (
              <ReferenceRow key={w.text} active={picked === `word:${w.text}`} onPick={() => setPicked(`word:${w.text}`)} title={w.text} meaning={w.meaning} />
            ))}
          </div>
          <div>
            <p className="section-title grammar-group">Ways to ask</p>
            {WAYS_TO_ASK.map((w) => (
              <ReferenceRow key={w.head} active={picked === `way:${w.head}`} onPick={() => setPicked(`way:${w.head}`)} title={w.head} meaning={w.meaning} />
            ))}
          </div>
          <div>
            <p className="section-title grammar-group">From a statement</p>
            <ReferenceRow active={picked === 'pairs'} onPick={() => setPicked('pairs')} title="Statement → question" meaning="How each is made" />
          </div>
        </div>
      </aside>
      {word ? (
        <ReferencePane key={picked} head={word.text} reading={word.reading} meaning={word.meaning} note={word.note} example={word.example} load={() => forProbe(word.probe)} />
      ) : way ? (
        <ReferencePane key={picked} head={way.head} meaning={way.meaning} note={way.note} example={way.example} patternId={way.patternId} load={() => forPattern(way.patternId)} />
      ) : (
        <Pairs />
      )}
    </div>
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
              <RubyText text={pair.how} />{' '}
              <button className="link" onClick={() => navigate({ section: 'grammar', patternId: pair.patternId })}>
                {stripRuby(getPattern(pair.patternId)?.title ?? pair.patternId)}
              </button>
            </p>
          </li>
        ))}
      </ul>
    </article>
  );
}
