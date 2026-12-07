import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  answerFields,
  buildNumberRound,
  checkNumberAnswer,
  NUMBER_LISTENING_KINDS,
  NUMBER_SIZES,
  NUMBER_SLOWER,
  spokenChunks,
  type AnswerField,
  type NumberAnswer,
  type NumberCheck,
  type NumberItem,
  type NumberListeningKind,
  type NumberSize,
} from '@/utils/numberListening';

import { speakJapaneseParts, stopSpeaking } from '../../speech';
import { cleanDigits, isAnswerComplete, isTyping, listenKeyAction, rightLabel } from './numberListeningInput';

/** Says an item part by part, so the hour doesn't run into the minutes. */
const say = (spoken: string, slower = false) =>
  void speakJapaneseParts(spokenChunks(spoken), { slower: slower ? NUMBER_SLOWER : 1 });

type Kind = NumberListeningKind | 'mix';

const ROUND_SIZE = 10;
/** A fresh seed per round, made here at the edge: the round itself is pure (as the phone's grammar drill does). */
const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

interface Settings {
  kind: Kind;
  size: NumberSize;
}

/** The written form with its reading under it; a click says it. */
function Heard({ item }: { item: NumberItem }) {
  return (
    <button type="button" className="nl-heard" title="Hear it" onClick={() => say(item.spoken)}>
      <span className="nl-written" lang="ja">
        {item.written}
      </span>
      <span className="nl-reading muted" lang="ja">
        {item.spoken}
      </span>
    </button>
  );
}

/** One field of the answer: digits with their suffix, or a group of choices. */
function Field({
  field,
  item,
  value,
  onChange,
  checked,
  right,
  first,
}: {
  field: AnswerField;
  item: NumberItem;
  value: string;
  onChange: (value: string) => void;
  checked: boolean;
  right: boolean | undefined;
  first: boolean;
}) {
  const miss = checked && right === false;
  const rightValue = miss ? (
    <span className="nl-right" lang="ja">
      {rightLabel(item, field)}
    </span>
  ) : null;
  if (field.type === 'digits') {
    return (
      <span className={`nl-field${miss ? ' miss' : ''}`}>
        <input
          className="nl-digits"
          style={{ '--digits': field.maxDigits } as React.CSSProperties}
          inputMode="numeric"
          autoComplete="off"
          maxLength={field.maxDigits}
          value={value}
          readOnly={checked}
          autoFocus={first}
          aria-label={field.suffix ?? 'Number'}
          aria-invalid={miss || undefined}
          onChange={(e) => onChange(cleanDigits(e.target.value, field.maxDigits))}
        />
        {field.suffix && (
          <span className="nl-suffix" lang="ja">
            {field.suffix}
          </span>
        )}
        {rightValue}
      </span>
    );
  }
  return (
    <span className={`nl-field${miss ? ' miss' : ''}`}>
      <span className="nl-group" role="radiogroup">
        {field.options.map((option, i) => (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={value === option.key}
            className={`nl-choice${value === option.key ? ' on' : ''}`}
            disabled={checked}
            autoFocus={first && i === 0}
            lang="ja"
            onClick={() => onChange(option.key)}
          >
            {option.label}
          </button>
        ))}
      </span>
      {rightValue}
    </span>
  );
}

/**
 * Number listening (docs/number-listening.md 4.3): the Counters & numbers page's Listen. A round of 10 numbers, prices,
 * times, dates or counted things, each spoken once as its kana reading; the learner types what they heard. Nothing is
 * saved: no practice log, no streak. Enter checks and goes on, R plays again, S plays slower, Esc closes.
 */
export function NumberListening({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<Settings>({
    kind: 'numbers',
    size: 'medium',
  });
  const [items, setItems] = useState<NumberItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<NumberAnswer>({});
  const [check, setCheck] = useState<NumberCheck | null>(null);
  const [misses, setMisses] = useState<NumberItem[]>([]);
  const [done, setDone] = useState(false);
  const [right, setRight] = useState(0);

  const item = items && !done ? items[index] : undefined;
  const fields = useMemo(() => (item ? answerFields(item) : []), [item]);

  const start = useCallback(() => {
    setItems(
      buildNumberRound({
        kind: settings.kind,
        size: settings.size,
        seed: newSeed(),
        count: ROUND_SIZE,
      }),
    );
    setIndex(0);
    setAnswer({});
    setCheck(null);
    setMisses([]);
    setRight(0);
    setDone(false);
  }, [settings]);

  // Each item is said once as it appears.
  useEffect(() => {
    if (item) say(item.spoken);
  }, [item]);
  // Closing mid-item drops the parts still waiting to be said.
  useEffect(() => () => stopSpeaking(), []);

  const doCheck = useCallback(() => {
    if (!item) return;
    const result = checkNumberAnswer(item, answer);
    setCheck(result);
    if (result.correct) setRight((n) => n + 1);
    else setMisses((m) => [...m, item]);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [item, answer]);

  const next = useCallback(() => {
    if (!items) return;
    setCheck(null);
    setAnswer({});
    if (index + 1 >= items.length) setDone(true);
    else setIndex(index + 1);
  }, [items, index]);

  const complete = isAnswerComplete(fields, answer);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target;
      // Enter on a button other than a choice keeps its own meaning (Play again, Done...).
      const onOtherButton =
        target instanceof HTMLElement && target.tagName === 'BUTTON' && !target.classList.contains('nl-choice');
      if (event.key === 'Enter' && (onOtherButton || !item)) return;
      const action = listenKeyAction(event.key, {
        typing: isTyping(target),
        checked: check !== null,
        complete,
      });
      if (!action || (action !== 'close' && !item)) return;
      event.preventDefault();
      if (action === 'close') onClose();
      else if (action === 'check') doCheck();
      else if (action === 'next') next();
      else if (item) say(item.spoken, action === 'slower');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, check, complete, doCheck, next, onClose]);

  if (!items) {
    return (
      <section className="card nl-card">
        <div className="nl-top">
          <h2 className="section-title">Listen</h2>
          <button className="button quiet small" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="nl-chips" role="radiogroup" aria-label="Kind">
          {NUMBER_LISTENING_KINDS.map((k) => (
            <button
              key={k.key}
              role="radio"
              aria-checked={settings.kind === k.key}
              className={`button outline${settings.kind === k.key ? ' on' : ''}`}
              onClick={() => setSettings({ ...settings, kind: k.key })}
            >
              {k.label}
            </button>
          ))}
        </div>
        {settings.kind === 'numbers' && (
          <div className="nl-chips" role="radiogroup" aria-label="Size">
            {NUMBER_SIZES.map((s) => (
              <button
                key={s.key}
                role="radio"
                aria-checked={settings.size === s.key}
                className={`button outline small${settings.size === s.key ? ' on' : ''}`}
                lang="ja"
                onClick={() => setSettings({ ...settings, size: s.key })}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        <div>
          <button className="button indigo" autoFocus onClick={start}>
            Start · {ROUND_SIZE}
          </button>
        </div>
      </section>
    );
  }

  if (done || !item) {
    return (
      <section className="card nl-card">
        <h2 className="section-title">Listen</h2>
        <p className="nl-score">
          {right} / {items.length}
        </p>
        {misses.length > 0 && (
          <ul className="nl-misses">
            {misses.map((m) => (
              <li key={m.id}>
                <Heard item={m} />
              </li>
            ))}
          </ul>
        )}
        <div className="keep-going">
          <button className="button indigo" autoFocus onClick={start}>
            Again
          </button>
          <button className="button outline" onClick={onClose}>
            Done <kbd>Esc</kbd>
          </button>
        </div>
      </section>
    );
  }

  const checked = check !== null;
  return (
    <section className="card nl-card">
      <div className="nl-top">
        <h2 className="section-title">
          Listen ·{' '}
          <span className="nl-count">
            {index + 1} / {items.length}
          </span>
        </h2>
        <button className="button quiet small" aria-label="Close" title="Close (Esc)" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="nl-play">
        <button className="button outline indigo" onClick={() => say(item.spoken)}>
          <SpeakIcon /> Play again <kbd>R</kbd>
        </button>
        <button className="button outline indigo" onClick={() => say(item.spoken, true)}>
          Slower <kbd>S</kbd>
        </button>
      </div>
      <div key={item.id} className="nl-answer">
        {fields.map((field, i) => (
          <Field
            key={field.key}
            field={field}
            item={item}
            value={answer[field.key] ?? ''}
            onChange={(value) => setAnswer((a) => ({ ...a, [field.key]: value }))}
            checked={checked}
            right={check?.parts[field.key]}
            first={i === 0}
          />
        ))}
      </div>
      {checked && <Heard item={item} />}
      <div className="nl-next">
        {checked ? (
          <button className="button indigo" onClick={next}>
            {index + 1 >= items.length ? 'Finish' : 'Next'} <kbd>Enter</kbd>
          </button>
        ) : (
          <button className="button indigo" disabled={!complete} onClick={doCheck}>
            Check <kbd>Enter</kbd>
          </button>
        )}
      </div>
    </section>
  );
}

function SpeakIcon() {
  return (
    <svg className="nl-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      <path d="M16 8.5a5 5 0 0 1 0 7" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
