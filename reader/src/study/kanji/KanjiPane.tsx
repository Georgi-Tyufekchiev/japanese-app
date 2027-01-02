import { useEffect, useState, type CSSProperties } from 'react';

import {
  createCustomList,
  getCustomSentences,
  getKanjiDetails,
  getListsForKanji,
  saveKanjiNote,
  setKanjiInList,
} from '@/services/db/queries';
import { setLeitnerStatus } from '@/services/db/writing';
import {
  gradeLabel,
  LEITNER_BOXES,
  LEITNER_RANGE,
  leitnerDescription,
  leitnerName,
  READING_TYPE_LABELS,
  type ComponentNode,
  type CustomList,
  type CustomSentence,
  type KanjiDetails,
  type KanjiSummary,
  type LeitnerStatus,
} from '@/types/kanji';
import { groupWordsByReading, readingLabel, splitReadingGroups } from '@/utils/readingGroups';
import { spokenReadings } from '@/utils/reviewPrompt';
import { parseRubyText, rubySpokenText } from '@/utils/ruby';

import { byName, readLists } from '../lists/order';
import { useStrokePlayer } from '../../ink/strokes';
import { WritingBoard } from '../../ink/WritingBoard';
import { PracticeSheet } from './PracticeSheet';
import { KanjiGlyph } from '../../ui/KanjiGlyph';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { WordRuby } from '../../ui/WordRuby';
import { useDataStore } from '../dataStore';

/** Words shown under each reading, as on the phone's kanji page. */
const WORDS_PER_READING = 4;

interface Loaded {
  kanji: KanjiDetails;
  lists: CustomList[];
  allLists: CustomList[];
  sentences: CustomSentence[];
}

async function load(literal: string): Promise<Loaded | null> {
  const kanji = await getKanjiDetails(literal);
  if (!kanji) return null;
  const [lists, allLists, sentences] = await Promise.all([getListsForKanji(kanji.id).then(byName), readLists(), getCustomSentences(kanji.id)]);
  return { kanji, lists, allLists, sentences };
}

/**
 * A kanji beside the grid (docs/pc-reader.md 4.9): the stroke order, readings with their words, the writing box,
 * lists and note, components and lookalikes in one view, and a board to practise on (never graded, as KanjiApp's
 * study mode). Its words open in the word pane; component and lookalike kanji open here.
 */
export function KanjiPane({
  literal,
  onOpenKanji,
  onOpenWord,
  onClose,
}: {
  literal: string;
  onOpenKanji: (literal: string) => void;
  onOpenWord: (id: number) => void;
  onClose: () => void;
}) {
  const changed = useDataStore((s) => s.changed);
  const revision = useDataStore((s) => s.revision);
  const [loaded, setLoaded] = useState<{ literal: string; value: Loaded | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    load(literal).then(
      (value) => active && setLoaded({ literal, value }),
      () => active && setLoaded({ literal, value: null }),
    );
    return () => {
      active = false;
    };
  }, [literal, revision]);

  const act = (work: () => Promise<unknown>) => {
    setError(null);
    work().then(changed, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  // Where the pane has the page to itself (narrow), the way back is named.
  const backLink = (
    <button className="link pane-back" onClick={onClose}>
      ← Kanji
    </button>
  );
  if (!loaded || loaded.literal !== literal)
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
        This kanji could not be loaded.
      </aside>
    );
  return <KanjiDetailsPane key={literal} loaded={loaded.value} act={act} error={error} onOpenKanji={onOpenKanji} onOpenWord={onOpenWord} onClose={onClose} />;
}

function KanjiDetailsPane({
  loaded,
  act,
  error,
  onOpenKanji,
  onOpenWord,
  onClose,
}: {
  loaded: Loaded;
  act: (work: () => Promise<unknown>) => void;
  error: string | null;
  onOpenKanji: (literal: string) => void;
  onOpenWord: (id: number) => void;
  onClose: () => void;
}) {
  const { kanji, lists, allLists, sentences } = loaded;
  const player = useStrokePlayer(kanji.strokePaths, { autoPlay: true });
  const [practising, setPractising] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { rows: groups, alsoRead } = splitReadingGroups(
    groupWordsByReading(kanji.onyomi, kanji.kunyomi, kanji.words, WORDS_PER_READING),
  );
  const otherLists = allLists.filter((l) => !lists.some((m) => m.id === l.id));
  const setBox = (status: LeitnerStatus) => {
    // Back to New forgets the kanji's writing memory: easy to click by mistake with a mouse, so it asks.
    if (status === null && kanji.leitnerBox !== null && !window.confirm(`Move ${kanji.literal} back to New? Its writing progress is reset; its flashcard stays.`)) return;
    act(() => setLeitnerStatus(kanji.id, status));
  };

  const addToList = (value: string) => {
    if (value === 'new') {
      const name = window.prompt('Name of the new list')?.trim();
      if (name) act(async () => setKanjiInList(await createCustomList(name), kanji.id, true));
    } else if (value) act(() => setKanjiInList(Number(value), kanji.id, true));
  };

  return (
    <aside className="word-pane kanji-pane" aria-label={`Kanji: ${kanji.literal}`}>
      <button className="link pane-back" onClick={onClose}>
        ← Kanji
      </button>
      <header className="pane-header">
        <div className="kanji-head">
          <KanjiGlyph strokePaths={kanji.strokePaths} strokeStarts={kanji.strokeStarts} size={180} player={player} />
          <div className="kanji-facts">
            <p className="card-meaning">{kanji.meanings.join(', ')}</p>
            <p className="muted">
              {[
                `${kanji.strokeCount} strokes`,
                kanji.jlpt ? `JLPT N${kanji.jlpt}` : null,
                gradeLabel(kanji.grade),
                `radical ${kanji.radical} ${kanji.radicalName}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {kanji.onyomi.length > 0 && (
              <p className="card-reading">
                <span className="muted">{READING_TYPE_LABELS.on}</span>
                <span lang="ja" className="reading-on">
                  {kanji.onyomi.join('、')}
                </span>
              </p>
            )}
            {kanji.kunyomi.length > 0 && (
              <p className="card-reading">
                <span className="muted">{READING_TYPE_LABELS.kun}</span>
                <span lang="ja" className="reading-kun">
                  {kanji.kunyomi.map((r) => r.replace(/-/g, '〜').replace('.', '・')).join('、')}
                </span>
              </p>
            )}
            <p className="kanji-tools">
              <SpeakButton text={spokenReadings(kanji)} label="Say the readings" />
              <button className="tool" onClick={player.toggle}>
                {player.playing ? 'Pause' : 'Stroke order'}
              </button>
              <button className={`tool${practising ? ' on' : ''}`} onClick={() => setPractising((p) => !p)}>
                Practise writing
              </button>
              <button className="tool" onClick={() => setSheetOpen(true)}>
                Practice sheet
              </button>
            </p>
          </div>
        </div>
        <button className="link pane-close" onClick={onClose}>
          Close <kbd>Esc</kbd>
        </button>
      </header>

      {sheetOpen && (
        <PracticeSheet
          literal={kanji.literal}
          meanings={kanji.meanings}
          strokePaths={kanji.strokePaths}
          onClose={() => setSheetOpen(false)}
        />
      )}

      {practising && (
        <section className="kanji-practice">
          <p className="muted">Study mode: every aid, never graded or logged.</p>
          <WritingBoard strokePaths={kanji.strokePaths} size={340} revealed={false} introduce />
        </section>
      )}

      <section>
        <h3 className="section-title">Writing</h3>
        <div className="box-selector" role="radiogroup" aria-label="Writing box">
          {([null, ...LEITNER_BOXES] as LeitnerStatus[]).map((status) => (
            <button
              key={status ?? 'new'}
              role="radio"
              aria-checked={kanji.leitnerBox === status}
              className={kanji.leitnerBox === status ? 'on' : ''}
              style={{ '--box': `var(--box-${status ?? 'new'})` } as CSSProperties}
              title={status === null ? 'Not started' : LEITNER_RANGE[status]}
              onClick={() => setBox(status)}
            >
              {leitnerName(status)}
            </button>
          ))}
        </div>
        <p className="muted">
          {leitnerDescription(kanji.leitnerBox)}
          {kanji.isTrouble && <span className="badge"> Tricky kanji · {kanji.misses} misses</span>}
        </p>
        {kanji.leitnerBox !== 5 && (
          <div>
            <button className="toggle known" onClick={() => setBox(5)}>
              ✓ I know this kanji
            </button>
          </div>
        )}
      </section>

      <div className="pane-actions">
        {lists.map((list) => (
          <span key={list.id} className="list-chip">
            {list.name}
            <button aria-label={`Remove from ${list.name}`} onClick={() => act(() => setKanjiInList(list.id, kanji.id, false))}>
              ×
            </button>
          </span>
        ))}
        <select value="" aria-label="Add to a list" onChange={(e) => addToList(e.target.value)}>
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
            <h3 className="section-title">Readings in words</h3>
            {groups.map((group) => (
              <div key={`${group.type}:${group.reading ?? ''}`} className="reading-group">
                <p lang="ja" className={group.type === 'on' ? 'reading-on' : group.type === 'kun' ? 'reading-kun' : 'muted'}>
                  {group.reading ? readingLabel(group.reading) : 'Special readings'}
                </p>
                <ul className="card-list">
                  {group.words.map((word) => (
                    <li key={word.id}>
                      <button className="word-link" onClick={() => onOpenWord(word.id)}>
                        <WordRuby segments={word.furigana} conjugation={word.conjugation} className="card-list-word" />
                      </button>
                      <span className="muted">{word.meaning}</span>
                      <SpeakButton text={word.reading} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {alsoRead.length > 0 && (
              <p lang="ja" className="also-read">
                <span className="muted">Also read</span>
                {alsoRead.map((group) => (
                  <span key={`${group.type}:${group.reading}`} className={group.type === 'on' ? 'reading-on' : 'reading-kun'}>
                    {readingLabel(group.reading ?? '')}
                  </span>
                ))}
              </p>
            )}
          </section>
          <KanjiNote key={kanji.id} kanjiId={kanji.id} note={kanji.note} onSave={(note) => act(() => saveKanjiNote(kanji.id, note))} />
        </div>
        <div className="pane-column">
          <section>
            <h3 className="section-title">
              Components · radical {kanji.radical} {kanji.radicalName} ({kanji.radicalNumber})
            </h3>
            {kanji.components.length === 0 ? (
              <p className="muted">
                A single component: it is itself the radical {kanji.radical} ({kanji.radicalName}).
              </p>
            ) : (
              <ComponentTree nodes={kanji.components} componentKanji={kanji.componentKanji} onOpenKanji={onOpenKanji} />
            )}
          </section>
          {kanji.lookalikes.length > 0 && (
            <section>
              <h3 className="section-title">Lookalikes</h3>
              <KanjiTiles kanji={kanji.lookalikes} onOpen={onOpenKanji} />
            </section>
          )}
          {kanji.wordRelations.length > 0 && (
            <section>
              <h3 className="section-title">Similar & opposite words</h3>
              {kanji.wordRelations.map(({ word, synonyms, antonyms }) => (
                <p key={word.id} className="related">
                  <button className="word-link" lang="ja" onClick={() => onOpenWord(word.id)}>
                    {word.word}
                  </button>
                  {synonyms.length > 0 && <span className="muted">≈</span>}
                  {synonyms.map((w) => (
                    <button key={w.id} className="word-link" lang="ja" onClick={() => onOpenWord(w.id)}>
                      {w.word}
                    </button>
                  ))}
                  {antonyms.length > 0 && <span className="muted">↔</span>}
                  {antonyms.map((w) => (
                    <button key={w.id} className="word-link" lang="ja" onClick={() => onOpenWord(w.id)}>
                      {w.word}
                    </button>
                  ))}
                </p>
              ))}
            </section>
          )}
          {sentences.length > 0 && (
            <section>
              <h3 className="section-title">My sentences</h3>
              {sentences.map((sentence) => {
                const segments = parseRubyText(sentence.text);
                return (
                  <div key={sentence.id} className="card-sentence">
                    <div>
                      <RubyText segments={segments} className="card-sentence-ja" />
                      {sentence.translation && <p className="muted">{sentence.translation}</p>}
                    </div>
                    <SpeakButton text={rubySpokenText(segments)} label="Read the sentence aloud" />
                  </div>
                );
              })}
            </section>
          )}
        </div>
      </div>
    </aside>
  );
}

/**
 * Kanji as tiles with their writing box colour; a click opens one. Small by default; with `meanings` (the Kanji page's
 * own grid) each has its first meaning under it and the box as a dot, named by the page's legend.
 */
export function KanjiTiles({
  kanji,
  onOpen,
  selected,
  meanings = false,
}: {
  kanji: KanjiSummary[];
  onOpen: (literal: string) => void;
  selected?: string | null;
  meanings?: boolean;
}) {
  return (
    <div className={`kanji-tiles${meanings ? ' meanings' : ''}`}>
      {kanji.map((k) => (
        <button
          key={k.id}
          className={`kanji-tile${selected === k.literal ? ' open' : ''}`}
          data-literal={k.literal}
          style={{ '--box': `var(--box-${k.leitnerBox ?? 'new'})` } as CSSProperties}
          title={`${k.meanings.slice(0, 2).join(', ')} · ${leitnerName(k.leitnerBox)}`}
          aria-label={[k.literal, k.meanings[0], leitnerName(k.leitnerBox)].filter(Boolean).join(', ')}
          onClick={() => onOpen(k.literal)}
        >
          {meanings && <span className="kanji-mark" />}
          <span lang="ja" className="kanji-tile-char">
            {k.literal}
          </span>
          {meanings && <span className="kanji-tile-gloss">{k.meanings[0]}</span>}
        </button>
      ))}
    </div>
  );
}

/** KanjiVG's component tree, the radical in vermilion and the sound component marked, as KanjiApp's RadicalTree. */
function ComponentTree({
  nodes,
  componentKanji,
  onOpenKanji,
}: {
  nodes: ComponentNode[];
  componentKanji: KanjiSummary[];
  onOpenKanji: (literal: string) => void;
}) {
  const byLiteral = new Map(componentKanji.map((k) => [k.literal, k]));
  return (
    <ul className="component-tree">
      {nodes.map((node, index) => {
        const known = byLiteral.get(node.element);
        const tags = [node.radical ? 'radical' : null, node.phonetic ? 'sound' : null, node.position].filter(Boolean);
        return (
          <li key={`${node.element}${index}`}>
            {known ? (
              <button className={`word-link component${node.radical ? ' radical' : ''}`} lang="ja" onClick={() => onOpenKanji(node.element)}>
                {node.element}
              </button>
            ) : (
              <span className={`component${node.radical ? ' radical' : ''}`} lang="ja">
                {node.element}
              </span>
            )}{' '}
            {known && <span>{known.meanings[0]}</span>} {tags.length > 0 && <span className="muted">{tags.join(' · ')}</span>}
            {node.children.length > 0 && <ComponentTree nodes={node.children} componentKanji={componentKanji} onOpenKanji={onOpenKanji} />}
          </li>
        );
      })}
    </ul>
  );
}

function KanjiNote({ kanjiId, note, onSave }: { kanjiId: number; note: string | null; onSave: (note: string) => void }) {
  const [text, setText] = useState(note ?? '');
  const dirty = text !== (note ?? '');
  return (
    <section>
      <h3 className="section-title">My note</h3>
      <textarea
        className="note-input"
        rows={3}
        value={text}
        aria-label={`Note for kanji ${kanjiId}`}
        placeholder="A mnemonic or a story for this kanji…"
        onChange={(e) => setText(e.target.value)}
      />
      {dirty && (
        <button className="button outline" onClick={() => onSave(text)}>
          Save note
        </button>
      )}
    </section>
  );
}
