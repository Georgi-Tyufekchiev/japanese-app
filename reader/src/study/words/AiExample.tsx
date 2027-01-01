import { useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

import { breakDownText, type SentenceBreakdown } from '@/services/db/breakdown';
import { saveLine } from '@/services/db/savedLines';
import { getWordKnowledge } from '@/services/db/wordStates';

import { findExample, type ExampleResult, type ExampleWord } from '../../ai/example';
import { aiTranslationBy } from '../../ai/kept';
import type { CheckPiece } from '../../ai/tasks';
import { AI_SETTINGS_KEY, PROBLEM_TEXT, readAiSettings } from '../../ai/translate';
import { useAiEnabled } from '../../ai/useAiEnabled';
import { SentenceRuby } from '../../ui/SentenceRuby';
import { SpeakButton } from '../../ui/SpeakButton';

type State =
  | { status: 'idle' }
  | { status: 'working' }
  | { status: 'shown'; result: Extract<ExampleResult<SentenceBreakdown>, { ok: true }>; model: string; kept: boolean }
  | { status: 'none'; text: string };

/** The sentence's pieces as the code check reads them, with what the learner knows of each word. */
async function analyse(japanese: string) {
  const detail = await breakDownText(japanese);
  const ids = detail.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : []));
  const knowledge = await getWordKnowledge(ids);
  const pieces: CheckPiece[] = detail.pieces.map((p) =>
    p.kind === 'word'
      ? { kind: 'word', wordId: p.match.word.id, known: knowledge.get(p.match.word.id) ?? 'new' }
      : p.kind === 'unknown'
        ? { kind: 'unknown', ...(p.sound ? { sound: true as const } : {}), ...(p.name ? { name: true as const } : {}) }
        : { kind: p.kind },
  );
  return { pieces, detail };
}

/**
 * An example the AI wrote for this word (breakdown.md 5, R8b), on a click: shown only when the breakdown covers it, it
 * holds the word and at most one other word is new to the learner. Marked ✦; **Keep** saves it as a saved line (so it
 * reaches KanjiApp as the AI's), anything not kept is not stored.
 */
export function AiExample({ word, onKept }: { word: ExampleWord; onKept: () => void }) {
  const enabled = useAiEnabled();
  const [state, setState] = useState<State>({ status: 'idle' });
  /** Another word: the old example is not about it, and a late one must not show under it. */
  const shown = useRef(word.id);
  shown.current = word.id;
  useEffect(() => setState({ status: 'idle' }), [word.id]);
  if (!enabled) return null;

  const write = async () => {
    setState({ status: 'working' });
    try {
      const result = await findExample(word, (request) => browser.runtime.sendMessage(request), analyse);
      if (shown.current !== word.id) return;
      if (!result.ok) {
        setState({ status: 'none', text: result.problem === 'none-passed' ? 'No example that fits what you know came out this time.' : PROBLEM_TEXT[result.problem] });
        return;
      }
      // The model's name is Settings' choice (the answer is kept under it), for the mark on a kept line.
      const model = readAiSettings((await browser.storage.local.get(AI_SETTINGS_KEY))[AI_SETTINGS_KEY]).model;
      if (shown.current === word.id) setState({ status: 'shown', result, model, kept: false });
    } catch {
      if (shown.current === word.id) setState({ status: 'none', text: PROBLEM_TEXT.interrupted });
    }
  };

  const keep = async () => {
    if (state.status !== 'shown') return;
    const { result, model } = state;
    await saveLine({
      text: result.example.japanese,
      translation: result.example.english,
      translationBy: aiTranslationBy(model),
      card: null,
      wordId: word.id,
      sourceKind: 'text',
      sourceRef: aiTranslationBy(model),
      sourceTitle: 'Written by the AI ✦',
      startMs: null,
      endMs: null,
    });
    setState({ ...state, kept: true });
    onKept();
  };

  return (
    <section>
      <h3 className="section-title">Example by the AI</h3>
      {state.status === 'idle' && (
        <button className="button outline" onClick={() => void write()}>
          ✦ Write an example for {word.word}
        </button>
      )}
      {state.status === 'working' && <p className="muted">✦ Writing one (a few seconds)…</p>}
      {state.status === 'none' && (
        <p className="muted">
          ✦ {state.text}{' '}
          <button className="link" onClick={() => void write()}>
            Try again
          </button>
        </p>
      )}
      {state.status === 'shown' && (
        <div className="card-sentence">
          <div title="✦ Written by the AI on this PC; the English may be off">
            <SentenceRuby pieces={state.result.detail.pieces} className="card-sentence-ja" />
            <p className="muted">
              <span className="ai-mark">✦ </span>
              {state.result.example.english}
            </p>
            <p className="muted">
              {state.kept ? (
                'Kept: it is now one of this word’s saved lines.'
              ) : (
                <button className="link" onClick={() => void keep()}>
                  Keep as a saved line
                </button>
              )}
            </p>
          </div>
          <SpeakButton text={state.result.example.japanese} label="Read the sentence aloud" />
        </div>
      )}
    </section>
  );
}
