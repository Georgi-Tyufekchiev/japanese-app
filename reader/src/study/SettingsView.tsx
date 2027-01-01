import { useEffect, useState, type ReactNode } from 'react';
import { browser } from 'wxt/browser';

import { getFlashcardSettings, updateFlashcardSettings } from '@/services/db/flashcards';
import { getMeasuredRetention, MEASURED_RETENTION_MIN, type RetentionKind } from '@/services/db/fsrsParameters';
import { getCustomLists } from '@/services/db/queries';
import { getSpeechSettings, getUiSettings, updateSpeechSettings, updateUiSettings, type UiSettings } from '@/services/db/settings';
import { getWritingSettings, updateWritingSettings } from '@/services/db/writing';
import { RETENTION_RANGE } from '@/services/srs/fsrs';
import type { CustomList } from '@/types/kanji';
import {
  DAILY_NEW_LIMIT_MAX,
  decodeWritingSource,
  encodeWritingSource,
  FLASHCARD_NEW_MAX,
  MAX_REVIEWS_PER_DAY_MAX, RELEARN_PER_DAY_MAX,
  PRODUCTION_RETENTION_RANGE,
  PRODUCTION_SHARE_MAX,
  type FlashcardSettings,
  type WritingSettings,
} from '@/types/review';
import { SPEECH_RATE_RANGE, type SpeechOptions } from '@/types/speech';
import { isPriorityList, togglePriorityList, usableWritingSource, writingSourceSettingFor } from '@/utils/listRefs';

import {
  AI_MODELS,
  AI_SETTINGS_KEY,
  AI_TEST_MESSAGE,
  AI_THREADS_RANGE,
  DEFAULT_AI_SETTINGS,
  PROBLEM_TEXT,
  readAiSettings,
  type AiProblem,
  type AiSettings,
} from '../ai/translate';
import { CLIPS_KEY, readClipsOn } from '../clips/enabled';
import { listJapaneseVoices, loadSpeechSettings, speakJapanese } from '../speech';
import { InfoButton } from '../ui/InfoButton';
import { ThemeSwitch } from '../ui/ThemeSwitch';
import { ANY_PAGE_ORIGINS } from '../anypage/messages';
import { UNDERLINE_COMMAND, UNDERLINE_SHORTCUT } from '../anypage/command';
import { PageHeader } from '../ui/PageHeader';
import { useDataStore } from './dataStore';
import { SectionIndex } from './SectionedPage';

interface All {
  writing: WritingSettings;
  cards: FlashcardSettings;
  ui: UiSettings;
  speech: SpeechOptions;
  lists: CustomList[];
  /** How often reviews were really remembered over the last 90 days, per kind (getMeasuredRetention). */
  measured: Record<RetentionKind, { counted: number; rate: number | null }>;
}

async function loadAll(): Promise<All> {
  const [writing, cards, ui, speech, lists, measuredWriting, measuredKanji, measuredWord, measuredProduction] = await Promise.all([
    getWritingSettings(),
    getFlashcardSettings(),
    getUiSettings(),
    getSpeechSettings(),
    getCustomLists(),
    getMeasuredRetention('writing'),
    getMeasuredRetention('kanji'),
    getMeasuredRetention('word'),
    getMeasuredRetention('production'),
  ]);
  return { writing, cards, ui, speech, lists, measured: { writing: measuredWriting, kanji: measuredKanji, word: measuredWord, production: measuredProduction } };
}

type Part = 'writing' | 'cards' | 'lists' | 'speech' | 'look' | 'ai' | 'clips' | 'anypage';

/** The section last shown, for as long as Study is open. */
let lastPart: Part = 'writing';

const percent = (value: number) => `${Math.round(value * 100)}%`;

/** "Remembered over 90 days: kanji cards 88%" once enough reviews count, else nothing. */
function measuredLine(parts: [string, { counted: number; rate: number | null }][]): string {
  const shown = parts.filter(([, m]) => m.rate !== null && m.counted >= MEASURED_RETENTION_MIN);
  if (shown.length === 0) return '';
  return `Remembered over 90 days: ${shown.map(([what, m]) => `${what}${percent(m.rate ?? 0)}`).join(', ')}`;
}

/** A detail from its parts, left out when all are empty. */
const joinDetail = (...parts: string[]): string | undefined => parts.filter(Boolean).join(' · ') || undefined;

/**
 * Settings (KanjiApp's Review settings and Speech, laid out on one page). They are the same `settings` rows as on
 * the phone, so they travel with a merge, except speech, which stays per device: this PC's voice is chosen here.
 */
export function SettingsView() {
  const changed = useDataStore((s) => s.changed);
  const [all, setAll] = useState<All | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Part>(lastPart);

  useEffect(() => {
    void loadAll().then(setAll, (e: unknown) => setError(String(e)));
    void listJapaneseVoices().then(setVoices);
  }, []);

  if (!all) return error ? <p className="error">{error}</p> : <p className="muted">Loading settings…</p>;

  const save = <K extends keyof All>(key: K, update: () => Promise<All[K]>) =>
    update().then(
      (value) => {
        setAll((a) => (a ? { ...a, [key]: value } : a));
        changed();
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );
  const writing = (changes: Partial<WritingSettings>) => save('writing', () => updateWritingSettings(changes));
  const cards = (changes: Partial<FlashcardSettings>) => save('cards', () => updateFlashcardSettings(changes));
  const ui = (changes: Partial<UiSettings>) => save('ui', () => updateUiSettings(changes));
  const speech = (changes: Partial<SpeechOptions>) =>
    save('speech', async () => {
      const next = await updateSpeechSettings(changes);
      await loadSpeechSettings();
      return next;
    });

  const hasLists = all.lists.length > 0;
  const part: Part = picked === 'lists' && !hasLists ? 'writing' : picked;
  const pick = (next: Part) => {
    lastPart = next;
    setPicked(next);
  };

  return (
    <div className="view settings">
      <PageHeader title="Settings" />
      {error && <p className="error">{error}</p>}
      <div className="sectioned">
        <SectionIndex
          label="Settings sections"
          current={part}
          onPick={pick}
          groups={[
            {
              name: 'Shared with KanjiApp',
              items: [
                { id: 'writing', label: 'Writing' },
                { id: 'cards', label: 'Flashcards' },
                ...(hasLists ? [{ id: 'lists' as const, label: 'Lists first' }] : []),
              ],
            },
            {
              name: 'This PC',
              items: [
                { id: 'speech', label: 'Speech' },
                { id: 'look', label: 'Appearance' },
                { id: 'ai', label: 'Translation by AI' },
                { id: 'clips', label: 'Audio clips' },
                { id: 'anypage', label: 'Any web page' },
              ],
            },
          ]}
        />
        <div className="sections">
          <Section title="Writing" shared hidden={part !== 'writing'}>
            <Setting label="New kanji per day" detail="Their flashcards follow">
              <NumberInput value={all.writing.dailyNewLimit} min={0} max={DAILY_NEW_LIMIT_MAX} onChange={(n) => writing({ dailyNewLimit: n })} />
            </Setting>
            <Setting label="Kanji come from">
              <select
                value={encodeWritingSource(usableWritingSource(all.writing.source, all.lists))}
                onChange={(e) => writing({ source: writingSourceSettingFor(decodeWritingSource(e.target.value), all.lists) })}
              >
                <option value={encodeWritingSource({ kind: 'all' })}>All kanji</option>
                {([5, 4, 3, 2, 1] as const).map((level) => (
                  <option key={level} value={encodeWritingSource({ kind: 'jlpt', level })}>
                    JLPT N{level}
                  </option>
                ))}
                {all.lists.map((list) => (
                  <option key={list.id} value={encodeWritingSource({ kind: 'list', listId: list.id })}>
                    List: {list.name}
                  </option>
                ))}
              </select>
            </Setting>
            <Setting
              label="Desired retention"
              detail={joinDetail('Higher means more reviews', measuredLine([['', all.measured.writing]]))}
              info="The chance you aim to remember a kanji when it comes up. The figure is how often reviews in the last 90 days were remembered."
            >
              <Retention value={all.writing.retention} onChange={(r) => writing({ retention: r })} />
            </Setting>
            <Setting label="Most reviews a day" detail="The rest wait for tomorrow · 0: no limit">
              <NumberInput value={all.writing.maxReviewsPerDay} min={0} max={MAX_REVIEWS_PER_DAY_MAX} onChange={(n) => writing({ maxReviewsPerDay: n })} />
            </Setting>
            <Setting label="Relearn a day" detail="After this many forgotten kanji the rest wait · 0: no limit">
              <NumberInput value={all.writing.relearnPerDay} min={0} max={RELEARN_PER_DAY_MAX} onChange={(n) => writing({ relearnPerDay: n })} />
            </Setting>
            <Toggle label="Fewer new under a backlog" detail="New kanji halve, then stop, while many are due" on={all.writing.newWhenBacklog} onChange={(on) => writing({ newWhenBacklog: on })} />
            <Toggle label="Stroke feedback" detail="After Reveal, flags backwards or out-of-order strokes" on={all.writing.strokeFeedback} onChange={(on) => writing({ strokeFeedback: on })} />
            <Toggle label="Next kanji right after grading" on={all.writing.autoAdvance} onChange={(on) => writing({ autoAdvance: on })} />
          </Section>

          <Section title="Speech" hidden={part !== 'speech'}>
            <Setting
              label="Voice"
              info="The most natural voice is picked unless you choose one. Online voices send the spoken text to Google or Microsoft; Windows voices stay on this PC."
            >
              <select value={all.speech.voice ?? ''} onChange={(e) => speech({ voice: e.target.value || null })}>
                <option value="">Most natural available</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}
                    {v.localService ? ' · on this PC' : ' · online'}
                  </option>
                ))}
              </select>
            </Setting>
            {voices.length === 0 && (
              <p className="muted settings-note">
                No Japanese voice. Add one under Windows Settings → Time & language → Speech.
              </p>
            )}
            <Setting label="Speed">
              <span className="retention">
                <input
                  type="range"
                  aria-label="Speed"
                  min={SPEECH_RATE_RANGE[0]}
                  max={SPEECH_RATE_RANGE[1]}
                  step={0.05}
                  value={all.speech.rate}
                  onChange={(e) => speech({ rate: Number(e.target.value) })}
                />
                <span>{`${all.speech.rate.toFixed(2)}×`}</span>
              </span>
            </Setting>
            <Toggle label="Auto-play in reviews" detail="Plays readings on card backs and writing prompts" on={all.speech.autoPlay} onChange={(on) => speech({ autoPlay: on })} />
            <div className="settings-actions">
              <button className="button outline" onClick={() => void speakJapanese('こんにちは。今日も漢字を勉強しましょう。')}>
                Try the voice
              </button>
            </div>
          </Section>

          <Section title="Appearance" hidden={part !== 'look'}>
            <Setting label="Theme" detail="Light, dark, or as Windows">
              <ThemeSwitch />
            </Setting>
          </Section>

          {hasLists && (
            <ListsFirst
              hidden={part !== 'lists'}
              lists={all.lists.map((l) => l.name)}
              value={all.cards.priorityLists}
              onChange={(priorityLists) => cards({ priorityLists })}
            />
          )}

          <Section title="Flashcards" shared hidden={part !== 'cards'}>
            <Setting label="New cards per day" detail="Kanji you've started, then words made of them">
              <NumberInput value={all.cards.newPerDay} min={0} max={FLASHCARD_NEW_MAX} onChange={(n) => cards({ newPerDay: n })} />
            </Setting>
            <Setting label="New My words per day">
              <NumberInput value={all.cards.myWordsNewPerDay} min={0} max={FLASHCARD_NEW_MAX} onChange={(n) => cards({ myWordsNewPerDay: n })} />
            </Setting>
            <Setting label="Most reviews a day" detail="Kanji and My words together · 0: no limit">
              <NumberInput value={all.cards.maxReviewsPerDay} min={0} max={MAX_REVIEWS_PER_DAY_MAX} onChange={(n) => cards({ maxReviewsPerDay: n })} />
            </Setting>
            <Toggle label="Fewer new under a backlog" detail="New cards halve, then stop, while many are due" on={all.cards.newWhenBacklog} onChange={(on) => cards({ newWhenBacklog: on })} />
            <Setting
              label="Desired retention"
              detail={measuredLine([
                ['kanji cards ', all.measured.kanji],
                ['word cards ', all.measured.word],
              ]) || undefined}
            >
              <Retention value={all.cards.retention} onChange={(r) => cards({ retention: r })} />
            </Setting>
            <Toggle label="Listening cards" detail="Some word cards ask by ear" on={all.cards.listeningCards} onChange={(on) => cards({ listeningCards: on })} />
            <Toggle
              label="English to Japanese"
              detail="Words you read well also get a card asking the other way"
              info="Once a word's reading card holds a week of memory, it also gets an English to Japanese card. That card keeps a memory of its own."
              on={all.cards.productionCards}
              onChange={(on) => cards({ productionCards: on })}
            />
            {all.cards.productionCards && (
              <>
                <Setting label="English to Japanese target" detail={joinDetail('A lower target keeps these reviews few',measuredLine([['', all.measured.production]]))}>
                  <Retention value={all.cards.productionRetention} range={PRODUCTION_RETENTION_RANGE} onChange={(r) => cards({ productionRetention: r })} />
                </Setting>
                <Setting
                  label="English to Japanese a day"
                  detail="Share of the day's reading reviews · 0: no limit"
                  info="At most this share of the day's reading reviews, and never fewer than 5. The rest wait for another day."
                >
                  <span className="unit-field">
                    <input
                      type="number"
                      min={0}
                      max={PRODUCTION_SHARE_MAX}
                      step={5}
                      value={all.cards.productionShare}
                      aria-label="Share of English to Japanese reviews a day, in percent"
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isInteger(n) && n >= 0 && n <= PRODUCTION_SHARE_MAX) cards({ productionShare: n });
                      }}
                    />
                    <span aria-hidden="true">%</span>
                  </span>
                </Setting>
                <Toggle label="Known needs English to Japanese" detail="Known only when you can say it too" info="A word counts as known only when you can say it too (a few weeks of memory). Words you mark known stay known." on={all.cards.knownNeedsProduction} onChange={(on) => cards({ knownNeedsProduction: on })} />
              </>
            )}
            <Toggle label="Verbs in the ます form" detail="Until you meet the dictionary form" on={all.ui.politeVerbs} onChange={(on) => ui({ politeVerbs: on })} />
            <Toggle label="Reading on card fronts" detail={<>Furigana from the start, not on <kbd>F</kbd></>} on={all.ui.cardFrontReading} onChange={(on) => ui({ cardFrontReading: on })} />
          </Section>

          <AiSection hidden={part !== 'ai'} />
          <ClipsGroup hidden={part !== 'clips'} />
          <AnyPageGroup hidden={part !== 'anypage'} />
        </div>
      </div>
    </div>
  );
}

/**
 * Translation by the local AI (breakdown.md 5 Q6): kept in this PC's extension storage, read by the background
 * script, which is the only part that talks to Ollama.
 */
function AiSection({ hidden }: { hidden: boolean }) {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [test, setTest] = useState<string | null>(null);
  useEffect(() => {
    void browser.storage.local
      .get(AI_SETTINGS_KEY)
      .then((stored) => setSettings(readAiSettings(stored[AI_SETTINGS_KEY])))
      .catch(() => setSettings(DEFAULT_AI_SETTINGS));
  }, []);
  if (!settings) return null;
  const change = (patch: Partial<AiSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setTest(null);
    void browser.storage.local.set({ [AI_SETTINGS_KEY]: next }).catch(() => undefined);
  };
  const runTest = () => {
    setTest('Asking Ollama…');
    void browser.runtime
      .sendMessage({ type: AI_TEST_MESSAGE })
      .then((answer: { ok: boolean; problem?: AiProblem } | null) =>
        setTest(!answer ? 'No answer.' : answer.ok ? 'Ollama answers, and has the model.' : PROBLEM_TEXT[answer.problem ?? 'failed']),
      )
      .catch(() => setTest('No answer.'));
  };
  const model = AI_MODELS.find((m) => m.id === settings.model) ?? AI_MODELS[0];
  return (
    <Section
      title="Translation by AI"
      hidden={hidden}
      info="Translations come from a model on this PC (Ollama), marked ✦. The model loads only when you click Translate, then unloads. Each translation is made once and kept. Nothing leaves the PC."
    >
      <Toggle label="Translate lines without English" detail="Adds a Translate button · runs only when you click" on={settings.enabled} onChange={(on) => change({ enabled: on })} />
      <Setting label="Model" detail={model.detail}>
        <select value={settings.model} onChange={(e) => change({ model: e.target.value })}>
          {AI_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </Setting>
      <Setting label="Processor threads" detail="Used when the model doesn't fit the graphics card">
        <NumberInput value={settings.threads} min={AI_THREADS_RANGE[0]} max={AI_THREADS_RANGE[1]} onChange={(threads) => change({ threads })} />
      </Setting>
      <div className="settings-actions">
        <button className="button outline" onClick={runTest}>
          Test
        </button>
        {test && (
          <span className="muted" role="status">
            {test}
          </span>
        )}
      </div>
      <details>
        <summary className="muted">Set up Ollama</summary>
        <p className="muted">
          Install Ollama, run <code>ollama pull {settings.model}</code>, set the Windows variable <code>OLLAMA_ORIGINS</code> to{' '}
          <code>chrome-extension://{browser.runtime.id}</code>, then restart Ollama.
        </p>
      </details>
    </Section>
  );
}

/** The sound of lines (docs/pc-reader.md 4.7, audio clips): recorded while a video plays, kept only for lines you save. */
function ClipsGroup({ hidden }: { hidden: boolean }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    browser.storage.local.get(CLIPS_KEY).then((stored) => setOn(readClipsOn(stored[CLIPS_KEY])), () => setOn(true));
  }, []);
  const change = (next: boolean) => {
    setOn(next);
    void browser.storage.local.set({ [CLIPS_KEY]: next }).catch(() => undefined);
  };
  return (
    <Section title="Audio clips" hidden={hidden}>
      <Setting
        label="Record the sound of lines"
        detail="Kept only for lines you save"
        info="While a video plays (YouTube and files; not Netflix yet), the overlay records each line's sound from the video. Clips stay on this PC and in the backup folder, not in the KanjiApp backup or on the phone."
      >
        <input type="checkbox" className="switch" checked={on !== false} disabled={on === null} aria-label="Record the sound of lines" onChange={(e) => change(e.target.checked)} />
      </Setting>
    </Section>
  );
}

/** Shift + hover on every page (pc-sources.md V6): an optional permission, asked for from the click and removable. */
function AnyPageGroup({ hidden }: { hidden: boolean }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [key, setKey] = useState(UNDERLINE_SHORTCUT);
  useEffect(() => {
    void browser.permissions.contains({ origins: ANY_PAGE_ORIGINS }).then(setEnabled, () => setEnabled(false));
    void browser.commands
      .getAll()
      .then((all) => setKey(all.find((c) => c.name === UNDERLINE_COMMAND)?.shortcut || 'not set'))
      .catch(() => undefined);
  }, []);
  // The request must run in the click itself: nothing is awaited before it.
  const change = (on: boolean) => {
    const done = on ? browser.permissions.request({ origins: ANY_PAGE_ORIGINS }) : browser.permissions.remove({ origins: ANY_PAGE_ORIGINS }).then((removed) => !removed);
    done.then(setEnabled, () => undefined);
  };
  return (
    <Section title="Any web page" hidden={hidden}>
      <Setting
        label="Shift + hover on every page"
        detail={
          enabled
            ? 'On. Pages already open need a reload.'
            : 'Needs permission to read all sites · nothing is sent anywhere'
        }
        info="Chrome asks to let Onigi Reader read all sites. It reads the sentence under the pointer when you hold Shift, and the whole page when you underline it. Nothing is sent anywhere."
      >
        <input type="checkbox" className="switch" checked={enabled === true} disabled={enabled === null} aria-label="Shift + hover on every page" onChange={(e) => change(e.target.checked)} />
      </Setting>
      <Setting
        label="Underline unknown words"
        detail="Press again to remove · works with the setting off"
        info="Change the key at chrome://extensions/shortcuts."
      >
        <kbd>{key}</kbd>
      </Setting>
    </Section>
  );
}

/** More lists than this get a filter field. */
const FILTER_FROM = 12;

/** The chosen lists first, each part in natural order (Lesson 2 before Lesson 10). */
export function listOrder(names: string[], value: FlashcardSettings['priorityLists']): string[] {
  const natural = [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return [...natural.filter((n) => isPriorityList(value, n)), ...natural.filter((n) => !isPriorityList(value, n))];
}

/**
 * "Lists first" (the `flashcards` setting `priorityLists`, the phone's Review settings): these lists' kanji and words
 * lead the writing, Kanji and Words queues. Stored by name; every list on is "all lists", so a list made later is on too.
 */
function ListsFirst({ hidden, lists, value, onChange }: { hidden: boolean; lists: string[]; value: FlashcardSettings['priorityLists']; onChange: (next: FlashcardSettings['priorityLists']) => void }) {
  const all = value === 'all';
  const [filter, setFilter] = useState('');
  // The order holds while the section is open, so a pill never moves from under the pointer.
  const key = JSON.stringify([hidden, lists]);
  const [order, setOrder] = useState(() => ({ key, names: listOrder(lists, value) }));
  if (order.key !== key) setOrder({ key, names: listOrder(lists, value) });
  const wanted = filter.trim().toLocaleLowerCase();
  const shown = order.names.filter((name) => name.toLocaleLowerCase().includes(wanted));
  return (
    <Section
      title="Lists first"
      shared
      hidden={hidden}
      info="Kanji and words of these lists come first in writing and the flashcards: due ones, then new ones, then practice. When they are done, the rest as usual."
    >
      {lists.length > FILTER_FROM && (
        <input type="search" className="priority-filter" value={filter} placeholder="Filter lists" aria-label="Filter lists" onChange={(e) => setFilter(e.target.value)} />
      )}
      <div className={`priority-lists${all ? ' all' : ''}`} role="group" aria-label="Lists first">
        <button type="button" className="pill priority-all" aria-pressed={all} onClick={() => onChange(all ? [] : 'all')}>
          All lists
        </button>
        {shown.map((name) => (
          <button key={name} type="button" className="pill" aria-pressed={isPriorityList(value, name)} onClick={() => onChange(togglePriorityList(value, name, lists))}>
            {name}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="muted settings-note">No list matches.</p>}
    </Section>
  );
}

/** One section of Settings: its name, whose setting it is, then its rows. */
function Section({ title, shared, info, hidden, children }: { title: string; shared?: boolean; info?: ReactNode; hidden: boolean; children: ReactNode }) {
  return (
    <section className="settings-group" aria-label={title} hidden={hidden}>
      <header className="section-head">
        <h2>{title}</h2>
        {info && <InfoButton label={title}>{info}</InfoButton>}
        <span className="muted section-scope">{shared ? 'Shared with KanjiApp' : 'This PC'}</span>
      </header>
      {children}
    </section>
  );
}

function Setting({ label, detail, info, children }: { label: string; detail?: ReactNode; info?: ReactNode; children: ReactNode }) {
  return (
    <div className="setting">
      <div>
        <p className="setting-label">
          {label}
          {info && <InfoButton label={label}>{info}</InfoButton>}
        </p>
        {detail && <p className="muted setting-detail">{detail}</p>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

function Toggle({
  label,
  detail,
  info,
  on,
  onChange,
}: {
  label: string;
  detail?: ReactNode;
  info?: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Setting label={label} detail={detail} info={info}>
      <input type="checkbox" className="switch" checked={on} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
    </Setting>
  );
}

/** A whole number within bounds, saved when it is a valid one. */
function NumberInput({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  return (
    <input
      type="number"
      min={min}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
      }}
    />
  );
}

function Retention({ value, onChange, range = RETENTION_RANGE }: { value: number; onChange: (r: number) => void; range?: readonly [number, number] }) {
  return (
    <span className="retention">
      <input type="range" min={range[0]} max={range[1]} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span>{percent(value)}</span>
    </span>
  );
}
