import { useEffect, useState } from 'react';

import { addMyWords, isMyWord, removeMyWord } from '@/services/db/myWords';
import { createCustomList, getWordDetails, saveWordNote, setWordInList } from '@/services/db/queries';
import { getWordExamples, type WordExample } from '@/services/db/examples';
import { deleteSavedLine, getSavedLines } from '@/services/db/savedLines';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import { leitnerName, type CustomList, type RelatedWord, type WordDetails, type WordKnowledge } from '@/types/kanji';
import { conjugate, formsCode } from '@/utils/conjugation';
import { AI_EXAMPLE_LABEL, isAiExample, isProverb } from '@/utils/exampleRanking';
import { displayForm, grammarNotes, partnerOf, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { posLabels, wordType } from '@/utils/partOfSpeech';
import { breakDownTexts, type SentenceBreakdown } from '@/services/db/breakdown';
import { patternsInLine } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import type { SavedLine } from '@/utils/savedLines';

import { byName, readLists } from '../lists/order';
import { deleteClipFor } from '../../clips/clipIndex';
import { LOOKUP_MIN, readLookups } from '../../overlay/lookups';
import { readTally } from '../../overlay/wordTally';
import { entryLabel, watchKey } from '../../stats/watchLog';
import { loadWatchLog } from '../../stats/watchStore';
import { ConjugationTable } from '../../ui/ConjugationTable';
import { PitchAccent } from '../../ui/PitchAccent';
import { RubyText } from '../../ui/RubyText';
import { SentenceRuby } from '../../ui/SentenceRuby';
import { SpeakButton } from '../../ui/SpeakButton';
import { Linker, WordRuby } from '../../ui/WordRuby';
import { patternName } from '../../overlay/GrammarCard';
import { useDataStore } from '../dataStore';
import { ExampleRow, type RowExample } from '../grammar/ExampleList';
import { occurrencesOf } from '../grammar/familiar';
import { ALL_LINES } from '../mined/sources';
import { navigate } from '../nav';
import { AiExample } from './AiExample';
import { whereMet, type MetWhere } from './met';
import { confirmSavedLineDeletion } from '../confirmSavedLineDeletion';

interface Loaded {
  word: WordDetails;
  mine: boolean;
  knowledge: WordKnowledge;
  lists: CustomList[];
  savedLines: SavedLine[];
  met: MetWhere;
  examples: WordExample[];
}

/** What was kept in this browser about the word: the tally of lines it came up in, the lookups, the titles (all read, nothing new is stored). */
async function loadMet(id: number): Promise<MetWhere> {
  try {
    const [tally, lookups, watch] = await Promise.all([readTally(), readLookups(), loadWatchLog()]);
    const titles = new Map(Object.values(watch.entries).map((e) => [watchKey(e), entryLabel(e)]));
    return whereMet(id, tally, lookups, titles);
  } catch {
    return whereMet(id, {}, {}, new Map());
  }
}

/** Sentences shown on a word, and how many are fetched (the rest sit behind "More examples"). */
const EXAMPLES_SHOWN = 5;
const EXAMPLES_STORED = 12;

async function load(id: number): Promise<Loaded | null> {
  const [word, mine, knowledge, lists, savedLines, met, examples] = await Promise.all([
    getWordDetails(id),
    isMyWord(id),
    getWordKnowledge([id]),
    readLists(),
    getSavedLines({ wordId: id }),
    loadMet(id),
    getWordExamples(id, EXAMPLES_STORED).catch((): WordExample[] => []),
  ]);
  return word ? { word: { ...word, lists: byName(word.lists) }, mine, knowledge: knowledge.get(id) ?? 'new', lists, savedLines, met, examples } : null;
}

/**
 * A word beside the table (docs/pc-reader.md 7.4): KanjiApp's word page (components/WordPage.tsx) laid out in two
 * columns. Its known state, My words and lists change here; related words open in the same pane.
 */
export function WordPane({
  id,
  onOpenWord,
  onClose,
  back,
}: {
  id: number;
  onOpenWord: (id: number) => void;
  onClose: () => void;
  /** The list's name, where the pane can take the whole page. */
  back?: string;
}) {
  const changed = useDataStore((s) => s.changed);
  const revision = useDataStore((s) => s.revision);
  const [loaded, setLoaded] = useState<{ id: number; value: Loaded | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [moreExamples, setMoreExamples] = useState(false);

  useEffect(() => {
    let active = true;
    load(id).then(
      (value) => active && setLoaded({ id, value }),
      () => active && setLoaded({ id, value: null }),
    );
    return () => {
      active = false;
    };
  }, [id, revision]);

  const act = (work: () => Promise<unknown>) => {
    setError(null);
    work().then(changed, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  // Where the pane has the page to itself (narrow), the way back is named.
  const backLink = back && (
    <button className="link pane-back" onClick={onClose}>
      ← {back}
    </button>
  );
  if (!loaded || loaded.id !== id)
    return (
      <aside className="word-pane muted">
        {backLink}
        Loading…
      </aside>
    );
  if (!loaded.value)
    return (
      <aside className="word-pane error">
        {backLink}
        This word could not be loaded.
      </aside>
    );
  const { word, mine, knowledge, lists, savedLines, met, examples } = loaded.value;

  const kana = usuallyKana(word.senses);
  const forms = conjugate(word.word, word.reading, formsCode(word));
  const notes = grammarNotes(word);
  const partner = partnerOf(word);
  const badges = wordBadges(word);
  const type = wordType(word.senses, word.conjugation);
  const firstPos = word.senses[0]?.pos.join(' ') ?? '';
  const partners = [
    ...word.transitive.map((p) => ({ p, intransitive: word.word, transitive: p.word })),
    ...word.intransitive.map((p) => ({ p, intransitive: p.word, transitive: word.word })),
  ];
  const otherLists = lists.filter((l) => !word.lists.some((w) => w.id === l.id));

  const addToList = (value: string) => {
    if (value === 'new') {
      const name = window.prompt('Name of the new list')?.trim();
      if (name) act(async () => setWordInList(await createCustomList(name), id, true));
    } else if (value) act(() => setWordInList(Number(value), id, true));
  };

  return (
    <aside className="word-pane" aria-label={`Word: ${word.word}`}>
      {backLink}
      <header className="pane-header">
        <p className="pane-headword">
          {kana ? <span lang="ja">{word.reading}</span> : <WordRuby segments={word.furigana} conjugation={word.conjugation} />}
          <SpeakButton text={word.reading} />
        </p>
        <button className={`link${back ? ' pane-close' : ''}`} onClick={onClose} aria-label="Close the word">
          Close <kbd>Esc</kbd>
        </button>
      </header>
      <p className="muted">
        {[
          kana && word.word !== word.reading ? word.word : word.reading,
          word.vocabJlpt ? `JLPT N${word.vocabJlpt}` : null,
          word.spellings.length > 0 ? `also ${word.spellings.join('・')}` : null,
          word.common === false ? 'less common' : null,
          `used ${word.usage}× in the example corpus`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <PitchAccent reading={word.reading} accents={word.pitch} />
      {(type || badges.length > 0) && (
        <p className="card-type">
          {type && <span>{type}</span>}
          {badges.map((badge) => (
            <span key={badge.label} className="badge">
              ✦ {badge.label}
            </span>
          ))}
        </p>
      )}
      {word.conjugation === 'adj-na' && (
        <p className="muted">
          The word is <span lang="ja">{displayForm(word)}</span>; <span className="na">な</span> is added only before a
          noun (<span lang="ja">{displayForm(word)}</span>
          <span className="na">な</span>人), never before です.
        </p>
      )}

      <div className="pane-actions">
        <button
          className={`button outline small sage${knowledge === 'known' ? ' on' : ''}`}
          onClick={() => act(() => setWordKnown(id, knowledge !== 'known'))}
        >
          ✓ {knowledge === 'known' ? 'Known' : knowledge === 'learning' ? 'Learning · I know it' : 'I know this'}
        </button>
        <button
          className={`button outline small amber${mine ? ' on' : ''}`}
          onClick={() => {
            if (!mine) act(() => addMyWords([id]));
            else if (window.confirm('Remove from My words? Its flashcard and the progress on it are forgotten.'))
              act(() => removeMyWord(id));
          }}
        >
          {mine ? 'My words' : 'Add to My words'}
        </button>
        <select className="button quiet small" value="" aria-label="Add to a list" onChange={(e) => addToList(e.target.value)}>
          <option value="">Add to list…</option>
          {otherLists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
          <option value="new">New list…</option>
        </select>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="pane-columns">
        <div className="pane-column">
          <section>
            <h3 className="section-title">Meanings</h3>
            <ol className="card-senses">
              {word.senses.map((sense, index) => {
                const tags = [...(index > 0 && sense.pos.join(' ') !== firstPos ? posLabels(sense.pos) : []), ...sense.misc];
                return (
                  <li key={index}>
                    {sense.glosses.join('; ')}
                    {tags.length > 0 && <span className="muted"> · {tags.join(' · ')}</span>}
                  </li>
                );
              })}
            </ol>
          </section>
          {notes.length > 0 && (
            <section>
              <h3 className="section-title">Good to know</h3>
              <ul className="notes">
                {notes.map((note, index) => (
                  <li key={index}>
                    <RubyText text={note} />
                  </li>
                ))}
              </ul>
              {partner && (
                <p className="card-sentence-ja">
                  <RubyText text={partner.example} /> <SpeakButton text={partner.example} label="Hear the example" />
                </p>
              )}
            </section>
          )}
          {partners.length > 0 && (
            <section>
              <h3 className="section-title">Pair: intransitive ↔ transitive</h3>
              {partners.map(({ p, intransitive, transitive }) => (
                <p key={p.id} lang="ja">
                  <RelatedLink word={p} current={word.word} text={intransitive} onOpen={onOpenWord} /> ↔{' '}
                  <RelatedLink word={p} current={word.word} text={transitive} onOpen={onOpenWord} />
                </p>
              ))}
              <p className="muted">Intransitive: something happens (ドアが開く). Transitive: someone does it to something (ドアを開ける).</p>
            </section>
          )}
          {word.meanings.length > 0 && (
            <section>
              <h3 className="section-title">Similar & opposite</h3>
              {word.meanings.map((meaning, index) => (
                <div key={index} className="relation">
                  <p className="muted">{meaning.gloss}</p>
                  {meaning.synonyms.length > 0 && <Related symbol="≈" words={meaning.synonyms} onOpen={onOpenWord} />}
                  {meaning.antonyms.length > 0 && <Related symbol="↔" words={meaning.antonyms} onOpen={onOpenWord} />}
                </div>
              ))}
            </section>
          )}
          <NoteEditor key={id} wordId={id} note={word.note} onSaved={changed} />
        </div>
        <div className="pane-column">
          {forms.length > 0 && (
            <section>
              <h3 className="section-title">Forms</h3>
              <ConjugationTable key={word.id} forms={forms} base={{ written: word.word, reading: word.reading }} kana={kana} />
            </section>
          )}
          {word.kanji.length > 0 && (
            <section>
              <h3 className="section-title">The kanji</h3>
              <ul className="pane-kanji">
                {word.kanji.map((k) => (
                  <li key={k.id}>
                    <button
                      className="pane-kanji-row"
                      style={{ borderColor: `var(--box-${k.leitnerBox ?? 'new'})` }}
                      title="Open the kanji"
                      onClick={() => navigate({ section: 'kanji', literal: k.literal })}
                    >
                      <span className="pane-kanji-char" lang="ja">
                        {k.literal}
                      </span>
                      <span className="pane-kanji-info">
                        <span>{k.meanings.slice(0, 3).join(', ')}</span>
                        <span className="muted">
                          {k.onyomi.length > 0 && (
                            <span className="reading-on" lang="ja">
                              {k.onyomi.slice(0, 3).join('・')}
                            </span>
                          )}
                          {k.kunyomi.length > 0 && (
                            <span className="reading-kun" lang="ja">
                              {k.kunyomi.slice(0, 3).join('・')}
                            </span>
                          )}
                          <span>{leitnerName(k.leitnerBox)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h3 className="section-title">Where you met it</h3>
            {met.lines > 0 && (
              <>
                <p>
                  In {met.lines} {met.lines === 1 ? 'line' : 'lines'} of {met.sources.length}{' '}
                  {met.sources.length === 1 ? 'video, song or text' : 'videos, songs and texts'}.
                </p>
                <ul className="met-sources">
                  {met.sources.slice(0, MET_SOURCES_SHOWN).map((source) => (
                    <li key={source.key}>
                      <span>{source.label}</span>
                      <span className="muted">{source.lines}×</span>
                    </li>
                  ))}
                  {met.sources.length > MET_SOURCES_SHOWN && <li className="muted">and {met.sources.length - MET_SOURCES_SHOWN} more</li>}
                </ul>
              </>
            )}
            {met.lookups > 0 && (
              <p>
                Its popup opened {met.lookups} {met.lookups === 1 ? 'time' : 'times'}
                {met.lastLookup ? `, last on ${new Date(met.lastLookup).toLocaleDateString()}` : ''}
                {knowledge === 'new' && met.lookups >= LOOKUP_MIN ? ': worth saving.' : '.'}
              </p>
            )}
            {word.lists.length > 0 && (
              <p className="list-tags">
                <span className="muted">In</span>
                {word.lists.map((list) => (
                  <span key={list.id} className="list-tag">
                    {list.name}
                    <button className="link" aria-label={`Remove from ${list.name}`} onClick={() => act(() => setWordInList(list.id, id, false))}>
                      ×
                    </button>
                  </span>
                ))}
              </p>
            )}
            <SavedRows
              key={word.id}
              wordId={word.id}
              lines={savedLines}
              onDelete={async (key) => {
                try {
                  if (!(await confirmSavedLineDeletion(key))) return;
                  await deleteSavedLine(key);
                  await deleteClipFor(key);
                  setLoaded((l) => (l?.value ? { ...l, value: { ...l.value, savedLines: l.value.savedLines.filter((x) => x.key !== key) } } : l));
                  changed();
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                }
              }}
            />
            {met.lines === 0 && met.lookups === 0 && word.lists.length === 0 && savedLines.length === 0 && (
              <p className="muted">Not met yet in your videos, songs or texts, and in none of your lists.</p>
            )}
          </section>
          <AiExample
            word={{ id: word.id, word: word.word, reading: word.reading, meaning: word.senses[0]?.glosses.slice(0, 3).join('; ') ?? '' }}
            onKept={changed}
          />
          {examples.length > 0 && (
            <section>
              <h3 className="section-title">Examples</h3>
              {(moreExamples ? examples : examples.slice(0, EXAMPLES_SHOWN)).map(({ sentence, pieces, highlight }) => (
                <div key={sentence.id} className="card-sentence">
                  <div>
                    <SentenceRuby pieces={pieces} highlight={highlight} className="card-sentence-ja" />
                    <p className="muted" title={isAiExample(sentence.flags) ? AI_EXAMPLE_LABEL : undefined}>
                      {isAiExample(sentence.flags) && (
                        <span className="ai-mark" aria-label={AI_EXAMPLE_LABEL}>
                          ✦{' '}
                        </span>
                      )}
                      {sentence.english}
                    </p>
                    {isProverb(sentence.flags) && <span className="badge example-tag">✦ proverb</span>}
                  </div>
                  <SpeakButton text={sentence.japanese} label="Read the sentence aloud" />
                </div>
              ))}
              {examples.length > EXAMPLES_SHOWN && (
                <button className="button quiet small" onClick={() => setMoreExamples((m) => !m)}>
                  {moreExamples ? 'Fewer examples' : `More examples (${examples.length - EXAMPLES_SHOWN})`}
                </button>
              )}
              <p className="muted attribution">Tanaka Corpus / Tatoeba (CC BY)</p>
            </section>
          )}
        </div>
      </div>
    </aside>
  );
}

/** Saved lines shown on a word; the others sit behind "More examples". */
const SAVED_SHOWN = 2;

/** A word's saved lines, newest first, one entry per text with the moments it was saved at. */
export function savedTexts(lines: readonly SavedLine[]): SavedLine[][] {
  const texts = new Map<string, SavedLine[]>();
  for (const line of lines) texts.set(line.text, [...(texts.get(line.text) ?? []), line]);
  return [...texts.values()];
}

/** The row of one text: the pieces that are this dictionary word marked, and the saved key of the moment shown. */
export function savedRow(wordId: number, records: readonly SavedLine[], breakdown: SentenceBreakdown): RowExample {
  const [lead, ...others] = occurrencesOf(records);
  return {
    breakdown,
    highlight: breakdown.pieces.flatMap((p, i) => (p.kind === 'word' && p.match.word.id === wordId ? [i] : [])),
    english: lead.english,
    englishAi: lead.englishAi,
    savedKey: lead.keys[0],
    source: lead.source,
    keys: lead.keys,
    url: lead.url,
    occurrences: others,
  };
}

function SavedRows({ wordId, lines, onDelete }: { wordId: number; lines: SavedLine[]; onDelete: (key: string) => void }) {
  const [all, setAll] = useState(false);
  const texts = savedTexts(lines);
  const shown = all ? texts : texts.slice(0, SAVED_SHOWN);
  const wanted = JSON.stringify(shown.map((records) => records[0].text));
  const [broken, setBroken] = useState(new Map<string, SentenceBreakdown>());
  useEffect(() => {
    let active = true;
    const asked = JSON.parse(wanted) as string[];
    void breakDownTexts(asked).then(
      (made) => active && setBroken(new Map(asked.map((text, i) => [text, made[i]]))),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [wanted]);
  if (texts.length === 0) return null;
  return (
    <div className="grammar-examples">
      <ul>
        {shown.map((records) => {
          const breakdown = broken.get(records[0].text);
          return breakdown ? (
            <SavedRow key={records[0].text} example={savedRow(wordId, records, breakdown)} onDelete={onDelete} />
          ) : (
            <li key={records[0].text} lang="ja">
              {records[0].text}
            </li>
          );
        })}
      </ul>
      {!all && texts.length > SAVED_SHOWN && (
        <button className="button quiet small more-examples" onClick={() => setAll(true)}>
          More examples
        </button>
      )}
    </div>
  );
}

/** A saved line with what it offers on a word: its grammar, and delete. */
function SavedRow({ example, onDelete }: { example: RowExample; onDelete: (key: string) => void }) {
  const [grammar, setGrammar] = useState(false);
  const patterns = grammar ? patternsInLine(example.breakdown.pieces) : [];
  return (
    <ExampleRow
      example={example}
      onDelete={onDelete}
      actions={
        <button className="saved-line-grammar" aria-expanded={grammar} onClick={() => setGrammar((g) => !g)}>
          Grammar {grammar ? '▴' : '▾'}
        </button>
      }
      below={
        grammar &&
        (patterns.length === 0 ? (
          <p className="muted">No pattern from the grammar list in this line.</p>
        ) : (
          <div className="saved-line-patterns">
            {patterns.map((p) => (
              <button
                key={p.id}
                className="pattern-chip"
                title={stripRuby(p.meaning)}
                onClick={() =>
                  navigate({ section: 'grammar', patternId: p.id, from: { kind: 'line', lineKey: example.savedKey!, source: ALL_LINES } })
                }
              >
                <span lang="ja">{patternName(p)}</span>
                <span className="pattern-chip-tag" style={{ color: `var(--jlpt-${p.level})` }}>
                  N{p.level}
                </span>
                {p.mnn !== null && <span className="pattern-chip-tag">MNN {p.mnn}</span>}
              </button>
            ))}
          </div>
        ))
      }
    />
  );
}

/** How many of the videos, songs and texts a word came up in are named under it. */
const MET_SOURCES_SHOWN = 5;

/** The partner's side of a pair is a link; the word being shown is plain. */
function RelatedLink({ word, current, text, onOpen }: { word: RelatedWord; current: string; text: string; onOpen: (id: number) => void }) {
  if (text === current) return <span>{text}</span>;
  return (
    <button className="word-link" onClick={() => onOpen(word.id)}>
      {text}
    </button>
  );
}

function Related({ symbol, words, onOpen }: { symbol: string; words: RelatedWord[]; onOpen: (id: number) => void }) {
  return (
    <p className="related">
      <span className="muted">{symbol}</span>
      {words.map((w) => (
        <button key={w.id} className="word-link" lang="ja" title={w.meaning} onClick={() => onOpen(w.id)}>
          {w.word}
          <Linker conjugation={w.conjugation} />
        </button>
      ))}
    </p>
  );
}

/** The learner's note on the word, saved with Ctrl+Enter or the button (`word_notes`, in backups and sync). */
function NoteEditor({ wordId, note, onSaved }: { wordId: number; note: string | null; onSaved: () => void }) {
  const [text, setText] = useState(note ?? '');
  const [saved, setSaved] = useState(true);
  const save = () =>
    void saveWordNote(wordId, text).then(() => {
      setSaved(true);
      onSaved();
    });
  return (
    <section>
      <h3 className="section-title">My note</h3>
      <textarea
        className="note-input"
        rows={3}
        value={text}
        placeholder="A mnemonic, a nuance, where you met it…"
        onChange={(e) => {
          setText(e.target.value);
          setSaved(false);
        }}
      />
      {!saved && (
        <button className="button outline" onClick={save}>
          Save note
        </button>
      )}
    </section>
  );
}
